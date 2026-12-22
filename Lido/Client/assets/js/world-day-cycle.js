export const LIGHT_EXTENT=4.8;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
export function daylightAt(hour){
 hour=((hour%24)+24)%24;
 if(hour<5.5||hour>=20.5)return {hour,night:1,phase:'Noche'};
 if(hour<7)return {hour,night:1-smooth((hour-5.5)/1.5),phase:'Amanecer'};
 if(hour<18.5)return {hour,night:0,phase:'Día'};
 return {hour,night:smooth((hour-18.5)/2),phase:'Atardecer'};
}
export function lightStrength(x,y){
 // Radial falloff: every point at the same radius receives the same light.
 const distance=Math.hypot(x,y);
 return (1-smooth((distance-1.25)/(LIGHT_EXTENT-1.25)))*.98;
}
export function createWorldClock(now=()=>performance.now()){
 let state=null,offset=Infinity,preview=null;
 return {
  ingest(data){if(!data||!Number.isFinite(data.serverTime)||!(data.cycleSeconds>0)||!Number.isFinite(data.epoch)||!Number.isFinite(data.startHour))return;
   if(!state||data.epoch!==state.epoch||data.cycleSeconds!==state.cycleSeconds||data.startHour!==state.startHour)offset=Infinity;
   offset=Math.min(offset,now()-data.serverTime*1000);state=data;
  },
  sample(time=now()){
   if(!state&&preview===null)return {ready:false,label:'--:--',night:0,phase:'Conectando…'};
   const hour=preview??((((time-offset)/1000-state.epoch)/state.cycleSeconds*24+state.startHour)%24+24)%24;
   const minutes=Math.floor(hour*60)%1440;
   return {ready:true,...daylightAt(hour),label:String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')};
  },
  setPreviewHour(hour){preview=Number.isFinite(hour)?((hour%24)+24)%24:null;}
 };
}
