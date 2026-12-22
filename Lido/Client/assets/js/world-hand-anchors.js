// Resolve attachments from the same posed body-part images Nitro draws.
// This includes walking frames, mirrored directions, clothing and native FX offsets.
const tips=new WeakMap();
const weaponTips=new WeakMap();
function weaponTop(texture){
 if(weaponTips.has(texture))return weaponTips.get(texture);
 const source=texture.baseTexture?.resource?.source,f=texture.frame;if(!source||!f)return null;
 try{const c=document.createElement('canvas');c.width=f.width;c.height=f.height;const ctx=c.getContext('2d');ctx.drawImage(source,f.x,f.y,f.width,f.height,0,0,f.width,f.height);const data=ctx.getImageData(0,0,c.width,c.height).data;let first=-1,x=0,y=0,total=0;
  for(let yy=0;yy<c.height;yy++){for(let xx=0;xx<c.width;xx++){const a=data[(yy*c.width+xx)*4+3];if(a>128){if(first<0)first=yy;if(yy<=first+2){x+=(xx+.5)*a;y+=(yy+.5)*a;total+=a;}}}if(first>=0&&yy>first+2)break;}
  const tip=total?{x:x/total+(texture.trim?.x||0),y:y/total+(texture.trim?.y||0)}:null;weaponTips.set(texture,tip);return tip;
 }catch{return null;}
}
/** The physical staff tip in rightitem, excluding the separate fire/glow FX sprites. */
export function nativeWeaponTip(object){
 const v=object?.visualization,a=v?._avatarImage,main=v?.getSprite(0);if(!a?._cache||!a._mainAction||!main)return null;
 const body=a._cache.getImageContainer('rightitem',a._frameCounter),original=body?.hittyOriginalBody||body,weapon=original?.image?.children?.find(s=>s.texture?.textureCacheIds?.some(id=>/fx26_1|fx27_/.test(id)));if(!weapon)return null;
 const tip=weaponTop(weapon.texture),c=a._structure.getCanvas(a.getScale(),a._mainAction.definition.geometryType);if(!tip||!c)return null;weapon.transform.updateLocalTransform();const p=weapon.localTransform.apply(tip),shift=body.hittyDisplacementAt?.(p.y)||{x:0,y:0};
 return {x:main.offsetX+c.offset.x+c.regPoint.x+body.regPoint.x+p.x+shift.x,y:main.offsetY+c.offset.y+c.regPoint.y+body.regPoint.y+p.y+shift.y};
}
function fingertip(texture){
 if(tips.has(texture))return tips.get(texture);
 const source=texture.baseTexture?.resource?.source,frame=texture.frame;
 if(!source||!frame)return null;
 try{
  const canvas=document.createElement('canvas');canvas.width=frame.width;canvas.height=frame.height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,frame.x,frame.y,frame.width,frame.height,0,0,frame.width,frame.height);
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const carry=texture.textureCacheIds?.some(id=>/_crr_/.test(id));
  const raised=texture.textureCacheIds?.some(id=>/_(drk|wav|sig|blw|respect)_/.test(id));
  let total=0,xsum=0,ysum=0;
  if(carry){
   // Follow the bent skin silhouette from its shoulder. The lowest pixel can be an elbow.
   const w=canvas.width,h=canvas.height,dist=new Int16Array(w*h).fill(-1),queue=[];let top=0;
   while(top<h&&!Array.from({length:w},(_,x)=>data[(top*w+x)*4+3]>128).some(Boolean))top++;
   for(let x=0;x<w;x++)if(data[(top*w+x)*4+3]>128){const i=top*w+x;dist[i]=0;queue.push(i);}
   let max=0;for(let n=0;n<queue.length;n++){const i=queue[n],x=i%w,y=Math.floor(i/w);for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]){const xx=x+dx,yy=y+dy,j=yy*w+xx;if(xx<0||xx>=w||yy<0||yy>=h||dist[j]>=0||data[j*4+3]<=128)continue;dist[j]=dist[i]+1;max=Math.max(max,dist[j]);queue.push(j);}}
   for(const i of queue)if(dist[i]>=max-2){const a=data[i*4+3];total+=a;xsum+=(i%w+.5)*a;ysum+=(Math.floor(i/w)+.5)*a;}
  }else{
   let bottom=-1;for(let y=raised?0:canvas.height-1;raised?y<canvas.height&&bottom<0:y>=0&&bottom<0;raised?y++:y--)for(let x=0;x<canvas.width;x++)if(data[(y*canvas.width+x)*4+3]>128){bottom=y;break;}
   if(bottom<0){tips.set(texture,null);return null;}
   for(let y=raised?bottom:Math.max(0,bottom-3);y<=(raised?Math.min(canvas.height-1,bottom+3):bottom);y++)for(let x=0;x<canvas.width;x++){const a=data[(y*canvas.width+x)*4+3];if(a>128){total+=a;xsum+=(x+.5)*a;ysum+=(y+.5)*a;}}
  }
  if(!total){tips.set(texture,null);return null;}
  const tip={x:xsum/total+(texture.trim?.x||0),y:ysum/total+(texture.trim?.y||0)};tips.set(texture,tip);return tip;
 }catch{tips.set(texture,null);return null;}
}
export function nativeHands(object){
 const visual=object?.visualization,avatar=visual?._avatarImage,main=visual?.getSprite(0);
 if(!avatar?._cache||!avatar._mainAction||!main)return [];
 const canvas=avatar._structure.getCanvas(avatar.getScale(),avatar._mainAction.definition.geometryType);
 if(!canvas)return [];
 const order=avatar.getBodyParts('full',avatar._mainAction.definition.geometryType,avatar.getDirection());
 const result=[];
 for(const [part,hand] of [['rightarm','rh'],['leftarm','lh']]){
  const body=avatar._cache.getImageContainer(part,avatar._frameCounter);if(!body)continue;
  const skin=(body.hittyOriginalBody||body).image?.children?.find(s=>s.texture?.textureCacheIds?.some(id=>/_(rh|lh)_/.test(id)));
  if(!skin)continue;const tip=fingertip(skin.texture);if(!tip)continue;
  skin.transform.updateLocalTransform();const position=skin.localTransform.apply(tip),reg=body.regPoint;
  const shift=body.hittyDisplacementAt?.(position.y)||{x:0,y:0};
  result.push({hand,x:main.offsetX+canvas.offset.x+canvas.regPoint.x+reg.x+position.x+shift.x,y:main.offsetY+canvas.offset.y+canvas.regPoint.y+reg.y+position.y+shift.y,back:order.indexOf(part)>order.indexOf('torso')});
 }
 return result;
}
