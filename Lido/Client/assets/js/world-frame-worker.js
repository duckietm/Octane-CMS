/** Decode and compose large source atlases away from the game/render thread. */
import {premultiplyVfxPixels} from './world-vfx-pixels.js?v=1';
const jobs=[],acks=new Map();let running=false;
onmessage=e=>{const m=e.data;if(m.type==='ack'){const ack=acks.get(m.token);if(ack){acks.delete(m.token);m.error?ack.reject(new Error(m.error)):ack.resolve();}return;}jobs.push(m);drain();};
async function drain(){if(running)return;running=true;while(jobs.length){const job=jobs.shift();try{await prepare(job);postMessage({id:job.id,type:'done'});}catch(e){postMessage({id:job.id,type:'error',error:e.message});}}running=false;}
async function image(url){const r=await fetch(url);if(!r.ok)throw new Error('No se pudo cargar un atlas.');return createImageBitmap(await r.blob());}
async function prepare(job){
 const images=[],pending=new Set();let token=0,failure=null;
 async function emit(data,transfers=[]){if(failure)throw failure;const key=job.id+':'+(++token);const ack=new Promise((resolve,reject)=>acks.set(key,{resolve,reject}));pending.add(ack);ack.then(()=>pending.delete(ack),e=>{failure=e;pending.delete(ack);});postMessage({id:job.id,type:'frame',token:key,...data},transfers);if(pending.size>=16)await Promise.race(pending);}
 try{
  if(job.kind==='gpu'){
   const r=await fetch(job.url);if(!r.ok)throw new Error('No se pudo cargar el efecto GPU.');const effect=await r.json();if(effect.format!=='hitty-vfx-gpu-v1')throw new Error('Formato GPU desconocido.');postMessage({id:job.id,type:'metadata',effect});
   const [w,h]=effect.frame_size,count=effect.prepared_frames??effect.frame_count,pad=effect.padding,hashes=new Set();let raw=null;
   if(effect.data_file){const r=await fetch(new URL(effect.data_file,job.url));if(!r.ok)throw new Error('No se pudo cargar el efecto.');raw=new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());}
   for(const direction of effect.directions){let bitmap=null,canvas=null,ctx=null;if(!raw){bitmap=await image(new URL(direction.image,job.url));images.push(bitmap);canvas=new OffscreenCanvas(w,h);ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;}
    for(let index=0;index<count;index++){const hash=direction.frame_hashes?.[index];if(hash&&hashes.has(hash)){await emit({direction:direction.direction,index,hash});continue;}
     let rgba;if(raw){const start=(direction.data_offset||0)+index*w*h*4;rgba=raw.slice(start,start+w*h*4);}else{ctx.clearRect(0,0,w,h);ctx.drawImage(bitmap,index%effect.columns*(w+2*pad)+pad,Math.floor(index/effect.columns)*(h+2*pad)+pad,w,h,0,0,w,h);rgba=ctx.getImageData(0,0,w,h).data;}
     // The raw area bake is already premultiplied. PNG/canvas pixels are not.
     if(!raw)premultiplyVfxPixels(rgba);
     if(hash)hashes.add(hash);await emit({direction:direction.direction,index,hash,w,h,rgba},[rgba.buffer]);
    }
   }
  }else{
   const effect=job.effect,[w,h]=effect.frame_size,canvas=new OffscreenCanvas(w,h),ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;
   for(const direction of job.directions){const layers=[];for(const layer of direction.layers){const bitmap=await image(layer.url);images.push(bitmap);layers.push({...layer,bitmap});}
    for(let index=0;index<effect.frame_count;index++){
     ctx.clearRect(0,0,w,h);for(const layer of layers){ctx.globalCompositeOperation=layer.blend==='add'?'lighter':'source-over';ctx.drawImage(layer.bitmap,index%effect.columns*w,Math.floor(index/effect.columns)*h,w,h,0,0,w,h);}ctx.globalCompositeOperation='source-over';
     const rgba=ctx.getImageData(0,0,w,h).data,alpha=new Uint8Array(w*h);for(let i=0;i<alpha.length;i++)alpha[i]=rgba[i*4+3];
     ctx.globalCompositeOperation='source-atop';ctx.fillStyle='#ff463455';ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';const flash=ctx.getImageData(0,0,w,h).data;
     await emit({direction:direction.direction,index,w,h,rgba,flash,alpha},[rgba.buffer,flash.buffer,alpha.buffer]);
    }
   }
  }
  await Promise.all(pending);
  if(failure)throw failure;
 }finally{for(const bitmap of images)bitmap.close();}
}
