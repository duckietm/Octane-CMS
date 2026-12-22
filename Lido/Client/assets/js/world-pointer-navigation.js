import {unprojectTile} from './world-enemies.js?v=23';

export function createPointerNavigation(nitro,prediction){
 let lastRoom=null,lastTile=null,lastAt=0;
 function resolve(point){
  const n=nitro(),engine=n?.roomEngine,room=engine?.activeRoomId;
  if(!/^hitty_(stream|dungeon)_/.test(engine?.getRoomInstanceModelName(room)||'')||engine.isDecorating)return;
  const session=n.roomSessionManager.getSession(room);if(!session||session.isSpectator)return;
  const object=engine.getRoomObject(room,session.ownRoomIndex,100),canvas=engine.getRoomInstanceRenderingCanvas(room,1),view=n.application?.renderer?.view;
  if(!object||!canvas||!view)return;
  const rect=view.getBoundingClientRect(),screen=n.application.renderer.screen;
  const tile=unprojectTile({engine,room,object,unit:session.ownRoomIndex},canvas,canvas.geometry,(point.x-rect.left)*screen.width/rect.width,(point.y-rect.top)*screen.height/rect.height);
  // The loaded native terrain supplies the current limits, including arrivals
  // in expanded biomes. Never infer the world size from its original map.
  const terrain=engine.getLegacyWallGeometry(room),window=terrain?.__hittyHeightWindow?.window;
  if(!tile||tile[0]<0||tile[1]<0||window&&(tile[0]<window.x||tile[1]<window.y||tile[0]>=window.x+window.width||tile[1]>=window.y+window.height)||!terrain?.isRoomTile(...tile))return;
  return {engine,room,tile};
 }
 const navigate=point=>{
  const destination=resolve(point);if(!destination)return;
  const {engine,room,tile}=destination;
  prediction?.offer({x:tile[0],y:tile[1]});
  const key=tile.join(','),now=performance.now();
  // Reproject a stationary pointer while the camera follows the avatar, but
  // never flood the native path finder with the same destination every tick.
  if(lastRoom===room&&lastTile===key&&now-lastAt<1500)return;
  lastRoom=room;lastTile=key;lastAt=now;
  engine._roomObjectEventHandler.sendWalkUpdate(...tile);
 };
 // Send only native integer destinations. The local predictor may anticipate
 // adjacent tile segments; the server still owns paths and gameplay positions.
 return navigate;
}

export function installWorldTileMarkers(engine){
 for(const name of ['getRoomObjectCursor','getRoomObjectSelectionArrow']){
  const original=engine[name];if(!original||original.__hittyHiddenWorldMarker)continue;
  const wrapper=function(room){
   const object=original.call(this,room),visual=object?.visualization;
   if(visual&&!visual.__hittyWorldMarker){
    const update=visual.update;
    visual.update=function(...args){const result=update.apply(this,args);if(/^hitty_(stream|dungeon)_/.test(engine.getRoomInstanceModelName(room)||''))for(let i=0;i<this.spriteCount;i++){const sprite=this.getSprite(i);if(sprite)sprite.visible=false;}return result;};
    visual.__hittyWorldMarker=true;
   }
   return object;
  };
  wrapper.__hittyHiddenWorldMarker=true;engine[name]=wrapper;
  engine[name](engine.activeRoomId);
 }
}
