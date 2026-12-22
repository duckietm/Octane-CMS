import {createTilePrediction} from './world-tile-prediction.js?v=5';
import {bindStepCadence,setLatestStepMode} from './world-step-cadence.js?v=8';

// Only the owning client's render object is anticipated. Incoming native
// messages and interpolation remain intact; no predicted position is sent.
const bindings=new WeakMap();
const point=p=>({x:p.x,y:p.y,z:p.z??0});
export const nativeMovementLocation=object=>bindings.get(object)?.native??object?.getLocation();
export const presentedMoving=object=>bindings.get(object)?.shown?.owned&&bindings.get(object).shown.moving;

export function installLocalMovement(object,canStep,enabled,clock=()=>performance.now()){
 if(bindings.has(object))return bindings.get(object);
 const logic=object.logic,model=object.model;
 const state={native:point(object.getLocation()),nativeDirection:object.getDirection().x,nativeHead:model.getValue('head_direction')??object.getDirection().x,nativePosture:model.getValue('figure_posture')||'std',shown:null,presenting:false};
 const prediction=createTilePrediction(canStep),setLocation=object.setLocation,setDirection=object.setDirection,setValue=model.setValue,process=logic.processUpdateMessage,update=logic.update;
 state.prediction=prediction;state.collisions=canStep;bindings.set(object,state);
 prediction.reset(state.native,clock(),state.nativeDirection);
 setLatestStepMode(logic,()=>enabled()&&prediction.active);
 const vector=(p,prototype)=>new prototype.constructor(p.x,p.y,p.z??0);
 const writePose=()=>{
  const s=state.shown;state.presenting=true;
  try{
   object.setLocation(vector(s?.owned?s.position:state.native,object.getLocation()));
   object.setDirection(vector({x:s?.owned?s.heading:state.nativeDirection},object.getDirection()));
   model.setValue('head_direction',s?.owned?s.heading:state.nativeHead);
   model.setValue('figure_posture',s?.owned?(s.moving?'mv':'std'):state.nativePosture);
  }finally{state.presenting=false;}
 };
 function reset(){prediction.reset(state.native,clock(),state.nativeDirection);state.shown=null;writePose();}
 state.reset=reset;
 object.setLocation=function(p){
  // Native status/action messages deliberately call these setters with null.
  // Preserve their no-op contract; an exception here aborts the whole shared
  // status packet before posture and the remaining players can be updated.
  if(!p)return setLocation.call(this,p);
  if(!state.presenting)state.native=point(p);
  const shown=!state.presenting&&enabled()&&state.shown?.owned?vector(state.shown.position,p):p;
  return setLocation.call(this,shown);
 };
 object.setDirection=function(p){
  if(!p)return setDirection.call(this,p);
  if(!state.presenting)state.nativeDirection=p.x;
  return setDirection.call(this,!state.presenting&&enabled()&&state.shown?.owned?vector({x:state.shown.heading},p):p);
 };
 model.setValue=function(key,value,...rest){
  if(!state.presenting&&key==='head_direction')state.nativeHead=value;
  if(!state.presenting&&key==='figure_posture'){
   state.nativePosture=value;
   if(value==='sit'||value==='lay'){prediction.reset(state.native,clock(),state.nativeDirection);state.shown=null;}
  }
  if(!state.presenting&&enabled()&&state.shown?.owned){
   if(key==='head_direction')value=state.shown.heading;
   if(key==='figure_posture')value=state.shown.moving?'mv':'std';
  }
  return setValue.call(this,key,value,...rest);
 };
 logic.processUpdateMessage=function(message){
  // Confirm before the cadence buffer, including delayed/batched native steps.
  if(enabled()&&message?.location){
   prediction.confirm(point(message.location),message.targetLocation&&point(message.targetLocation),clock(),message.direction?.x??state.nativeDirection);
   if(!prediction.active)state.shown=null;
  }
  return process.call(this,message);
 };
 logic.update=function(time){
  const owned=state.shown?.owned;
  const result=update.call(this,time);
  if(!enabled()){if(state.shown?.owned)reset();return result;}
  state.shown=prediction.sample(clock(),state.native,logic._updateInterval||500);
  if(owned||state.shown.owned||prediction.active)writePose();
  return result;
 };
 state.offer=(target)=>{
  if(!enabled()||['sit','lay'].includes(state.nativePosture))return false;
  const from=logic._location,d=logic._locationDelta;
  const step=from&&d?{from:point(from),to:{x:from.x+d.x,y:from.y+d.y,z:from.z+(d.z||0)}}:null;
  return prediction.offer(target,clock(),state.native,step);
 };
 return state;
}

/** Bound search over the loaded window, with conservative live occupancy. */
export function createMovementCollisions(engine,room,ownId,clock=()=>performance.now(),companions=()=>[],allowWalkThrough=()=>false){
 let cachedAt=-Infinity,map=null,legacy=null,occupied=new Set(),failure=null;const walkable=new Map(),known=new Map();
 const blocked=(reason,to)=>{failure={reason,x:to.x,y:to.y};return false;};
 function refresh(){
  const now=clock();if(now-cachedAt<100)return;cachedAt=now;
  map=engine.getRoomTileObjectMap(room);legacy=engine.getLegacyWallGeometry(room);occupied=new Set();
  if(allowWalkThrough())return;
  const ignored=new Set([ownId,...companions()]),own=nativeMovementLocation(engine.getRoomObject(room,ownId,100));
  for(const o of engine.getRoomObjects(room,100)||[]){
   if(ignored.has(o.id))continue;
   const origin=o.logic?._location||o.getLocation();
   if(Math.abs(origin.z-(own?.z??0))>1.5)continue;
   occupied.add(Math.round(origin.x)+','+Math.round(origin.y));
   const d=o.logic?._locationDelta;if(d?.length)occupied.add(Math.round(origin.x+d.x)+','+Math.round(origin.y+d.y));
  }
 }
 function free(p,leavingSharedTile=false){
  const w=legacy?.__hittyHeightWindow?.window,k=p.x+','+p.y;
  if(!w||p.x<w.x||p.y<w.y||p.x>=w.x+w.width||p.y>=w.y+w.height||legacy.getHeight(p.x,p.y)<0)return blocked('terrain',p);
  if(!leavingSharedTile&&occupied.has(k))return blocked('occupied',p);
  const loading=!!engine.getRoomInstanceData(room)?._floorStack?.size;
  // A moving streamed window queues furniture elsewhere too. Keep tiles that
  // were fully checked before that queue; only unseen terrain is uncertain.
  // Live occupants, heights and newly present blockers are always rechecked.
  if(loading&&!known.has(k))return blocked('loading',p);
  const top=map?.getObjectIntTile(p.x,p.y);
  const objects=engine.__hittyObjectIndex?.objectsAt(room,p.x,p.y)??(top?[top]:[]);
  for(const object of objects){
   if(!walkable.has(object.type)){
   const info=engine.sessionDataManager.getFloorItemDataByName(object.type);
   if(!info)return blocked('metadata',p);walkable.set(object.type,info.canStandOn===true);
   }
   if(!walkable.get(object.type)){known.delete(k);return blocked('furniture',p);}
  }
  if(!loading){if(known.size>=4096&&!known.has(k))known.delete(known.keys().next().value);known.set(k,true);}
  return true;
 }
 const evaluate=(from,to,destination=false)=>{
  refresh();
  // Players can share a spawn tile. They must be able to leave it; they still
  // cannot anticipate entering a different occupied tile.
  if(!free(to,!destination&&from.x===to.x&&from.y===to.y))return false;if(destination)return true;
  if(Math.max(Math.abs(to.x-from.x),Math.abs(to.y-from.y))>1)return blocked('nonadjacent',to);
  if(Math.abs(legacy.getHeight(from.x,from.y)-legacy.getHeight(to.x,to.y))>.5)return blocked('height',to);
  // Native RoomLayout permits a diagonal when at least one orthogonal side
  // is walkable, and rejects the corner when both sides are blocked.
  if(from.x!==to.x&&from.y!==to.y&&!free({x:from.x,y:to.y})&&!free({x:to.x,y:from.y}))return false;
  return true;
 };
 Object.defineProperty(evaluate,'failure',{get:()=>failure});return evaluate;
}

export function createLocalMovement(nitro){
 let current=null,disposed=false,mounts=[];const stats={get current(){return current?.prediction.stats??null;}};
 function binding(){
  if(disposed)return null;
  const n=nitro(),e=n?.roomEngine,room=e?.activeRoomId,s=n?.roomSessionManager.getSession(room);
  if(!s||!e.getRoomInstanceModelName(room)?.startsWith('hitty_stream_'))return null;
  const object=e.getRoomObject(room,s.ownRoomIndex,100);if(!object?.logic||!object.model)return null;
  if(current?.object!==object){
   current?.reset();
   bindStepCadence(e,room,mounts);
   const enabled=()=>!disposed&&!document.hidden&&e.activeRoomId===room&&e.getRoomInstanceModelName(room)?.startsWith('hitty_stream_')&&n.roomSessionManager.getSession(room)?.ownRoomIndex===object.id;
   const companions=()=>mounts.filter(m=>m.roomId===room&&m.unit===object.id).map(m=>m.petUnit);
   // The continental room is created with allow_walkthrough=1, just like the
   // authoritative RoomLayout. Avatars may share tiles; terrain/furniture may
   // not. Inventing avatar walls here makes the predicted path diverge.
   current=installLocalMovement(object,createMovementCollisions(e,room,object.id,()=>performance.now(),companions,()=>true),enabled);current.object=object;
  }
  return current;
 }
 function refresh(entries){if(Array.isArray(entries))mounts=entries;const bound=binding();if(!bound&&current){current.reset();current=null;}return bound;}
 function visibility(){if(document.hidden)current?.reset();}
 document.addEventListener('visibilitychange',visibility);
 return {offer(target){return refresh()?.offer(target)??false;},refresh,stats,dispose(){disposed=true;current?.reset();current=null;document.removeEventListener('visibilitychange',visibility);}};
}
