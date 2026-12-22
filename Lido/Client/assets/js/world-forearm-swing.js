const bindings=new Map(),DURATION=400;
export function swingProgress(elapsed){return elapsed>=0&&elapsed<DURATION?Math.sin(Math.PI*elapsed/DURATION):0;}
export function forearmWeight(y,shoulder,hand){return Math.max(0,Math.min(1,(y-shoulder)/Math.max(1,hand-shoulder)));}
// Sprite atlases may store a direction rotated by 90 degrees. Slice in the
// sprite's logical coordinates, rather than skipping those packed textures.
export function stripFrame(texture,row,height){
 const f=texture.frame,u=texture._uvs,logicalHeight=texture.trim?.height??texture.orig.height;
 if(!texture.rotate)return new f.constructor(f.x,f.y+row,f.width,height);
 if(!u)return null;
 const w=texture.baseTexture.width,h=texture.baseTexture.height,a=row/logicalHeight,b=(row+height)/logicalHeight;
 const points=[[u.x0+(u.x3-u.x0)*a,u.y0+(u.y3-u.y0)*a],[u.x1+(u.x2-u.x1)*a,u.y1+(u.y2-u.y1)*a],[u.x0+(u.x3-u.x0)*b,u.y0+(u.y3-u.y0)*b],[u.x1+(u.x2-u.x1)*b,u.y1+(u.y2-u.y1)*b]];
 const xs=points.map(p=>Math.round(p[0]*w)),ys=points.map(p=>Math.round(p[1]*h));
 return new f.constructor(Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
}

/** Bend the forearm pixels; the shoulder, torso and original cached pose stay fixed. */
export function swingWeapon(object,geometry,start=performance.now()){
 const visual=object?.visualization;if(!visual||![26,27].includes(visual._effect))return;
 const old=bindings.get(visual);if(old){old.start=start;return;}
 const b={visual,start,original:visual.update,cache:null,extras:[],poses:new Map()};bindings.set(visual,b);
 function restoreExtras(){for(const [s,x,y] of b.extras){s.offsetX=x;s.offsetY=y;}b.extras=[];}
 function displacement(){const elapsed=performance.now()-b.start,amount=swingProgress(elapsed)*4*geometry.scale/64,dir=((Math.round((object.getDirection()?.x||0)/45)%8)+8)%8,vectors=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]],loc=object.getLocation(),[dx,dy]=vectors[dir],a=geometry.getScreenPoint(loc),z=geometry.getScreenPoint(new loc.constructor(loc.x+dx,loc.y+dy,loc.z)),norm=Math.hypot(z.x-a.x,z.y-a.y)||1;return {x:(z.x-a.x)/norm*amount,y:(z.y-a.y)/norm*amount,elapsed};}
 function pose(body,part){
  let p=b.poses.get(body.image);if(p)return p;
  const image=new body.image.constructor(),pieces=[],textures=[];let top=Infinity,bottom=-Infinity;
  for(const child of body.image.children||[]){
   const t=child.texture,f=t?.frame;if(!f||(f.width<=1&&f.height<=1))continue;child.transform.updateLocalTransform();const matrix=child.localTransform,ox=(t.trim?.x||0)-(child.anchor?.x||0)*t.orig.width,oy=(t.trim?.y||0)-(child.anchor?.y||0)*t.orig.height,width=t.trim?.width??t.orig.width,height=t.trim?.height??t.orig.height;
   for(let row=0;row<height;row+=2){const size=Math.min(2,height-row),frame=stripFrame(t,row,size);if(!frame)continue;const texture=new t.constructor(t.baseTexture,frame,new f.constructor(0,0,width,size),null,t.rotate||0),s=new child.constructor(texture),point=matrix.apply({x:ox,y:oy+row});textures.push(texture);s.scale.copyFrom(child.scale);s.rotation=child.rotation;s.skew.copyFrom(child.skew);s.tint=child.tint;s.alpha=child.alpha;s.blendMode=child.blendMode;image.addChild(s);pieces.push({s,x:point.x,y:point.y});top=Math.min(top,point.y);bottom=Math.max(bottom,point.y+size);}
  }
  p={image,pieces,textures,shoulder:top+8,hand:Math.max(top+18,bottom-3),part};b.poses.set(body.image,p);return p;
 }
 function restore(){restoreExtras();if(b.cache&&b.cache.getImageContainer===b.wrapper)b.cache.getImageContainer=b.originalCache;if(b.avatar&&b.avatar.getBodyParts===b.partsWrapper)b.avatar.getBodyParts=b.originalParts;b.avatar=null;b.cache=null;}
 function destroyPoses(){for(const p of b.poses.values()){p.image.destroy({children:true});for(const t of p.textures)t.destroy(false);}b.poses.clear();}
 function patch(){const cache=visual._avatarImage?._cache;if(!cache||cache===b.cache)return;restore();b.cache=cache;b.originalCache=cache.getImageContainer;
  const avatar=visual._avatarImage;if(avatar.getBodyParts){b.avatar=avatar;b.originalParts=avatar.getBodyParts;b.partsWrapper=function(...args){const order=b.originalParts.apply(this,args),arm=order.indexOf('rightarm'),torso=order.indexOf('torso');if(arm<0||torso<0||arm<torso)return order;const next=order.filter(p=>p!=='rightarm');next.splice(next.indexOf('torso'),0,'rightarm');return next;};avatar.getBodyParts=b.partsWrapper;}
  b.wrapper=function(part,...args){const body=b.originalCache.call(this,part,...args);if(!body?.image?.children||!['rightarm','rightitem'].includes(part))return body;const d=displacement(),p=pose(body,part);if(!p.pieces.length)return body;
   const weight=y=>part==='rightitem'?1:forearmWeight(y,p.shoulder,p.hand);
   for(const q of p.pieces){const w=weight(q.y);q.s.position.set(q.x+Math.round(d.x*w),q.y+Math.round(d.y*w));}
   const moved=Object.create(body);Object.defineProperties(moved,{image:{value:p.image},isCacheable:{value:false},hittyOriginalBody:{value:body},hittyDisplacementAt:{value:y=>({x:Math.round(d.x*weight(y)),y:Math.round(d.y*weight(y))})}});return moved;
  };cache.getImageContainer=b.wrapper;
 }
 b.cancel=()=>{restore();visual.update=b.original;if(visual._avatarImage)visual._avatarImage._changes=true;visual._forcedAnimFrames=2;visual._updatesUntilFrameUpdate=0;destroyPoses();bindings.delete(visual);};
 visual.update=function(...args){restoreExtras();patch();const d=displacement();if(visual._avatarImage)visual._avatarImage._changes=true;visual._forcedAnimFrames=Math.max(2,visual._forcedAnimFrames);visual._updatesUntilFrameUpdate=0;
  if(d.elapsed>=DURATION){b.cancel();return b.original.apply(this,args);}
  const result=b.original.apply(this,args);patch();
  for(let index=2;index<visual._extraSpritesStartIndex;index++){const s=visual.getSprite(index);if(!s)continue;b.extras.push([s,s.offsetX,s.offsetY]);s.offsetX+=Math.round(d.x);s.offsetY+=Math.round(d.y);}
  return result;
 };
}
export function stopWeaponSwings(){for(const b of [...bindings.values()])b.cancel();}
