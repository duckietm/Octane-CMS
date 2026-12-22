import {T as Texture} from '../vendor.1856757d.js';
import {gpuWork} from './world-gpu-work.js?v=1';
import {canPrepareFramesOffThread,prepareFramesOffThread} from './world-frame-preparation.js?v=1';

/** Original full frames, including the existing red hit flash. Prepared once, shared by mobs. */
export async function prepareEnemyFrames(player,renderer){
 const [w,h]=player.effect.frame_size,directions=[],roots=[];
 try{
  if(canPrepareFramesOffThread()){
   await prepareFramesOffThread({kind:'enemy',effect:player.effect,directions:player.directions.map(d=>({...d,layers:d.layers.map(l=>({blend:l.blend,url:l.img.src}))}))},async f=>{
    const prepared=await gpuWork.enqueue(()=>{const options={width:w,height:h,type:5121,alphaMode:2,scaleMode:0},texture=Texture.fromBuffer(f.rgba,w,h,options),flashTexture=Texture.fromBuffer(f.flash,w,h,options);roots.push(texture,flashTexture);if(renderer?.gl){renderer.texture.bind(texture.baseTexture);renderer.texture.bind(flashTexture.baseTexture);}return {texture,flashTexture,alpha:f.alpha};});(directions[f.direction]??=[])[f.index]=prepared;
   });
   return {effect:player.effect,frameAt(elapsed,direction,repeat=true){if(!repeat&&elapsed>=player.effect.duration_ms)return null;const time=Math.max(0,elapsed)%player.effect.duration_ms,index=Math.min(player.effect.frame_count-1,Math.floor(time/player.effect.duration_ms*player.effect.frame_count));return directions[direction]?.[index]??null;},dispose(){for(const texture of roots)texture.destroy(true);roots.length=0;}};
  }
  for(const direction of player.directions){
   const frames=[];
   for(let i=0;i<player.effect.frame_count;i++){
    const prepared=await gpuWork.enqueue(()=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;
    player.draw(ctx,(i+.25)*player.effect.duration_ms/player.effect.frame_count,{direction:direction.direction,x:direction.anchor[0]*w,y:direction.anchor[1]*h,repeat:true});
    const rgba=ctx.getImageData(0,0,w,h).data,alpha=new Uint8Array(w*h);for(let j=0;j<alpha.length;j++)alpha[j]=rgba[j*4+3];
    const texture=Texture.from(canvas);roots.push(texture);
    const flash=document.createElement('canvas');flash.width=w;flash.height=h;const g=flash.getContext('2d',{willReadFrequently:true});g.imageSmoothingEnabled=false;player.draw(g,(i+.25)*player.effect.duration_ms/player.effect.frame_count,{direction:direction.direction,x:direction.anchor[0]*w,y:direction.anchor[1]*h,repeat:true});g.globalCompositeOperation='source-atop';g.fillStyle='#ff463455';g.fillRect(0,0,w,h);g.globalCompositeOperation='source-over';
    const flashTexture=Texture.from(flash);roots.push(flashTexture);
    if(renderer?.gl){renderer.texture.bind(texture.baseTexture);renderer.texture.bind(flashTexture.baseTexture);}
    return {texture,flashTexture,alpha};});frames.push(prepared);
    // Spread decode/composition/upload over tasks instead of a long first-attack frame.
   }
   directions[direction.direction]=frames;
  }
  return {effect:player.effect,frameAt(elapsed,direction,repeat=true){if(!repeat&&elapsed>=player.effect.duration_ms)return null;const time=Math.max(0,elapsed)%player.effect.duration_ms,index=Math.min(player.effect.frame_count-1,Math.floor(time/player.effect.duration_ms*player.effect.frame_count));return directions[direction]?.[index]??null;},dispose(){for(const texture of roots)texture.destroy(true);roots.length=0;}};
 }catch(error){for(const texture of roots)texture.destroy(true);throw error;}
}
