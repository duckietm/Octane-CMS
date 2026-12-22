import {terrainWindow} from './world-terrain-window.js?v=8';
/** Keep every native object, sharing a small frame budget during entry and streaming. */
export function installWorldFurnitureBudget(engine,clock=()=>performance.now(),schedule=fn=>requestAnimationFrame(fn),continueSchedule=fn=>setTimeout(fn,16)){
 if(engine.__hittyFurnitureBudget)return engine.__hittyFurnitureBudget;
 const process=engine.processPendingFurniture,states=new WeakMap(),removals=new Map(),remove=engine.removeRoomObjectFloor,add=engine.addFurnitureFloor;
 let enabled=true,active=false,deadline=0,removalScheduled=false,creationScheduled=false;
 const stats={deferred:0,removalDeferred:0};
 function flushRemovals(all=false){
  removalScheduled=false;const end=clock()+4;let count=0;
  for(const [key,{room,id,args}] of removals){
   removals.delete(key);if(engine.getRoomInstanceData(room))remove.call(engine,room,id,...args);
   if(!all&&(++count>=24||clock()>=end))break;
  }
  if(removals.size&&!removalScheduled){removalScheduled=true;schedule(()=>flushRemovals());}
 }
 engine.removeRoomObjectFloor=function(room,id,...args){
  const object=enabled&&this.getRoomInstanceModelName(room)?.startsWith('hitty_stream_')?this.getRoomObjectFloor(room,id):null;
  const window=object&&terrainWindow(this.getRoomOwnObject(room)?.model.getValue('room_map_data')),p=object?.getLocation();
  // Only unloads outside the native terrain window are deferred.
  if(window&&p&&(p.x<window.x||p.y<window.y||p.x>=window.x+window.width||p.y>=window.y+window.height)){
   removals.set(room+':'+id,{room,id,args});stats.removalDeferred++;
   if(!removalScheduled){removalScheduled=true;schedule(()=>flushRemovals());}return;
  }
  return remove.call(this,room,id,...args);
 };
 engine.addFurnitureFloor=function(room,id,...args){removals.delete(room+':'+id);return add.call(this,room,id,...args);};
 engine.processPendingFurniture=function(...args){
  const data=[...this._roomInstanceDatas.values()].filter(d=>d&&this.getRoomInstanceModelName(d.roomId)?.startsWith('hitty_stream_'));
  for(const d of data){
   let state=states.get(d);
   if(!state){state={settled:false,seenPending:false,count:0};states.set(d,state);const next=d.getNextPendingFurnitureFloor;
    d.getNextPendingFurnitureFloor=function(){
     if(enabled&&active&&this._floorStack.size&&(state.count>=24||clock()>=deadline)){stats.deferred++;return null;}
     const item=next.call(this);if(item)state.count++;return item;
    };
   }
   state.count=0;if(d._floorStack.size)state.seenPending=true;
   if(enabled&&!state.sorted&&d._floorStack.size>24){
    const session=engine.roomSessionManager?.getSession(d.roomId);
    const own=session&&engine.getRoomObject?.(d.roomId,session.ownRoomIndex,100)?.getLocation();
    if(own){
     const distance=item=>item.location?(item.location.x-own.x)**2+(item.location.y-own.y)**2:Infinity;
     const sorted=[...d._floorStack.entries()].sort((a,b)=>distance(a[1])-distance(b[1]));
     d._floorStack.clear();
     for(const [id,item] of sorted)d._floorStack.set(id,item);
     state.sorted=true;
    }
   }
  }
  deadline=clock()+4;active=true;
  try{return process.apply(this,args);}finally{
   active=false;
   for(const d of data){const s=states.get(d);if(s.seenPending&&!d._floorStack.size)s.settled=true;}
   // Room entry can run Nitro at its slow idle cadence until native objects are
   // initialized. Continue the bounded queue independently so a large castle
   // cannot remain half loaded at 24 objects per idle tick.
   if(enabled&&!creationScheduled&&data.some(d=>d._floorStack.size)){
    creationScheduled=true;continueSchedule(()=>{creationScheduled=false;if(enabled&&engine._roomInstanceDatas?.size)engine.processPendingFurniture();});
   }
  }
 };
 return engine.__hittyFurnitureBudget={stats,setEnabled(value){enabled=value;if(!value)flushRemovals(true);}};
}
