import {WowVfxPlayer} from '../js/wow-vfx-player.js?v=2';
import {acquireGpuVfx} from '../js/world-vfx-gpu.js?v=6';
import {g as Container,h as Sprite} from '../nitro-renderer.edf40803.js';
import {T as Texture} from '../vendor.1856757d.js';

export async function compareGpuEffect(renderer,url,gpuUrl,{scaleFactor=.3}={}){
 const source=await WowVfxPlayer.load(url),lease=await acquireGpuVfx(gpuUrl),gpu=lease.player;
 const [w,h]=source.effect.frame_size,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
 const texture=Texture.from(canvas),stage=new Container(),sprite=new Sprite(texture);stage.addChild(sprite);
 const gl=renderer.gl;let renderCases=0,differentPixels=0,maxChannelDifference=0,firstDifference=null;
 for(const f of gpu.directions.filter(Boolean))for(let frame=0;frame<f.frames.length;frame++){
  const elapsed=(frame+.25)*source.effect.duration_ms/source.effect.frame_count,d=f.direction;
  ctx.clearRect(0,0,w,h);ctx.save();
  if(gpu.effect.clipped_area){ctx.beginPath();ctx.moveTo(w/2,0);ctx.lineTo(w,h/2);ctx.lineTo(w/2,h);ctx.lineTo(0,h/2);ctx.closePath();ctx.clip();}
  source.draw(ctx,elapsed,{direction:d,x:f.anchor[0]*w,y:f.anchor[1]*h,repeat:true});ctx.restore();texture.baseTexture.update();
  for(const zoom of [1,.5,1.3]){
   sprite.anchor.set(...f.anchor);sprite.scale.set(source.directions[d].model_units_per_pixel*64*scaleFactor*zoom);sprite.position.set(renderer.width/2+.25,renderer.height/2+.75);
   sprite.texture=texture;renderer.render(stage);
   const b=sprite.getBounds(),x=Math.max(0,Math.floor(b.x)-2),y=Math.max(0,Math.floor(b.y)-2),cw=Math.min(renderer.width-x,Math.ceil(b.width)+4),ch=Math.min(renderer.height-y,Math.ceil(b.height)+4);
   const a=new Uint8Array(cw*ch*4),c=new Uint8Array(a.length);gl.readPixels(x,renderer.height-y-ch,cw,ch,gl.RGBA,gl.UNSIGNED_BYTE,a);
   sprite.texture=gpu.frameAt(elapsed,d,true);renderer.render(stage);gl.readPixels(x,renderer.height-y-ch,cw,ch,gl.RGBA,gl.UNSIGNED_BYTE,c);renderCases++;
   const ai=new Uint32Array(a.buffer),ci=new Uint32Array(c.buffer);
   for(let p=0;p<ai.length;p++)if(ai[p]!==ci[p]){differentPixels++;if(!firstDifference)firstDifference={direction:d,frame,zoom};for(let k=0;k<4;k++)maxChannelDifference=Math.max(maxChannelDifference,Math.abs(a[p*4+k]-c[p*4+k]));}
  }
 }
 let updates=0;const saved=gpu.roots.map(t=>t.baseTexture.update);
 gpu.roots.forEach(t=>{t.baseTexture.update=()=>updates++;});for(let i=0;i<5000;i++)gpu.frameAt(i/5000*Math.min(source.effect.duration_ms,gpu.effect.prepared_frames/source.effect.frame_count*source.effect.duration_ms),gpu.directions.findIndex(Boolean),true);
 gpu.roots.forEach((t,i)=>{t.baseTexture.update=saved[i];});
 sprite.destroy({texture:false,baseTexture:false});stage.destroy();texture.destroy(true);
 const result={id:source.effect.id,preparedFrames:gpu.directions.filter(Boolean).reduce((n,d)=>n+d.frames.length,0),uniqueTextures:gpu.roots.length,textureBytes:gpu.roots.length*w*h*4,renderCases,differentPixels,maxChannelDifference,firstDifference,frameSelectionUpdates:updates};
 lease.release();return result;
}
