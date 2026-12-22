/** Suppress native NPC/pet menus outdoors; player menus and rooms stay native. */
export function installWorldUnitMenus(engine,sessions){
 const handler=engine?._roomObjectEventHandler;if(!handler||handler.__hittyUnitMenus)return;
 const blocked=(room,id,category)=>{
  if(category!==100||!engine.getRoomInstanceModelName(room)?.startsWith('hitty_stream_'))return false;
  const data=sessions.getSession(room)?.userDataManager?.getUserDataByIndex(id);
  return [2,3,4].includes(data?.type);
 };
 const select=handler.setSelectedObject;
 handler.setSelectedObject=function(room,id,category){if(blocked(room,id,category))return;return select.call(this,room,id,category);};
 for(const name of ['handleRoomObjectMouseClickEvent','handleRoomObjectMouseDoubleClickEvent','handleRoomObjectMouseDownLongEvent']){
  const original=handler[name];if(!original)continue;
  handler[name]=function(event,room){if(event&&blocked(room,event.objectId,engine.getRoomObjectCategoryForType(event.objectType))){if(name==='handleRoomObjectMouseClickEvent'){const data=sessions.getSession(room)?.userDataManager?.getUserDataByIndex(event.objectId);window.dispatchEvent(new CustomEvent('hitty:pokemon-click',{detail:{petId:data?.webID,room,index:event.objectId}}));}return;}return original.call(this,event,room);};
 }
 handler.__hittyUnitMenus=true;
}
