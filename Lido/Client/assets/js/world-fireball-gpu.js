import {T as Texture} from '../vendor.1856757d.js';

/** Shared, precomposed frames. No canvas drawing or pixel uploads during a cast. */
export class FireballGpuPlayer {
 static async load(url='/assets/wow-combat/gpu/166127/atlas.json'){
  const response=await fetch(url);if(!response.ok)throw new Error('No se pudo cargar la textura de Fireball');
  const effect=await response.json();
  if(effect.format!=='hitty-vfx-gpu-v1')throw new Error('Formato GPU desconocido');
  const roots=[],directions=[],images=[];
  try{
   for(const facing of effect.directions){
    let img;
    for(let attempt=0;attempt<3;attempt++){
     img=new Image();const src=new URL(facing.image,new URL(url,location.href));
     if(attempt)src.searchParams.set('hittyRetry',String(attempt));img.src=src.href;
     try{await img.decode();break;}catch(error){if(attempt===2)throw error;}
    }
    images.push(img);
    const [w,h]=effect.frame_size,pad=effect.padding;
    // Prepare once, never per cast. Full-frame UVs preserve the old canvas
    // texture's exact nearest-neighbour sampling at fractional world positions.
    // Cropped atlas UVs introduce rounding differences at pixel boundaries.
    const frames=Array.from({length:effect.frame_count},(_,frame)=>{
     const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
     const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
     ctx.drawImage(img,frame%effect.columns*(w+2*pad)+pad,Math.floor(frame/effect.columns)*(h+2*pad)+pad,w,h,0,0,w,h);
     const texture=Texture.from(canvas);roots.push(texture);return texture;
    });
    directions.push({...facing,frames});
   }
   return new FireballGpuPlayer(effect,directions,roots,images);
  }catch(error){
   for(const root of roots)root.destroy(true);throw error;
  }
 }
 constructor(effect,directions,roots,images){this.effect=effect;this.directions=directions;this.roots=roots;this.images=images;}
 warm(renderer){if(renderer?.gl&&renderer.texture)for(const texture of this.roots)renderer.texture.bind(texture.baseTexture);}
 frameAt(elapsed,direction,repeat=true){
  if(!repeat&&elapsed>=this.effect.duration_ms)return null;
  const frame=Math.min(this.effect.frame_count-1,Math.floor(Math.max(0,elapsed)%this.effect.duration_ms/this.effect.duration_ms*this.effect.frame_count));
  return this.directions[direction].frames[frame];
 }
 dispose(){
  for(const root of this.roots)root.destroy(true);this.roots.length=0;this.images.length=0;
 }
}
