import {terrainWindow,sameTerrainLayout} from './world-terrain-window.js?v=8';
const shape=plane=>[plane._width,plane._height,...['_cornerA','_cornerB','_cornerC','_cornerD'].flatMap(key=>[plane[key]?.x,plane[key]?.y])].join(':');
const view=geometry=>[geometry.scale,geometry.direction.x,geometry.direction.y,geometry.direction.z].join(':');
/** Camera translation changes screen offsets, but not the pixels in a static floor. */
export function installWorldFloorCache(visual){
 if(!visual||visual.__hittyFloorCache)return visual?.__hittyFloorCache;
 let enabled=true;const stats={reused:0,native:0},wrapped=new WeakSet(),updatePlanes=visual.updatePlanes;
 visual.updatePlanes=function(...args){
  for(const plane of this._planes||[])if(plane.type===2&&!wrapped.has(plane)){
   wrapped.add(plane);const update=plane.update;let lastView=null,lastShape=null;
   plane.update=function(geometry,time){
    const currentView=geometry&&view(geometry);
    if(enabled&&geometry&&this.visible&&!this._disposed&&this._geometryUpdateId!==geometry.updateId&&lastView===currentView&&this._bitmapData&&!this.needsNewTexture(geometry,time)){
     this.updateCorners(geometry);
     const origin=geometry.getScreenPosition(this._origin);
     if(origin&&shape(this)===lastShape&&this._bitmapData.width===this._width&&this._bitmapData.height===this._height){
      this._relativeDepth=Math.max(this._cornerA.z,this._cornerB.z,this._cornerC.z,this._cornerD.z)-origin.z-(this._location.z+Math.min(0,this._leftSide.z,this._rightSide.z))*8;
      this._geometryUpdateId=geometry.updateId;stats.reused++;return true;
     }
    }
    const result=update.call(this,geometry,time);lastView=currentView;lastShape=shape(this);stats.native++;return result;
   };
  }
  return updatePlanes.apply(this,args);
 };
 return visual.__hittyFloorCache={stats,get enabled(){return enabled;},setEnabled(value){enabled=value;}};
}
/** Only the tagged, uniform rectangular world map can reuse translated planes. */
export function translateWorldFloor(visual,previous,next){
 const a=terrainWindow(previous),b=terrainWindow(next),parser=visual?._roomPlaneParser;
 if(!a||!b||!sameTerrainLayout(previous,next)||!visual?._isPlaneSet||!parser?.__hittyWindow||!visual.__hittyFloorCache?.enabled||a.width!==b.width||a.height!==b.height||previous.wallHeight!==next.wallHeight||previous.holeMap.length||next.holeMap.length||parser._floorHoles?.size)return false;
 if(parser.__hittyWindow.x!==a.x||parser.__hittyWindow.y!==a.y||visual._planes.length!==parser.planeCount)return false;
 const dx=b.x-a.x,dy=b.y-a.y;
 for(const plane of visual._planes){if(!plane?._location||plane._disposed)return false;}
 for(const plane of visual._planes){plane._location.x+=dx;plane._location.y+=dy;plane._geometryUpdateId=-1;}
 for(const plane of parser._planes){plane.loc.x+=dx;plane.loc.y+=dy;}
 parser.__hittyWindow=b;visual._boundingRectangle=null;visual.updateModelCounter=-1;
 visual.__hittyFloorCache.stats.translations=(visual.__hittyFloorCache.stats.translations||0)+1;
 return true;
}
