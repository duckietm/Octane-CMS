import {createWorldPowers} from '../js/world-powers.js?v=34';
import {observeGameFrames} from '../js/world-fps.js?v=1';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function benchmarkPowers(nitro,{seconds=12,scenarios=['quiet','walking','walking-casts']}={}){
 const app=nitro.application,engine=nitro.roomEngine,room=engine.activeRoomId,session=nitro.roomSessionManager.getSession(room),object=engine.getRoomObject(room,session.ownRoomIndex,100);
 if(engine.connection?._socket?.readyState!==1)throw new Error('El cliente no está conectado; no se puede medir caminata real.');
 const origin={x:Math.round(object.getLocation().x),y:Math.round(object.getLocation().y)},path=[[origin.x+2,origin.y],[origin.x+2,origin.y-2],[origin.x,origin.y-2],[origin.x,origin.y]];
 const controllers={canvas:createWorldPowers(()=>nitro,()=>{},{renderer:'canvas'}),gpu:createWorldPowers(()=>nitro,()=>{},{renderer:'gpu'})};
 await Promise.all(Object.values(controllers).map(p=>p.ready));
 const move=(x,y)=>engine._roomObjectEventHandler.sendWalkUpdate(x,y),trials=[],probe=observeGameFrames(app);
 const gl=app.renderer.gl,ext=gl.getExtension('WEBGL_debug_renderer_info');
 const hardware={renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),viewport:[app.renderer.width,app.renderer.height],pixelRatio:app.renderer.resolution,visible:!document.hidden,tickerMaxFPS:app.ticker.maxFPS};
 let raf=null,cancel=false,serial=0;
 async function scenario(mode,name){
  Object.values(controllers).forEach(p=>p.stopAll());move(origin.x,origin.y);await wait(1800);
  const p=controllers[mode],walking=name!=='quiet',casting=name==='walking-casts';
  const begin=performance.now(),positions=new Set(),castCounts={},due=new Map([[1,0],[2,0],[3,250],[5,500],[7,250]]),periods={1:1000,2:500,3:1500,5:2500,7:500};
  let nextMove=0,step=0,lastRender=0,cpu=0,cpuCalls=0,record=false,measureStarted=0;
  function cast(power){
   const at=object.getLocation(),now=Date.now()/1000,projectile=power===1,offensive=[1,2,3,7].includes(power),dx=projectile?8:2,dy=projectile?-4:0;
   const duration=power===1?Math.hypot(dx,dy)/12+0.2:[2,3,7].includes(power)?1.5:power===5?2.5:80;
   p.ingest([{id:'fpsbench-'+(++serial),power,userId:nitro.sessionDataManager.userId,roomId:room,x:at.x,y:at.y,started:now,ends:now+duration,targets:[nitro.sessionDataManager.userId],combat:offensive?{targetX:at.x+dx,targetY:at.y+dy,targetEnemyId:null,hitAt:now+(projectile?Math.hypot(dx,dy)/12:0),radius:power===7?2:1}:null}],now);
   if(record)castCounts[power]=(castCounts[power]||0)+1;
  }
  if(casting)for(const key of [4,6,8,9])cast(key);
  function tick(now){
   if(cancel)return;const elapsed=now-begin;
   if(walking&&elapsed>=nextMove){move(...path[step++%path.length]);nextMove+=1600;}
   if(casting&&(!record||now<measureStarted+seconds*1000))for(const [key,time] of due)if(elapsed>=time){cast(key);due.set(key,time+periods[key]);}
   if(now-lastRender>=33){lastRender=now;const started=performance.now();p.render(now);if(record){cpu+=performance.now()-started;cpuCalls++;const at=object.getLocation();positions.add(Math.round(at.x)+','+Math.round(at.y));}}
   raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);await wait(4000);
  measureStarted=performance.now();if(casting)for(const [key,offset] of [[1,0],[2,0],[3,250],[5,500],[7,250]])due.set(key,measureStarted-begin+offset);
  probe.begin();cpu=0;cpuCalls=0;record=true;
  window.powersBenchmarkProgress={mode,scenario:name,started:Date.now(),completed:trials.length,total:scenarios.length*4};
  await wait(seconds*1000);record=false;const result=probe.finish();cancelAnimationFrame(raf);raf=null;p.stopAll();
  if(engine.connection?._socket?.readyState!==1)throw new Error('Se cerró la conexión durante la medición.');
  if(walking&&positions.size<2)throw new Error('No hubo caminata real durante la medición.');
  trials.push({mode,scenario:name,...result,effectUpdateCpuMeanMs:cpuCalls?cpu/cpuCalls:0,effectUpdateCalls:cpuCalls,castCounts,visitedTiles:positions.size,connected:true});
 }
 try{
  // A-B-B-A counterbalances warmed terrain, resource caches and run order.
  for(const mode of ['canvas','gpu','gpu','canvas'])for(const name of scenarios)await scenario(mode,name);
  move(origin.x,origin.y);await wait(2000);
  const summary=scenarios.map(scenario=>{
   const modes={};for(const mode of ['canvas','gpu']){const rows=trials.filter(t=>t.mode===mode&&t.scenario===scenario),average=key=>rows.reduce((n,t)=>n+t[key],0)/rows.length;modes[mode]={fps:average('fps'),low1PercentFps:average('low1PercentFps'),frameP95Ms:average('frameP95Ms'),effectUpdateCpuMeanMs:average('effectUpdateCpuMeanMs'),renderCpuMeanMs:average('renderCpuMeanMs')};}
   return {scenario,...modes,fpsChangePercent:(modes.gpu.fps/modes.canvas.fps-1)*100};
  });
  const report={hardware,method:{order:['canvas','gpu','gpu','canvas'],secondsPerScenario:seconds,warmupSeconds:4,room,origin,powers:'1–9; deterministic visual casts; real server walking; no mana or damage mutations',effectsUpdateHz:'same 33ms gate as the HUD'},trials,summary};
  window.powersBenchmarkProgress={completed:scenarios.length*4,total:scenarios.length*4,finished:true};return report;
 }finally{cancel=true;if(raf!==null)cancelAnimationFrame(raf);Object.values(controllers).forEach(p=>p.dispose());probe.dispose();move(origin.x,origin.y);}
}
