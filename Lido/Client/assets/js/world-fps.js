/** Counts actual main-stage renders, not the HUD's independently throttled RAF. */
export function observeGameFrames(application){
 const renderer=application.renderer,original=renderer.render;
 let enabled=false,start=0,last=null,frames=0,intervals=[],renderTimes=[];
 function wrapped(display,...args){
  const main=display===application.stage,now=performance.now();
  if(main&&enabled&&!document.hidden){if(last!==null)intervals.push(now-last);last=now;frames++;}
  try{return original.call(this,display,...args);}finally{if(main&&enabled&&!document.hidden)renderTimes.push(performance.now()-now);}
 }
 renderer.render=wrapped;
 return {
  begin(){start=performance.now();last=null;frames=0;intervals=[];renderTimes=[];enabled=true;},
  finish(){enabled=false;const durationMs=performance.now()-start,sorted=[...intervals].sort((a,b)=>a-b),slow=sorted.slice(Math.max(0,sorted.length-Math.ceil(sorted.length*.01))),sum=a=>a.reduce((n,v)=>n+v,0);
   return {durationMs,frames,fps:frames*1000/durationMs,frameP95Ms:sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.95))]||0,low1PercentFps:slow.length?1000/(sum(slow)/slow.length):0,renderCpuMeanMs:renderTimes.length?sum(renderTimes)/renderTimes.length:0,intervals};},
  dispose(){enabled=false;if(renderer.render===wrapped)renderer.render=original;}
 };
}

export function mountWorldFps(nitro){
 const text=document.createElement('span');text.className='rpg-fps-text';text.textContent='— FPS';text.setAttribute('aria-hidden','true');
 // Separate fixed element: it never participates in either HUD's layout.
 text.style.cssText='position:fixed;bottom:2px;z-index:66;font:10px/12px Arial,sans-serif;color:#b8ed69;white-space:nowrap;pointer-events:none;background:none;border:0;padding:0;margin:0;';document.body.append(text);
 let app=null,probe=null,closed=false;
 function update(){
  if(closed)return;const current=nitro()?.application;
  if(current!==app){probe?.dispose();app=current;probe=current?.renderer?observeGameFrames(current):null;probe?.begin();}
  if(probe){const sample=probe.finish();text.textContent=document.hidden?'— FPS':Math.round(sample.fps)+' FPS';probe.begin();}
  const chat=document.querySelector('#toolbar-chat-input-container')?.getBoundingClientRect(),dock=document.querySelector('.rpg-dock')?.getBoundingClientRect();
  const gap=chat&&dock&&dock.width?dock.left-chat.right:0;
  text.style.left=(gap>=48?(chat.right+dock.left)/2:innerWidth/2)+'px';text.style.transform='translateX(-50%)';
  text.hidden=!probe||document.body.classList.contains('hitty-is-loading')||document.documentElement.classList.contains('hitty-landing');
 }
 const timer=setInterval(update,1000);window.addEventListener('resize',update);document.addEventListener('visibilitychange',update);update();
 return ()=>{closed=true;clearInterval(timer);window.removeEventListener('resize',update);document.removeEventListener('visibilitychange',update);probe?.dispose();text.remove();};
}
