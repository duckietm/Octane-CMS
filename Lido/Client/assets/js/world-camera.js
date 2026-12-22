// Keep one projection for the outdoor scene. Moving the geometry on every
// frame rounds each furnishing independently and makes adjacent tiles wobble.
// A shared screen translation keeps their relative positions unchanged.
// Moderate dungeon zoom, with room below the player for retreating past the HUD.
export function dungeonCameraScale(height){return Math.max(.4,Math.min(.72,(height-220)/760));}
export function dungeonCameraPlayerY(height){return Math.max(height*.5,Math.min(height*.62,height-240));}
export function createWorldCamera(engine){
 const anchors=new WeakMap();
 return (room,id,position)=>{
  const canvas=engine.getRoomInstanceRenderingCanvas(room,id),geometry=canvas?.geometry;
  if(!geometry||!position||!canvas.scale)return;
  const anchor=anchors.get(canvas);
  // Keep far-away travel/teleports inside Nitro's depth clip. Rebase only
  // after a long journey, on whole tiles (integral pixel translations).
  if(!anchor||Math.max(Math.abs(position.x-anchor.x),Math.abs(position.y-anchor.y))>128){
   const origin=new position.constructor(Math.round(position.x),Math.round(position.y),position.z);
   geometry.adjustLocation(origin,25);anchors.set(canvas,{x:origin.x,y:origin.y});
  }
  const point=geometry.getScreenPoint(position);if(!point)return;
  const x=canvas._width/2-(Math.round(point.x)+Math.trunc(canvas._width/2))*canvas.scale;
  const y=canvas._height/2-(Math.round(point.y)+Math.trunc(canvas._height/2))*canvas.scale;
  // This native setter also updates mouse hit testing and room UI positions.
  const dungeon=engine.getRoomInstanceModelName?.(room)?.startsWith('hitty_dungeon_');
  const bias=dungeon?dungeonCameraPlayerY(canvas._height)-canvas._height*.5:0;
  engine.setRoomInstanceRenderingCanvasOffset(room,id,{x:Math.round(x),y:Math.round(y+bias)});
 };
}
