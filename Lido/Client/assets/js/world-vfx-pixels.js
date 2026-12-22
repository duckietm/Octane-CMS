/** Canvas exposes straight RGBA; Pixi's raw GPU frames use premultiplied RGBA. */
export function premultiplyVfxPixels(rgba){
 for(let i=0;i<rgba.length;i+=4){const alpha=rgba[i+3];if(alpha===255)continue;rgba[i]=Math.round(rgba[i]*alpha/255);rgba[i+1]=Math.round(rgba[i+1]*alpha/255);rgba[i+2]=Math.round(rgba[i+2]*alpha/255);}
 return rgba;
}
