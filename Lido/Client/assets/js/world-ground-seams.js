import {T as Texture} from '../vendor.1856757d.js';

const TYPES=new Set(['country_grass','xmas11_stonefloor','fantasy_c22_cobblestonefloor','kasja_sghibli_l_dirt','tiki_sand','xmas_c15_snow','country_soil','wildwest_floor2']);
const cache=new WeakMap(),flattened=new WeakSet();

// These outdoor ground furnishings contain raised dark sides and leave small
// gaps between their top faces. Reuse their original artwork as a flat ground
// diamond, with four pixels of overlap to cover fractional camera sampling.
function flatTexture(texture){
 if(flattened.has(texture))return texture;
 if(cache.has(texture))return cache.get(texture);
 const source=texture?.baseTexture?.resource?.source,frame=texture?.frame;
 if(!source||!frame||frame.width<60||texture.rotate)return null;
 const input=document.createElement('canvas');input.width=frame.width;input.height=frame.height;
 const ctx=input.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(source,frame.x,frame.y,frame.width,frame.height,0,0,input.width,input.height);
 const pixels=ctx.getImageData(0,0,input.width,input.height).data;
 const output=document.createElement('canvas');output.width=136;output.height=72;
 const painter=output.getContext('2d'),image=painter.createImageData(136,72);
 const center=input.width/2,topHeight=input.height;
 for(let y=0;y<72;y++)for(let x=0;x<136;x++){
  const dx=(x+.5-68)/68,dy=(y+.5-36)/36;
  if(Math.abs(dx)+Math.abs(dy)>1)continue;
  const sx=Math.max(0,Math.min(input.width-1,Math.round(center+dx*(center-3))));
  const sy=Math.max(0,Math.min(input.height-1,Math.round(topHeight/2+dy*(topHeight/2-4))));
  const from=(sy*input.width+sx)*4,to=(y*136+x)*4;
  for(let c=0;c<4;c++)image.data[to+c]=pixels[from+c];
 }
 painter.putImageData(image,0,0);const result=Texture.from(output);
 cache.set(texture,result);flattened.add(result);return result;
}

export function installWorldGroundSeams(canvas,engine,room){
 if(!canvas)return;
 const seen=canvas.__hittyFlatGround||(canvas.__hittyFlatGround=new WeakSet());
 for(const object of canvas._container?.objects?.values()||[]){
  const visual=object?.visualization;
  if(!visual||seen.has(visual)||!TYPES.has(object.type))continue;
  seen.add(visual);const update=visual.update;
  // Let the terrain budget recognize the native visualization even when this
  // artwork adapter was installed first for newly streamed objects.
  visual.__hittyGroundNativeUpdate=update;
  visual.update=function(...args){
   const result=update.apply(this,args);
   if(engine.getRoomInstanceModelName(room)?.startsWith('hitty_stream_')&&args[0]?.scale===64&&object.model?.getValue('furniture_size_x')===2&&object.model?.getValue('furniture_size_y')===2){
    const sprite=this.getSprite(0),texture=flatTexture(sprite?.texture);
    if(texture){sprite.texture=texture;sprite.offsetX=-68;sprite.offsetY=-20;}
   }
   return result;
  };
 }
}
