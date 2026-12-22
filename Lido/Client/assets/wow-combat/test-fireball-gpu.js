/** Run against the actual bundled Pixi/WebGL renderer, after loading the preview. */
export async function verifyFireballGpu({source,gpu,renderer,stage,sprite,Texture}){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=160;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;
 const original=Texture.from(canvas);
 const gl=renderer.gl,width=renderer.width,height=renderer.height;
 const left=new Uint8Array(width*height*4),right=new Uint8Array(left.length);
 let rgbaDifferences=0,renderDifferences=0,maxChannelDifference=0,renderCases=0;
 for(let d=0;d<4;d++)for(let frame=0;frame<16;frame++){
  const elapsed=frame*1000/16,f=source.directions[d],texture=gpu.frameAt(elapsed,d);
  ctx.clearRect(0,0,160,160);source.draw(ctx,elapsed,{direction:d,x:f.anchor[0]*160,y:f.anchor[1]*160,repeat:true});
  const image=texture.baseTexture.resource.source;
  const a=ctx.getImageData(0,0,160,160).data,b=image.getContext('2d').getImageData(0,0,160,160).data;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])rgbaDifferences++;
  original.baseTexture.update();sprite.anchor.set(...f.anchor);
  for(const zoom of [1,.5,1.3]){
   sprite.scale.set(f.model_units_per_pixel*64*.25*zoom);sprite.position.set(160.25,110.75);
   sprite.texture=original;renderer.render(stage);gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,left);
   sprite.texture=texture;renderer.render(stage);gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,right);renderCases++;
   for(let i=0;i<left.length;i++)if(left[i]!==right[i]){renderDifferences++;maxChannelDifference=Math.max(maxChannelDifference,Math.abs(left[i]-right[i]));}
  }
 }
 const rootIds=gpu.directions.map(d=>d.frames.map(f=>f.baseTexture.uid));
 if(gpu.frameAt(250,1)!==gpu.frameAt(1250,1))throw new Error('Repeated casts must reuse the same frame texture');
 if(gpu.frameAt(1000,0)!==gpu.frameAt(0,0)||gpu.frameAt(1000,0,false)!==null)throw new Error('Animation timing changed');
 // A UV/frame change must never dirty pixel data or trigger BaseTexture.update().
 let uploads=0;const saved=gpu.roots.map(root=>root.baseTexture.update);
 gpu.roots.forEach(root=>{root.baseTexture.update=()=>uploads++;});
 for(let i=0;i<5000;i++)sprite.texture=gpu.frameAt(i*16,i%4);
 gpu.roots.forEach((root,i)=>{root.baseTexture.update=saved[i];});
 // getImageData unpremultiplies alpha and may round differently after PNG decode.
 // Compare the actual premultiplied WebGL output to decide visual equivalence.
 const result={frames:64,renderCases,rgbaReadbackDifferences:rgbaDifferences,renderDifferences,maxChannelDifference,updatesDuring5000FrameSelections:uploads,sharedBaseTextures:new Set(rootIds.flat()).size,webgl:!!gl,scaleMode:original.baseTexture.scaleMode};
 sprite.texture=gpu.frameAt(0,0);original.destroy(true);
 if(renderDifferences||uploads)throw Object.assign(new Error('Fireball comparison failed'),{result});
 return result;
}
