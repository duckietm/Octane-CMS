import {R as Variables} from '../nitro-renderer.edf40803.js';
import {rebaseMapData} from '../js/world-terrain-window.js?v=7';
import {installWorldFloorCache,translateWorldFloor} from '../js/world-floor-cache.js?v=3';
export function testFloorCache(nitro){
 const engine=nitro.roomEngine,source=engine.getRoomOwnObject(engine.activeRoomId).visualization,Parser=source._roomPlaneParser.constructor,live=engine.getRoomInstanceGeometry(engine.activeRoomId,1),Vector=live._loc.constructor,Geometry=live.constructor,p=new Parser();
 p.initializeTileMap(4,5);for(let y=0;y<4;y++)for(let x=0;x<4;x++)p.setTileHeight(x,y,0);p.initializeFromTileData(-1);const template=p.getMapData();p.dispose();
 let data=rebaseMapData(template,{x:100,y:100,width:4,height:4});const visuals=[];
 function make(optimized){const visual=new source.constructor();visual._data=source._data;visual.object={getLocation:()=>new Vector(100,100,0),model:{getValue:key=>key===Variables.ROOM_MAP_DATA?data:key===Variables.ROOM_RANDOM_SEED?1234:0}};visual.initializeRoomPlanes();visual.updatePlaneTypes('111','201','1');visual.updatePlaneVisibility(true,false,false);for(const plane of visual._planes)if(plane.type!==2)plane.canBeVisible=false;if(optimized)installWorldFloorCache(visual);visuals.push(visual);return visual;}
 const before=make(false),after=make(true),g=new Geometry(64,new Vector(135,30,0),new Vector(100,100,0));let cases=0,pixels=0;
 function compare(native,optimized){const a=native._planes.filter(p=>p.type===2),b=optimized._planes.filter(p=>p.type===2);if(a.length!==b.length)throw Error('Plane count changed');for(let i=0;i<a.length;i++){
  const x=a[i],y=b[i];if(x.visible!==y.visible)throw Error('Floor visibility changed');if(!x.visible)continue;
  for(const field of ['_width','_height','_relativeDepth'])if(x[field]!==y[field])throw Error('Floor '+field+' changed');
  if(JSON.stringify(x.offset)!==JSON.stringify(y.offset))throw Error('Screen offset changed');
  if(x.bitmapData&&y.bitmapData){const rgba=native._textureCache.getPixels(x.bitmapData),copy=optimized._textureCache.getPixels(y.bitmapData);if(rgba.length!==copy.length)throw Error('Texture size changed');for(let j=0;j<rgba.length;j++)if(rgba[j]!==copy[j])throw Error('Floor pixel changed at '+j);pixels+=rgba.length/4;}
 }cases++;}
 try{
  for(const scale of [32,64])for(const angle of [45,135,225,315])for(const [x,y] of [[100,100],[100.25,100.75],[101,102]]){g.scale=scale;g.direction=new Vector(angle,30,0);g.location=new Vector(x,y,0);before.updatePlanes(g,true,cases*300);after.updatePlanes(g,true,cases*300);compare(before,after);}
  const previous=data;data=rebaseMapData(template,{x:104,y:105,width:4,height:4});if(!translateWorldFloor(after,previous,data))throw Error('Translated plane was not reused');const moved=make(false);g.location=new Vector(104,105,0);moved.updatePlanes(g,true,9000);after.updatePlanes(g,true,9000);compare(moved,after);
  return {cases,pixels,exact:true,cache:after.__hittyFloorCache.stats};
 }finally{g.dispose();for(const visual of visuals){for(const plane of visual._planes)plane.dispose();const textures=new Set(visual._textureCache.RENDER_TEXTURE_CACHE);for(const texture of textures)if(texture.baseTexture&&!texture.baseTexture.destroyed)texture.destroy(true);visual._textureCache.RENDER_TEXTURE_POOL.clear();visual._textureCache.RENDER_TEXTURE_CACHE=[];visual._roomPlaneParser.dispose();}}
}
