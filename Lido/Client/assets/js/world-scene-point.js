// Scene coordinates belong to the fixed canvas projection, not to the local
// avatar's rounded sprite. Otherwise steering shifts enemies/effects by the
// avatar's changing subpixel rounding error, even when they are stationary.
export function projectScenePoint(canvas,geometry,position){
 const p=geometry.getScreenPosition(position);if(!p)return null;
 return {x:Math.trunc(canvas._width/2)+p.x,y:Math.trunc(canvas._height/2)+p.y,depth:p.z+Math.abs(p.x)*.00000012-.01};
}
