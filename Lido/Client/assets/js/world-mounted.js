// The horse follows the rider's native interpolated position, not a second clock.
// Native avatar effects remain active; Riding adds the native saddle/leg posture.
const mounted=new WeakMap(),patched=new WeakSet(),visuals=new WeakMap(),downloads=new WeakSet();
const HEAD_DIRECTION='head_direction';
const RIDING_EFFECT=77;
function currentRide(logic){
 const ride=mounted.get(logic);if(!ride)return null;
 // A cold pet starts with placeholder logic. When horse.nitro arrives Nitro
 // replaces it and detaches the old logic's object. A frame can run before the
 // next atlas bind; dereferencing that old pet here aborts the shared ticker.
 const rider=ride.rider.object,pet=ride.pet.object;
 if(rider?.logic===ride.rider&&pet?.logic===ride.pet)return ride;
 mounted.delete(ride.rider);mounted.delete(ride.pet);
 if(rider)refreshVisual(rider);
 return null;
}
// Download independently of an AvatarImage: Nitro disposes that image when an
// effect arrives. Never start that callback while its actions are being built.
function effectReady(manager){
 if(!manager)return false;
 if(manager.isAvatarEffectReady(RIDING_EFFECT))return true;
 if(!downloads.has(manager)&&manager._isReady&&manager._structure?.renderManager?.isReady){
  downloads.add(manager);
  manager.downloadAvatarEffect(RIDING_EFFECT,{disposed:false,resetEffect(){}});
 }
 return false;
}
export function prepareMountedEffect(avatarRenderer){effectReady(avatarRenderer?._effectAssetDownloadManager);}
function readyVisual(visual,avatar=visual?._avatarImage){
 return !!avatar&&!avatar.isPlaceholder?.()&&effectReady(avatar._effectManager||visual?._data?.avatarManager?._effectAssetDownloadManager);
}
function patchObject(object){
 if(patched.has(object))return;patched.add(object);
 const location=object.setLocation,direction=object.setDirection;
 object.setLocation=function(point){
  const ride=currentRide(this.logic);
  if(!point)return location.call(this,point);
  if(!ride)return location.call(this,point);
  if(ride.rider===this.logic){location.call(this,point);ride.pet.object.setLocation(point);return;}
  const p=ride.rider.object.getLocation();
  // Covers both interpolated frames and immediate native packet writes.
  return location.call(this,new p.constructor(p.x,p.y,p.z-ride.height));
 };
 object.setDirection=function(value){
  const ride=currentRide(this.logic);
  if(!value)return direction.call(this,value);
  if(!ride)return direction.call(this,value);
  if(ride.rider===this.logic){direction.call(this,value);ride.pet.object.setDirection(this.getDirection());return;}
  const facing=ride.rider.object.getDirection(),result=direction.call(this,facing);
  // Pet visualization renders the head separately from the body direction.
  this.model?.setValue(HEAD_DIRECTION,facing.x);
  return result;
 };
 const model=object.model,setValue=model?.setValue;
 if(setValue)model.setValue=function(key,value,...args){
  const ride=currentRide(object.logic);
  // PetLogic writes the packet's head AFTER setDirection. Delayed/queued pet
  // packets must not restore the previous heading of a mounted horse.
  if(key===HEAD_DIRECTION&&ride?.pet===object.logic)value=ride.rider.object.getDirection().x;
  return setValue.call(this,key,value,...args);
 };
}
function patchVisual(visual){
 if(!visual||typeof visual.processActionsForAvatar!=='function'||visuals.has(visual))return;
 const state={ready:false};visuals.set(visual,state);
 const process=visual.processActionsForAvatar;
 visual.processActionsForAvatar=function(avatar){
  if(!avatar||!currentRide(this.object?.logic))return process.call(this,avatar);
  const ready=readyVisual(this,avatar);
  if(ready!==state.ready){state.ready=ready;avatar.forceActionUpdate?.();}
  if(!ready)return process.call(this,avatar);
  const end=avatar.endActionAppends;
  avatar.endActionAppends=function(){this.appendAction('fx',RIDING_EFFECT);return end.call(this);};
  try{return process.call(this,avatar);}finally{avatar.endActionAppends=end;}
 };
}
// Invalidate only. The native visualization owns when actions are processed;
// invoking it here can race a cold figure/effect load and stop the Pixi ticker.
function refreshVisual(object){const v=object?.visualization;if(v){v._updateModelCounter=-1;v._needsUpdate=true;v._avatarImage?.forceActionUpdate?.();}}
export function bindMountedActors(engine,room,entries=[]){
 const objects=engine.getRoomObjects(room,100)||[],byId=new Map(objects.map(o=>[o.id,o])),active=new Set();
 for(const m of entries){
  if(m.roomId!==room)continue;
  const rider=byId.get(m.unit),pet=byId.get(m.petUnit);if(!rider?.logic||!pet?.logic)continue;
  // Native dismount arrives before the atlas refresh: stop riding immediately.
  const origin=rider.logic._location||rider.getLocation(),floor=pet.logic._location||pet.getLocation();
  if(origin.z-floor.z<.75)continue;
  active.add(rider.logic);active.add(pet.logic);
  let ride=currentRide(rider.logic);
  if(!ride||ride.pet!==pet.logic){
   ride={rider:rider.logic,pet:pet.logic,height:1.01};
   patchObject(rider);patchObject(pet);
   mounted.set(rider.logic,ride);mounted.set(pet.logic,ride);refreshVisual(rider);
   rider.setLocation(rider.getLocation());rider.setDirection(rider.getDirection());
  }
  // A mount packet can precede the real visualization or its AvatarImage.
  // Reconcile those late resources without requiring dismount or a reload.
  const visual=rider.visualization;patchVisual(visual);
  const state=visuals.get(visual),ready=readyVisual(visual);
  if(state&&state.ready!==ready){state.ready=ready;refreshVisual(rider);}
 }
 for(const o of objects)if(mounted.has(o.logic)&&!active.has(o.logic)){mounted.delete(o.logic);refreshVisual(o);}
}
