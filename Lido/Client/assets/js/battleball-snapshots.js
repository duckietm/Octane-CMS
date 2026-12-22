export function battleCursor(state){
 const r=state?.room;if(!r?.map)return {};
 return {knownRoom:r.id,knownMap:r.mapId,since:r.frames?.at(-1)?.at??0};
}
export function mergeBattleSnapshot(data,previous){
 const r=data.room,old=previous?.room;if(!r||!old||r.id!==old.id||r.mapId!==old.mapId)return data;
 if(!r.map)r.map=old.map;
 if(r.framesReset===false){
  const byTime=new Map((old.frames||[]).map(f=>[f.at,f]));
  for(const f of r.frames||[])byTime.set(f.at,f);
  r.frames=[...byTime.values()].sort((a,b)=>a.at-b.at).slice(-12);
 }
 return data;
}
