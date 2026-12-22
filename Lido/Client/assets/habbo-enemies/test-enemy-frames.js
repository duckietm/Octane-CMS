import {WowVfxPlayer} from '../js/wow-vfx-player.js?v=2';
import {prepareEnemyFrames} from '../js/world-enemy-frames.js?v=4';
import {g as Container,h as Sprite} from '../nitro-renderer.edf40803.js';
import {T as Texture} from '../vendor.1856757d.js';

export async function compareEnemyFrames(renderer,url){
 const original=await WowVfxPlayer.load(url),gpu=await prepareEnemyFrames(original,renderer),[w,h]=original.effect.frame_size;
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d'),texture=Texture.from(canvas),stage=new Container(),sprite=new Sprite(texture);stage.addChild(sprite);
 let cases=0,differentPixels=0,maskDifferences=0,maxDifference=0,firstDifference=null,normalDifferences=0,flashDifferences=0;
 try{
  for(const direction of original.directions)for(let frame=0;frame<original.effect.frame_count;frame++)for(const flash of [false,true]){
   const elapsed=(frame+.25)*original.effect.duration_ms/original.effect.frame_count,cached=gpu.frameAt(elapsed,direction.direction);
   ctx.clearRect(0,0,w,h);original.draw(ctx,elapsed,{direction:direction.direction,x:direction.anchor[0]*w,y:direction.anchor[1]*h,repeat:true});
   if(flash){ctx.globalCompositeOperation='source-atop';ctx.fillStyle='#ff463455';ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';}
   const pixels=ctx.getImageData(0,0,w,h).data;if(!flash)for(let i=0;i<w*h;i++)if(pixels[i*4+3]!==cached.alpha[i])maskDifferences++;
   texture.baseTexture.update();sprite.anchor.set(...direction.anchor);
   for(const scale of [1,.5,1.3]){
    sprite.scale.set(scale);sprite.position.set(renderer.width/2+.25,renderer.height/2+.75);sprite.texture=texture;renderer.render(stage);
    const b=sprite.getBounds(),x=Math.max(0,Math.floor(b.x)-2),y=Math.max(0,Math.floor(b.y)-2),cw=Math.min(renderer.width-x,Math.ceil(b.width)+4),ch=Math.min(renderer.height-y,Math.ceil(b.height)+4),a=new Uint8Array(cw*ch*4),c=new Uint8Array(a.length),gl=renderer.gl;
    gl.readPixels(x,renderer.height-y-ch,cw,ch,gl.RGBA,gl.UNSIGNED_BYTE,a);sprite.texture=flash?cached.flashTexture:cached.texture;renderer.render(stage);gl.readPixels(x,renderer.height-y-ch,cw,ch,gl.RGBA,gl.UNSIGNED_BYTE,c);cases++;
    const aa=new Uint32Array(a.buffer),cc=new Uint32Array(c.buffer);for(let i=0;i<aa.length;i++)if(aa[i]!==cc[i]){differentPixels++;if(flash)flashDifferences++;else normalDifferences++;for(let k=0;k<4;k++)maxDifference=Math.max(maxDifference,Math.abs(a[i*4+k]-c[i*4+k]));firstDifference??={flash,direction:direction.direction,frame,scale,a:[...a.slice(i*4,i*4+4)],c:[...c.slice(i*4,i*4+4)]};}
   }
  }
  return {id:original.effect.id,cases,differentPixels,maskDifferences,maxDifference,firstDifference,normalDifferences,flashDifferences};
 }finally{sprite.destroy({texture:false,baseTexture:false});stage.destroy();texture.destroy(true);gpu.dispose();}
}
