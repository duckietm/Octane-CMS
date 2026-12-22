const bindings=new Map(),DURATION=400;
export function swingProgress(elapsed){return elapsed>=0&&elapsed<DURATION?Math.sin(Math.PI*elapsed/DURATION):0;}

/** Move the carried arm in its native posed cache; don't translate the torso. */
export function swingWeapon(object,geometry,start=performance.now()){
 const visual=object?.visualization;if(!visual||![26,27].includes(visual._effect))return;
 const old=bindings.get(visual);if(old){old.start=start;return;}
 const binding={visual,start,original:visual.update,cache:null,originalCache:null,extras:[]};bindings.set(visual,binding);
 function restoreExtras(){for(const [sprite,x,y] of binding.extras){sprite.offsetX=x;sprite.offsetY=y;}binding.extras=[];}
 function armOffset(){const elapsed=performance.now()-binding.start,amount=swingProgress(elapsed)*7*geometry.scale/64,dir=((Math.round((object.getDirection()?.x||0)/45)%8)+8)%8,vectors=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]],loc=object.getLocation(),[dx,dy]=vectors[dir],a=geometry.getScreenPoint(loc),b=geometry.getScreenPoint(new loc.constructor(loc.x+dx,loc.y+dy,loc.z)),norm=Math.hypot(b.x-a.x,b.y-a.y)||1;return {x:Math.round((b.x-a.x)/norm*amount),y:Math.round((b.y-a.y)/norm*amount),elapsed};}
 function restoreCache(){if(binding.cache&&binding.cache.getImageContainer===binding.wrapper)binding.cache.getImageContainer=binding.originalCache;binding.cache=null;}
 function patchAvatar(){const avatar=visual._avatarImage,cache=avatar?._cache;if(!cache||cache===binding.cache)return;restoreCache();binding.cache=cache;binding.originalCache=cache.getImageContainer;
  binding.wrapper=function(part,...args){const body=binding.originalCache.call(this,part,...args);if(!body||!['rightarm','rightitem'].includes(part))return body;const d=armOffset(),reg=body.regPoint.clone();reg.x+=d.x;reg.y+=d.y;const moved=Object.create(body);Object.defineProperties(moved,{regPoint:{value:reg},isCacheable:{value:false}});return moved;};cache.getImageContainer=binding.wrapper;
 }
 visual.update=function(...args){restoreExtras();patchAvatar();const d=armOffset();if(visual._avatarImage)visual._avatarImage._changes=true;visual._forcedAnimFrames=Math.max(2,visual._forcedAnimFrames);visual._updatesUntilFrameUpdate=0;
  if(d.elapsed>=DURATION){restoreCache();const result=binding.original.apply(this,args);visual.update=binding.original;bindings.delete(visual);return result;}
  const result=binding.original.apply(this,args);patchAvatar();
  // Class FX contain the held sword/staff, with separate flame and blade sprites.
  for(let index=2;index<visual._extraSpritesStartIndex;index++){const s=visual.getSprite(index);if(!s)continue;binding.extras.push([s,s.offsetX,s.offsetY]);s.offsetX+=d.x;s.offsetY+=d.y;}
  return result;
 };
}
export function stopWeaponSwings(){for(const b of bindings.values()){for(const [s,x,y] of b.extras){s.offsetX=x;s.offsetY=y;}if(b.cache&&b.cache.getImageContainer===b.wrapper)b.cache.getImageContainer=b.originalCache;if(b.visual.update!==b.original)b.visual.update=b.original;if(b.visual._avatarImage)b.visual._avatarImage._changes=true;b.visual._forcedAnimFrames=2;b.visual._updatesUntilFrameUpdate=0;}bindings.clear();}
