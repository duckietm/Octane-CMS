/** Index all overlapping objects; the native hit map only retains its top item. */
export function furnitureCells(objects){
 const cells=new Map();
 for(const object of objects){
  if(!object.isReady)continue;
  const p=object.getLocation();if(!p)continue;
  let w=Math.max(1,object.model.getValue('furniture_size_x')||1),h=Math.max(1,object.model.getValue('furniture_size_y')||1);
  const rotation=Math.trunc((object.getDirection().x+45)%360/90);if(rotation===1||rotation===3)[w,h]=[h,w];
  for(let y=Math.floor(p.y);y<p.y+h;y++)for(let x=Math.floor(p.x);x<p.x+w;x++){
   const key=x+','+y;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(object);
  }
 }
 return cells;
}
/** Coalesce streamed furniture removals; keep native rooms and native indexing rules. */
export function installWorldObjectIndex(engine,schedule=requestAnimationFrame){
 if(!engine||engine.__hittyObjectIndex)return engine?.__hittyObjectIndex;
 const refresh=engine.refreshTileObjectMap,get=engine.getRoomTileObjectMap,pending=new Map(),occupancy=new Map();
 let enabled=true,scheduled=false;
 const stats={requests:0,rebuilds:0};
 const outdoor=room=>engine.getRoomInstanceModelName(room)?.startsWith('hitty_stream_');
 // Native creation/readiness uses incremental adds, without a full refresh.
 // Movement and rotation also update the object directly.
 for(const name of ['addObjectToTileMap','updateRoomObjectFloor']){
  const original=engine[name];if(typeof original!=='function')continue;
  engine[name]=function(room,...args){occupancy.delete(room);return original.call(this,room,...args);};
 }
 function flush(room){
  const reason=pending.get(room);if(reason===undefined)return;pending.delete(room);
  // A room may have been disposed between the packet and the next frame.
  if(engine.getRoomInstanceData(room)){refresh.call(engine,room,reason);stats.rebuilds++;}
 }
 engine.refreshTileObjectMap=function(room,reason){
  occupancy.delete(room);
  if(!enabled||!outdoor(room))return refresh.call(this,room,reason);
  stats.requests++;pending.set(room,reason??'stream');
  if(!scheduled){scheduled=true;schedule(()=>{scheduled=false;for(const id of [...pending.keys()])flush(id);});}
 };
 engine.getRoomTileObjectMap=function(room){
  // Hit testing must see removals even if input arrives before the scheduled frame.
  flush(room);return get.call(this,room);
 };
 return engine.__hittyObjectIndex={stats,flush,objectsAt(room,x,y){
  flush(room);
  if(!engine.getRoomInstanceData(room)){occupancy.delete(room);return [];}
  if(!occupancy.has(room))occupancy.set(room,furnitureCells(engine.getRoomObjects(room,10)||[]));
  return occupancy.get(room).get(x+','+y)||[];
 },setEnabled(value){for(const room of [...pending.keys()])flush(room);enabled=value;}};
}
