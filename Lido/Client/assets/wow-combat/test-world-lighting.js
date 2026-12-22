// Isolated client-side fixtures; no users, objects or combat are sent to the server.
export function testWorldLighting(nitro){
 const lighting=window.__hittyDayNight,engine=nitro.roomEngine,room=engine.activeRoomId,session=nitro.roomSessionManager.getSession(room),renderer=nitro.application.renderer;
 const users=session.userDataManager._userDataByRoomIndex,getScreen=engine.getRoomObjectScreenLocation,getModel=engine.getRoomInstanceModelName;
 const ids=[],base=9000000,overlay=()=>nitro.application.stage.children.find(c=>c.name==='hitty-world-night');let moved=false;
 const assert=(value,message)=>{if(!value)throw Error(message);};
 const alphaAt=(data,target,x,y)=>data[(Math.floor(y*target.baseTexture.resolution)*Math.round(target.width*target.baseTexture.resolution)+Math.floor(x*target.baseTexture.resolution))*4+3];
 try{
  lighting.setPreviewHour(0);assert(overlay()?.visible,'Night overlay must be visible');
  const before=lighting.stats.visibleLights;
  engine.getRoomObjectScreenLocation=function(r,id,...args){return id===base&&moved?{x:renderer.screen.width-60,y:renderer.screen.height-40}:id>=base&&id<base+100?{x:60+(id-base)%10*65,y:130+Math.floor((id-base)/10)*40}:getScreen.call(this,r,id,...args);};
  users.set(base,{roomIndex:base,type:1});ids.push(base);lighting.setPreviewHour(0);
  assert(lighting.stats.visibleLights===before+1,'A second visible player must have their own light');
  const target=overlay().texture,pixels=renderer.extract.pixels(target);
  assert(alphaAt(pixels,target,60,118)<15,'Player light must clear the darkness at its centre');
  assert(alphaAt(pixels,target,5,5)>100,'Night must remain darker outside the light');
  moved=true;lighting.setPreviewHour(0);const movedPixels=renderer.extract.pixels(target);
  assert(alphaAt(movedPixels,target,60,118)>100,'The previous location must become dark after a player moves');
  assert(alphaAt(movedPixels,target,renderer.screen.width-60,renderer.screen.height-52)<15,'The light must follow the new player location');moved=false;
  for(let i=1;i<100;i++){users.set(base+i,{roomIndex:base+i,type:1});ids.push(base+i);}
  lighting.setPreviewHour(0);assert(lighting.stats.visibleLights===before+100,'Lighting must not silently omit players after a fixed uniform limit');
  engine.getRoomInstanceModelName=function(id){return id===room?'model_a':getModel.call(this,id);};
  lighting.setPreviewHour(0);assert(!overlay().visible,'Normal rooms must retain native lighting');
  engine.getRoomInstanceModelName=getModel;lighting.setPreviewHour(12);assert(!overlay().visible,'Daytime must skip the extra GPU pass');
  return {passed:true,movingLight:true,syntheticPlayers:100,centreAlpha:alphaAt(pixels,target,60,118),outsideAlpha:alphaAt(pixels,target,5,5),maskPixels:lighting.stats.maskPixels};
 }finally{
  for(const id of ids)users.delete(id);engine.getRoomObjectScreenLocation=getScreen;engine.getRoomInstanceModelName=getModel;lighting.setPreviewHour(null);
 }
}
