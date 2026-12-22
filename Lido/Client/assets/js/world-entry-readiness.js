/** Finish the initial furniture queue before exposing interactive world input. */
/** Include a margin for tall sprites or furnishings with an offset origin. */
export function waitingNearPlayer(data, objects, own, canvas) {
 const position=own?.getLocation?.();
 if(!position||!canvas?.width||!canvas?.height)return false;
 const scale=canvas.scale||1;
 const horizontal=canvas.width/(64*scale)+6,vertical=canvas.height/(32*scale)+8;
 const nearby=location=>{
  if(!location)return false;
  const x=location.x-position.x,y=location.y-position.y;
  return Math.abs(x-y)<=horizontal&&Math.abs(x+y)<=vertical;
 };
 for(const item of data?._floorStack?.values()||[])if(nearby(item.location))return true;
 return objects.some(item=>!item.isReady&&nearby(item.getLocation?.()));
}

export function createEntryReadiness({settleMs=350,streamingGraceMs=Infinity}={}){
 let signature=null,since=0,scene=null,painted=0;
 return (nitro,time)=>{
  const e=nitro?.roomEngine,id=e?.activeRoomId,s=id&&nitro.roomSessionManager?.getSession(id);
  const own=s&&e.getRoomObject(id,s.ownRoomIndex,100),canvas=id&&e.getRoomInstanceRenderingCanvas(id,1);
  if(!own||!e.getRoomOwnObject(id)?.model?.getValue('room_map_data')||!canvas?.display?.children?.length){signature=scene=null;return false;}
  if(!e.getRoomInstanceModelName(id)?.startsWith('hitty_stream_'))return canvas.display.children.length>3;
  if(scene!==id){scene=id;painted=time;}
  const data=e.getRoomInstanceData(id),objects=e.getRoomObjects(id,10)||[];
  if(time-painted>=streamingGraceMs&&!waitingNearPlayer(data,objects,own,canvas))return true;
  if(!objects.length||data?._floorStack?.size||data?._wallStack?.size||objects.some(o=>!o.isReady)){signature=null;return false;}
  const next=id+':'+own.id+':'+objects.length;
  if(next!==signature){signature=next;since=time;return false;}
  return time-since>=settleMs;
 };
}
