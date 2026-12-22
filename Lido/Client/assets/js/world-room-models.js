/** Retain server-supplied room identity while native sessions are reinitialized.
 * RoomReady can arrive before the previous session's ENDED callback disposes
 * its metadata. The subsequent heightmap still belongs to the newly ready room.
 */
export function installWorldRoomModels(engine){
 if(!engine||engine.__hittyRoomModels)return;
 const models=new Map(),get=engine.getRoomInstanceModelName,set=engine.setRoomInstanceModelName;
 const current=engine.activeRoomId,model=get.call(engine,current);if(model)models.set(current,model);
 engine.setRoomInstanceModelName=function(room,name){
  if(name)models.set(room,name);else models.delete(room);
  return set.call(this,room,name);
 };
 engine.getRoomInstanceModelName=function(room){return get.call(this,room)||models.get(room)||null;};
 engine.__hittyRoomModels=true;
}
