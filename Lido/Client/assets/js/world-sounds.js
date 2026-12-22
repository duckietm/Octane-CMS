let audioContext=null,banks=0;
const buffers=new Map();
function context(){const Constructor=globalThis.AudioContext||globalThis.webkitAudioContext;return audioContext??=(Constructor?new Constructor():null);}
function buffer(url){if(!buffers.has(url)){const promise=fetch(url).then(r=>{if(!r.ok)throw new Error('Audio no disponible');return r.arrayBuffer();}).then(data=>context().decodeAudioData(data)).catch(error=>{buffers.delete(url);throw error;});buffers.set(url,promise);}return buffers.get(url);}

/** Decode each existing sound once; every cast uses a lightweight source, not a new media player. */
export function createWorldSounds(){
 banks++;const voices=new Set(),fallback=new Map();let disposed=false;
 const unlock=()=>{if(context()?.state==='suspended')audioContext.resume().catch(()=>{});};
 window.addEventListener('pointerdown',unlock,true);window.addEventListener('keydown',unlock,true);
 function prepare(url){if(context())buffer(url).catch(()=>{});else if(!fallback.has(url)){const a=new Audio(url);a.preload='auto';fallback.set(url,[a]);}}
 function stop(){for(const voice of voices){try{voice.stop?.();voice.audio?.pause();}catch{}voice.disconnect?.();}voices.clear();}
 function play(url,volume=.45){
  if(disposed||voices.size>=12)return;
  const ctx=context();
  if(ctx){
   if(ctx.state!=='running')return;
   const reserved={};voices.add(reserved);const requested=performance.now();
   buffer(url).then(data=>{
    if(disposed||!voices.has(reserved))return;
    voices.delete(reserved);if(performance.now()-requested>1000)return;
    const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=data;gain.gain.value=volume;source.connect(gain);gain.connect(ctx.destination);voices.add(source);
    source.onended=()=>{voices.delete(source);source.disconnect();gain.disconnect();};source.start();
   }).catch(()=>voices.delete(reserved));
  }else{
   prepare(url);const pool=fallback.get(url);let audio=pool.find(a=>a.paused||a.ended);if(!audio){audio=new Audio(url);pool.push(audio);}audio.volume=volume;try{audio.currentTime=0;}catch{}
   const voice={audio};voices.add(voice);const finish=()=>voices.delete(voice);audio.onended=finish;audio.onerror=finish;audio.play().catch(finish);
  }
 }
 return {prepare,play,stop,dispose(){if(disposed)return;disposed=true;stop();window.removeEventListener('pointerdown',unlock,true);window.removeEventListener('keydown',unlock,true);for(const pool of fallback.values())for(const audio of pool){audio.pause();audio.removeAttribute('src');}fallback.clear();if(--banks===0){audioContext?.close().catch(()=>{});audioContext=null;buffers.clear();}}};
}
