// Installed before Nitro's React entry point. Completion follows native room readiness.
import {N as Nitro} from '../nitro-renderer.edf40803.js';
import {keepLoadingInBackground} from './hitty-background-load.js?v=1';
const backgroundLoad=keepLoadingInBackground(()=>Nitro.instance);
const loader=document.getElementById('hitty-loading');
if(loader){
 const fill=loader.querySelector('.hitty-load-track span'),percent=loader.querySelector('[data-percent]'),label=loader.querySelector('[data-stage]'),retry=loader.querySelector('button');
 document.body.classList.add('hitty-is-loading');let started=performance.now(),finished=false;
 const observer=new MutationObserver(()=>{const native=document.querySelector('.nitro-loading'),progress=native?.querySelector('[aria-valuenow]'),value=Number(progress?.getAttribute('aria-valuenow'));if(value>0&&value<100)set(Math.min(90,value),'Cargando recursos…');});observer.observe(document.getElementById('root'),{subtree:true,childList:true,attributes:true,attributeFilter:['aria-valuenow','style']});
 function set(value,text){fill.style.width=value+'%';percent.textContent=value+'%';label.textContent=text;loader.querySelector('[role=progressbar]').setAttribute('aria-valuenow',String(value));}
 window.addEventListener('hitty:loading-progress',e=>set(e.detail.percent,e.detail.label));
 window.addEventListener('hitty:client-ready',()=>{if(finished)return;finished=true;backgroundLoad();set(100,'¡Tu aventura está lista!');setTimeout(()=>{loader.hidden=true;document.body.classList.remove('hitty-is-loading');observer.disconnect();clearInterval(timer);},180);},{once:true});
 retry.onclick=()=>location.reload();
 const timer=setInterval(()=>{
  if(new URLSearchParams(location.search).get('world')!=='1'){
   const e=Nitro.instance?.roomEngine,id=e?.activeRoomId,s=Nitro.instance?.roomSessionManager?.getSession(id);
   if(id&&e.getRoomObject(id,s?.ownRoomIndex,100)&&e.getRoomInstanceRenderingCanvas(id,1)?.display?.children?.length>3)window.dispatchEvent(new Event('hitty:client-ready'));
  }
  const elapsed=performance.now()-started;if(!finished&&elapsed>45000){label.textContent='La carga está tardando. Puedes volver a conectar.';retry.hidden=false;}
 },1000);
 window.addEventListener('pagehide',()=>{observer.disconnect();clearInterval(timer);},{once:true});
}
