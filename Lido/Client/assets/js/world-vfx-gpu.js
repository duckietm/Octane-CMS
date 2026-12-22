import {T as Texture} from '../vendor.1856757d.js';
import {gpuWork} from './world-gpu-work.js?v=1';
import {canPrepareFramesOffThread,prepareFramesOffThread} from './world-frame-preparation.js?v=2';

const shared=new Map();
export class GpuVfxPlayer {
 static async load(url){
  if(canPrepareFramesOffThread()){
   const roots=[],directions=[],deduplicated=new Map();let effect;
   try{await prepareFramesOffThread({kind:'gpu',url:new URL(url,location.href).href},async f=>{let texture=deduplicated.get(f.hash);if(!texture){texture=gpuWork.enqueue(()=>{const t=Texture.fromBuffer(f.rgba,f.w,f.h,{width:f.w,height:f.h,type:5121,alphaMode:2,scaleMode:0});roots.push(t);return t;});if(f.hash)deduplicated.set(f.hash,texture);}directions[f.direction].frames[f.index]=await texture;},data=>{effect=data;for(const d of data.directions)directions[d.direction]={...d,frames:[]};});return new GpuVfxPlayer(effect,directions,roots);}catch(error){for(const root of roots)root.destroy(true);throw error;}
  }
  const response=await fetch(url);if(!response.ok)throw new Error('No se pudo cargar '+url);
  const effect=await response.json();if(effect.format!=='hitty-vfx-gpu-v1')throw new Error('Formato GPU desconocido');
  const roots=[],directions=[],deduplicated=new Map();
  try{
   let raw=null;
   if(effect.data_file){const response=await fetch(new URL(effect.data_file,new URL(url,location.href)));if(!response.ok)throw new Error('No se pudo cargar '+effect.data_file);raw=new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());}
   for(const f of effect.directions){
    let img;
    for(let attempt=0;!raw&&attempt<3;attempt++){
     img=new Image();const src=new URL(f.image,new URL(url,location.href));if(attempt)src.searchParams.set('hittyRetry',String(attempt));img.src=src.href;
     try{await img.decode();break;}catch(error){if(attempt===2)throw error;}
    }
    const [w,h]=effect.frame_size,pad=effect.padding,count=effect.prepared_frames??effect.frame_count;
    const frames=[];for(let i=0;i<count;i++){
     const hash=f.frame_hashes?.[i];if(hash&&deduplicated.has(hash)){frames.push(deduplicated.get(hash));continue;}
     // Full-frame UVs keep the existing nearest-neighbour sampling unchanged.
     const texture=await gpuWork.enqueue(()=>{let texture;
     if(raw){const start=(f.data_offset||0)+i*w*h*4;texture=Texture.fromBuffer(raw.subarray(start,start+w*h*4),w,h,{width:w,height:h,type:5121,alphaMode:2,scaleMode:0});}
     else{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;ctx.drawImage(img,i%effect.columns*(w+2*pad)+pad,Math.floor(i/effect.columns)*(h+2*pad)+pad,w,h,0,0,w,h);texture=Texture.from(canvas);}
     return texture;});
     roots.push(texture);if(hash)deduplicated.set(hash,texture);frames.push(texture);
    }
    directions[f.direction]={...f,frames};
   }
   return new GpuVfxPlayer(effect,directions,roots);
  }catch(error){for(const root of roots)root.destroy(true);throw error;}
 }
 constructor(effect,directions,roots){this.effect=effect;this.directions=directions;this.roots=roots;this.warmed=new WeakMap();this.disposed=false;}
 frameAt(elapsed,direction,repeat=true){
  if(!repeat&&elapsed>=this.effect.duration_ms)return null;
  const frame=Math.min(this.effect.frame_count-1,Math.floor(Math.max(0,elapsed)%this.effect.duration_ms/this.effect.duration_ms*this.effect.frame_count));
  return this.directions[direction]?.frames[frame]??null;
 }
 warm(renderer){if(!renderer?.gl)return Promise.resolve();if(this.warmed.has(renderer))return this.warmed.get(renderer);const promise=Promise.all(this.roots.map(t=>gpuWork.enqueue(()=>{if(!this.disposed&&!t.baseTexture.destroyed)renderer.texture.bind(t.baseTexture);})));this.warmed.set(renderer,promise);promise.catch(()=>this.warmed.delete(renderer));return promise;}
 dispose(){this.disposed=true;for(const root of this.roots)root.destroy(true);this.roots.length=0;}
}
export async function acquireGpuVfx(url){
 let entry=shared.get(url);
 if(!entry){entry={references:0,promise:GpuVfxPlayer.load(url)};shared.set(url,entry);}
 entry.references++;let released=false;
 const release=()=>{if(released)return;released=true;if(--entry.references===0){shared.delete(url);entry.promise.then(p=>p.dispose(),()=>{});}};
 try{return {player:await entry.promise,release};}catch(error){release();throw error;}
}
