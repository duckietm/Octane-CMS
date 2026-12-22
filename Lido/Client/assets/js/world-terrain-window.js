import {setWorldLegacyHeights} from './world-legacy-heights.js?v=1';
// Rebase native parser work to the compact wire rectangle; restore world coordinates.
const windows=new WeakMap(),layouts=new WeakMap(),BLOCKED=-110;
export const terrainWindow=data=>windows.get(data);
export const sameTerrainLayout=(a,b)=>layouts.has(a)&&layouts.get(a)===layouts.get(b);
let reuseLayouts=true,sparseHeights=true;
export function windowFromModel(model){
 if(typeof model!=='string'||!model.startsWith('hitty-window-v1:'))return null;
 const parts=model.split(':'),[x,y,width,height]=parts.slice(1).map(Number);
 // Global coordinates use the native signed-short range. The transmitted
 // rectangle remains bounded independently of the continent's dimensions.
 return parts.length===5&&[x,y,width,height].every(Number.isInteger)&&x>=0&&y>=0&&width>0&&height>0&&width<=128&&height<=128&&x+width<=32767&&y+height<=32767?{x,y,width,height}:null;
}
function copyProperties(from,to){for(const key of ['width','height','wallHeight','fixedWallsHeight','restrictsDragging','restrictsScaling','restrictedScale'])to[key]=from[key];Object.assign(to.dimensions,from.dimensions);}
export function rebaseMapData(local,window){
 const result=new local.constructor();copyProperties(local,result);result.width=window.x+local.width;result.height=window.y+local.height;result.tileMap.length=result.height;
 for(let y=0;y<local.height;y++){const row=new Array(result.width);for(let x=0;x<local.width;x++)row[window.x+x]=local.tileMap[y]?.[x]??{height:BLOCKED};result.tileMap[window.y+y]=row;}
 result.dimensions.minX+=window.x;result.dimensions.maxX+=window.x;result.dimensions.minY+=window.y;result.dimensions.maxY+=window.y;
 for(const hole of local.holeMap)result.holeMap.push({...hole,x:hole.x+window.x,y:hole.y+window.y});
 for(const door of local.doors)result.doors.push({...door,...(door.x>=0&&door.y>=0?{x:door.x+window.x,y:door.y+window.y}:{})});
 windows.set(result,window);layouts.set(result,local);return result;
}
function localMapData(global,window){
 const result=new global.constructor();copyProperties(global,result);result.width=window.width;result.height=window.height+1;
 for(let y=0;y<result.height;y++){const row=[];for(let x=0;x<result.width;x++)row.push(global.tileMap[window.y+y]?.[window.x+x]??{height:BLOCKED});result.tileMap.push(row);}
 result.dimensions.minX-=window.x;result.dimensions.maxX-=window.x;result.dimensions.minY-=window.y;result.dimensions.maxY-=window.y;
 for(const hole of global.holeMap)result.holeMap.push({...hole,x:hole.x-window.x,y:hole.y-window.y});return result;
}
export function installWindowPlaneParser(PlaneParser){
 const proto=PlaneParser?.prototype;if(!proto||proto.__hittyCompactPlanes)return;
 const initialize=proto.initializeFromMapData,getMapData=proto.getMapData,reset=proto.reset;
 proto.__hittyNativeInitializeFromMapData=initialize;
 proto.reset=function(...args){this.__hittyWindow=null;this.__hittyLayout=null;return reset.apply(this,args);};
 proto.initializeFromMapData=function(data){
  const window=windows.get(data),layout=layouts.get(data),old=this.__hittyWindow;
  const thickness=[this._floorThicknessMultiplier,this._wallThicknessMultiplier].join(':');
  if(reuseLayouts&&window&&old&&layout&&this.__hittyLayout===layout&&this.__hittyThickness===thickness&&old.width===window.width&&old.height===window.height&&!data.holeMap.length&&!this._floorHoles?.size){
   for(const plane of this._planes){plane.loc.x+=window.x-old.x;plane.loc.y+=window.y-old.y;}
   this.__hittyWindow=window;this.__hittyLayoutReuses=(this.__hittyLayoutReuses||0)+1;return true;
  }
  this.__hittyWindow=null;this.__hittyLayout=null;if(!window)return initialize.call(this,data);
  const ok=initialize.call(this,localMapData(data,window));
  if(ok){for(const plane of this._planes){plane.loc.x+=window.x;plane.loc.y+=window.y;}this.__hittyWindow=window;this.__hittyLayout=layout;this.__hittyThickness=thickness;}return ok;
 };
 proto.getMapData=function(){const window=this.__hittyWindow;this.__hittyWindow=null;let data;try{data=getMapData.call(this);}finally{this.__hittyWindow=window;}return window?rebaseMapData(data,window):data;};
 for(const name of ['getTileHeight','getTileHeightOriginal','getTileHeightInternal','setTileHeight']){
  const original=proto[name];proto[name]=function(x,y,...args){if(name==='setTileHeight')this.__hittyLayout=null;const w=this.__hittyWindow;if(!w)return original.call(this,x,y,...args);
   if((name==='getTileHeight'||name==='getTileHeightInternal')&&(x<w.x||y<w.y)&&x>=0&&y>=0&&x<w.x+w.width&&y<w.y+w.height+1){const blocked=this.wallHeight+Math.min(20,this._fixedWallHeight===-1?this._floorHeight:this._fixedWallHeight);return name==='getTileHeight'?blocked:-blocked;}
   return original.call(this,x-w.x,y-w.y,...args);
  };
 }
 const addHole=proto.addFloorHole;proto.addFloorHole=function(id,x,y,...args){const w=this.__hittyWindow;return addHole.call(this,id,x-(w?.x??0),y-(w?.y??0),...args);};
 for(const [name,axis] of [['minX','x'],['maxX','x'],['minY','y'],['maxY','y'],['tileMapWidth','x'],['tileMapHeight','y']]){const d=Object.getOwnPropertyDescriptor(proto,name);if(d?.get)Object.defineProperty(proto,name,{...d,get(){return d.get.call(this)+(this.__hittyWindow?.[axis]??0);}});}
 proto.__hittyCompactPlanes=true;
}
export function installWorldTerrainWindow(engine){
 const handler=engine?._roomMessageHandler;if(!handler||handler.__hittyCompactModel)return;
 const PlaneParser=handler._planeParser?.constructor;if(!PlaneParser)return;installWindowPlaneParser(PlaneParser);
 const onModel=handler.onRoomModelEvent,templates=new Map();let enabled=true;
 handler.onRoomModelEvent=function(event){
  const parser=event?.getParser?.(),window=windowFromModel(parser?.model??parser?._model);
  if(!enabled||!window||!event.connection||!this._roomCreator||!engine.getRoomInstanceModelName(this._currentRoomId)?.startsWith('hitty_stream_'))return onModel.call(this,event);
  const legacy=this._roomCreator.getLegacyWallGeometry(this._currentRoomId);if(!legacy)return;
  try{
   const key=[window.width,window.height,parser.wallHeight,parser.scale].join(':');let template=templates.get(key);
   if(!template){const p=new PlaneParser();p.initializeTileMap(window.width,window.height+1);for(let y=0;y<window.height;y++)for(let x=0;x<window.width;x++)p.setTileHeight(x,y,0);p.initializeFromTileData(parser.wallHeight);p.restrictsDragging=parser.scale===64;p.restrictsScaling=parser.scale===64;p.restrictedScale=parser.scale===64?.5:1;template=p.getMapData();template.doors.push({x:-1,y:-1,z:0,dir:0});if(templates.size>=8)templates.delete(templates.keys().next().value);templates.set(key,template);p.dispose();}
   const data=rebaseMapData(template,window);
   if(this._planeParser._floorHoles?.size)data.holeMap.push(...this._planeParser.getMapData().holeMap);
   this._planeParser.initializeFromMapData(data);
   const blocked=this._planeParser.wallHeight+Math.min(20,parser.wallHeight===-1?this._planeParser.floorHeight:parser.wallHeight);
   legacy.scale=legacy.constructor.DEFAULT_SCALE;setWorldLegacyHeights(legacy,window,blocked,this._planeParser.floorHeight,sparseHeights);
   this._roomCreator.createRoomInstance(this._currentRoomId,data);handler.__hittyWindowUpdates=(handler.__hittyWindowUpdates||0)+1;
  }catch(error){this._planeParser.__hittyWindow=null;console.error('Preparación compacta de terreno: recuperación nativa',error);return onModel.call(this,event);}
 };handler.__hittyCompactModel={setEnabled(value){enabled=value;},setLayoutReuse(value){reuseLayouts=value;},setSparseHeights(value){sparseHeights=value;if(!value)engine.getLegacyWallGeometry(handler._currentRoomId)?.__hittyHeightAccess?.materialize();}};
}
