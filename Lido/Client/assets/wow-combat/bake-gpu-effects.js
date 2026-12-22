import {WowVfxPlayer} from '../js/wow-vfx-player.js?v=2';
import {g as Container,h as Sprite} from '../nitro-renderer.edf40803.js';
import {T as Texture} from '../vendor.1856757d.js';

/** Preserve the exact premultiplied edge pixels of Canvas's antialiased clip. */
export async function bakePremultipliedArea(renderer,url){
 const source=await WowVfxPlayer.load(url),effect=source.effect,[w,h]=effect.frame_size,f=source.directions[0];
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
 const texture=Texture.from(canvas),sprite=new Sprite(texture),stage=new Container();stage.addChild(sprite);renderer.resize(w,h);
 const length=w*h*4,data=new Uint8Array(length*effect.frame_count),hashes=[],gl=renderer.gl;
 for(let frame=0;frame<effect.frame_count;frame++){
  ctx.clearRect(0,0,w,h);ctx.save();ctx.beginPath();ctx.moveTo(w/2,0);ctx.lineTo(w,h/2);ctx.lineTo(w/2,h);ctx.lineTo(0,h/2);ctx.closePath();ctx.clip();
  source.draw(ctx,(frame+.25)*effect.duration_ms/effect.frame_count,{direction:0,x:f.anchor[0]*w,y:f.anchor[1]*h,repeat:true});ctx.restore();texture.baseTexture.update();
  renderer.render(stage);const pixels=new Uint8Array(length);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  for(let y=0;y<h;y++)data.set(pixels.subarray((h-1-y)*w*4,(h-y)*w*4),frame*length+y*w*4);
  const hash=await crypto.subtle.digest('SHA-256',data.subarray(frame*length,(frame+1)*length));hashes.push(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join(''));
 }
 sprite.destroy({texture:false,baseTexture:false});stage.destroy();texture.destroy(true);
 const compressed=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
 let binary='';for(let i=0;i<compressed.length;i+=16384)binary+=String.fromCharCode(...compressed.subarray(i,i+16384));
 return {manifest:{...effect,format:'hitty-vfx-gpu-v1',data_format:'premultiplied-rgba8',data_file:'frames.rgba.gz',prepared_frames:effect.frame_count,clipped_area:true,directions:[{direction:0,anchor:f.anchor,model_units_per_pixel:f.model_units_per_pixel,frame_hashes:hashes,data_offset:0}]},data:btoa(binary)};
}

/** Offline preparation using exactly the existing compositor, including its clip. */
export async function bakeGpuEffect(url,{maxDuration=null,clipArea=false}={}){
 const source=await WowVfxPlayer.load(url),effect=source.effect,[w,h]=effect.frame_size,pad=2;
 const count=maxDuration===null?effect.frame_count:Math.min(effect.frame_count,Math.ceil(maxDuration/effect.duration_ms*effect.frame_count));
 const frame=document.createElement('canvas');frame.width=w;frame.height=h;
 const ctx=frame.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;
 const facingIndices=clipArea?[0]:source.directions.map((_,d)=>d),output=[],directions=[];
 for(const d of facingIndices){
  const f=source.directions[d],atlas=document.createElement('canvas');atlas.width=effect.columns*(w+pad*2);atlas.height=Math.ceil(count/effect.columns)*(h+pad*2);
  const dest=atlas.getContext('2d');dest.imageSmoothingEnabled=false;const hashes=[];
  for(let i=0;i<count;i++){
   ctx.clearRect(0,0,w,h);ctx.save();
   if(clipArea){ctx.beginPath();ctx.moveTo(w/2,0);ctx.lineTo(w,h/2);ctx.lineTo(w/2,h);ctx.lineTo(0,h/2);ctx.closePath();ctx.clip();}
   // Choose the middle of the frame's interval to avoid floating-point boundary errors.
   source.draw(ctx,(i+.25)*effect.duration_ms/effect.frame_count,{direction:d,x:f.anchor[0]*w,y:f.anchor[1]*h,repeat:true});ctx.restore();
   const hash=await crypto.subtle.digest('SHA-256',ctx.getImageData(0,0,w,h).data);
   hashes.push(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join(''));
   const x=i%effect.columns*(w+pad*2)+pad,y=Math.floor(i/effect.columns)*(h+pad*2)+pad;
   dest.drawImage(frame,x,y);
   dest.drawImage(frame,0,0,1,h,x-pad,y,pad,h);dest.drawImage(frame,w-1,0,1,h,x+w,y,pad,h);
   dest.drawImage(frame,0,0,w,1,x,y-pad,w,pad);dest.drawImage(frame,0,h-1,w,1,x,y+h,w,pad);
   for(const [sx,sy,dx,dy] of [[0,0,x-pad,y-pad],[w-1,0,x+w,y-pad],[0,h-1,x-pad,y+h],[w-1,h-1,x+w,y+h]])dest.drawImage(frame,sx,sy,1,1,dx,dy,pad,pad);
  }
  output.push({image:`d${d}.png`,data:atlas.toDataURL('image/png').split(',')[1]});
  directions.push({direction:d,anchor:f.anchor,model_units_per_pixel:f.model_units_per_pixel,image:`d${d}.png`,frame_hashes:hashes});
 }
 return {manifest:{...effect,format:'hitty-vfx-gpu-v1',prepared_frames:count,padding:pad,clipped_area:clipArea,directions},output};
}
