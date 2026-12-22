import {createWorldPowers} from '../js/world-powers.js?v=35';
import {observeGameFrames} from '../js/world-fps.js?v=1';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function benchmarkWorldRender(nitro,{seconds=12,order=[false,true,true,false]}={}){
 const engine=nitro.roomEngine,room=engine.activeRoomId,canvas=engine.getRoomInstanceRenderingCanvas(room,1),handler=engine._roomMessageHandler,unit=engine.getRoomObject(room,nitro.roomSessionManager.getSession(room).ownRoomIndex,100),p=unit.getLocation(),origin={x:Math.round(p.x),y:Math.round(p.y)},path=[[origin.x-2,origin.y],[origin.x-2,origin.y-2],[origin.x,origin.y-2],[origin.x,origin.y]];
 if(!handler.__hittyCompactModel||!canvas.geometry.__hittyProjection||!canvas.__hittyStaticTerrain)throw Error('Optimization not installed');
 const set=value=>{handler.__hittyCompactModel.setEnabled(value);handler.__hittyCompactModel.setLayoutReuse?.(value);handler.__hittyCompactModel.setSparseHeights?.(value);canvas.geometry.__hittyProjection.setEnabled(value);canvas.__hittyStaticTerrain.setEnabled(value);engine.__hittyObjectIndex?.setEnabled(value);engine.__hittyFurnitureBudget?.setEnabled(value);engine.getRoomOwnObject(room).visualization.__hittyFloorCache?.setEnabled(value);};
 const powers=createWorldPowers(()=>nitro,()=>{},{renderer:'gpu'});await powers.ready;const probe=observeGameFrames(nitro.application),rows=[];let raf=null,cancel=false,serial=0;
 const move=(x,y)=>engine._roomObjectEventHandler.sendWalkUpdate(x,y);
 try{for(const enabled of order){
  set(enabled);move(origin.x,origin.y);await wait(1800);powers.stopAll();const begin=performance.now(),visited=new Set(),counts={},due=new Map([[1,0],[2,0],[3,250],[5,500],[7,250]]),periods={1:1000,2:500,3:1500,5:2500,7:500};let nextMove=0,step=0,lastRender=0,record=false,measuredAt=0;
  function cast(power){const at=unit.getLocation(),now=Date.now()/1000,dx=power===1?8:2,dy=power===1?-4:0,duration=power===1?Math.hypot(dx,dy)/12+.2:power===5?2.5:[2,3,7].includes(power)?1.5:80;powers.ingest([{id:'world-render-'+(++serial),power,userId:nitro.sessionDataManager.userId,roomId:room,x:at.x,y:at.y,started:now,ends:now+duration,targets:[nitro.sessionDataManager.userId],combat:[1,2,3,7].includes(power)?{targetX:at.x+dx,targetY:at.y+dy,targetEnemyId:null,hitAt:now+(power===1?Math.hypot(dx,dy)/12:0),radius:power===7?2:1}:null}],now);if(record)counts[power]=(counts[power]||0)+1;}
  for(const key of [4,6,8,9])cast(key);
  function tick(now){if(cancel)return;const elapsed=now-begin;if(elapsed>=nextMove){move(...path[step++%path.length]);nextMove+=1600;}if(!record||now<measuredAt+seconds*1000)for(const [key,time] of due)if(elapsed>=time){cast(key);due.set(key,time+periods[key]);}if(now-lastRender>=33){lastRender=now;powers.render(now);if(record){const at=unit.getLocation();visited.add(Math.round(at.x)+','+Math.round(at.y));}}raf=requestAnimationFrame(tick);}
  raf=requestAnimationFrame(tick);await wait(4000);measuredAt=performance.now();for(const [key,offset] of [[1,0],[2,0],[3,250],[5,500],[7,250]])due.set(key,measuredAt-begin+offset);record=true;probe.begin();const updates=handler.__hittyWindowUpdates||0;
  window.worldRenderBenchmarkProgress={enabled,completed:rows.length,total:4};await wait(seconds*1000);record=false;const result=probe.finish();cancelAnimationFrame(raf);raf=null;powers.stopAll();
  if(engine.connection?._socket?.readyState!==1||visited.size<2)throw Error('Disconnected or no real walking');rows.push({enabled,...result,visited:visited.size,casts:counts,compactUpdates:(handler.__hittyWindowUpdates||0)-updates});
 }}finally{cancel=true;if(raf!==null)cancelAnimationFrame(raf);set(true);powers.dispose();probe.dispose();move(origin.x,origin.y);}
 const summary={};for(const enabled of [false,true]){const selected=rows.filter(row=>row.enabled===enabled);if(!selected.length)continue;const avg=key=>selected.reduce((a,b)=>a+b[key],0)/selected.length;summary[enabled?'optimized':'original']={fps:avg('fps'),frameP95Ms:avg('frameP95Ms'),low1PercentFps:avg('low1PercentFps')};}
 return {method:{seconds,order,origin,room,visualCasts:true,realWalking:true,viewport:[innerWidth,innerHeight]},rows,summary};
}
