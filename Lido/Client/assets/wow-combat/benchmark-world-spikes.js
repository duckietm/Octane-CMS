import {observeGameFrames} from '../js/world-fps.js?v=1';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function benchmarkWorldSpikes(nitro,{seconds=16,order=[false,true],pathOffsets=[[-2,0],[-2,-2],[0,-2],[0,0]],walkEveryMs=1600}={}){
 const engine=nitro.roomEngine,room=engine.activeRoomId,unit=engine.getRoomObject(room,nitro.roomSessionManager.getSession(room).ownRoomIndex,100),p=unit.getLocation(),origin={x:Math.round(p.x),y:Math.round(p.y)},path=pathOffsets.map(([x,y])=>[origin.x+x,origin.y+y]),index=engine.__hittyObjectIndex;
 if(!index)throw Error('Stream object index not installed');
 const floor=engine.getRoomOwnObject(room).visualization.__hittyFloorCache;
 const set=enabled=>{index.setEnabled(enabled);floor?.setEnabled(enabled);engine.__hittyFurnitureBudget?.setEnabled(enabled);engine._roomMessageHandler.__hittyCompactModel.setLayoutReuse(enabled);engine._roomMessageHandler.__hittyCompactModel.setSparseHeights?.(enabled);};
 const probe=observeGameFrames(nitro.application),rows=[],move=(x,y)=>engine._roomObjectEventHandler.sendWalkUpdate(x,y);let timer;
 try{for(const enabled of order){
  set(enabled);move(origin.x,origin.y);await wait(1800);let step=0;timer=setInterval(()=>move(...path[step++%path.length]),walkEveryMs);await wait(4000);
  const before={...index.stats},windows=engine.__hittyStreamUpdates||0,visited=new Set(),visit=setInterval(()=>{const at=unit.getLocation();visited.add(Math.round(at.x)+','+Math.round(at.y));},100);
  window.worldSpikeBenchmarkProgress={enabled,completed:rows.length,total:order.length};probe.begin();await wait(seconds*1000);const result=probe.finish();clearInterval(timer);timer=null;clearInterval(visit);
  const sorted=[...result.intervals].sort((a,b)=>a-b);
  rows.push({enabled,...result,visited:visited.size,windows:(engine.__hittyStreamUpdates||0)-windows,indexRequests:index.stats.requests-before.requests,indexRebuilds:index.stats.rebuilds-before.rebuilds,over50ms:sorted.filter(x=>x>50).length,over100ms:sorted.filter(x=>x>100).length,maxMs:sorted.at(-1)||0,p99Ms:sorted[Math.floor(sorted.length*.99)]||0});
 }}finally{if(timer)clearInterval(timer);set(true);probe.dispose();move(origin.x,origin.y);}
 return {method:{seconds,order,origin,room,pathOffsets,walkEveryMs,realWalking:true,viewport:[innerWidth,innerHeight],sameTerrainOptimization:true},rows};
}
