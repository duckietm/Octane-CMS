// Identical native projection arithmetic and clipping, for outdoor canvases only.
export function installWorldProjection(geometry){
 if(!geometry||geometry.__hittyProjection||!geometry._loc||!geometry._x||!geometry._depth)return;
 const original=geometry.getScreenPosition;let enabled=true,update=-1,xAxis,yAxis,depthAxis,xLength,yLength,depthLength;
 geometry.getScreenPosition=function(point){
  if(!enabled)return original.call(this,point);
  if(update!==this.updateId){update=this.updateId;xAxis=this._x;yAxis=this._y;depthAxis=this._depth;xLength=xAxis.length;yLength=yAxis.length;depthLength=depthAxis.length;}
  const dx=(point.x-this._loc.x)*this._x_scale,dy=(point.y-this._loc.y)*this._y_scale,dz=(point.z-this._loc.z)*this._z_scale;
  let depth=depthLength>0?(dx*depthAxis.x+dy*depthAxis.y+dz*depthAxis.z)/depthLength:-1;
  if(depth<this._clipNear||depth>this._clipFar)return null;
  const x=(xLength>0?(dx*xAxis.x+dy*xAxis.y+dz*xAxis.z)/xLength:-1)*this._scale;
  const y=-(yLength>0?(dx*yAxis.x+dy*yAxis.y+dz*yAxis.z)/yLength:-1)*this._scale;
  // Empty displacement maps need no coordinate key or lookup.
  if(this._displacements?.size){const d=this.getDisplacenent(point);if(d){const a=(point.x-this._loc.x+d.x)*this._x_scale,b=(point.y-this._loc.y+d.y)*this._y_scale,c=(point.z-this._loc.z+d.z)*this._z_scale;depth=depthLength>0?(a*depthAxis.x+b*depthAxis.y+c*depthAxis.z)/depthLength:-1;}}
  return new this._loc.constructor(x,y,depth);
 };
 geometry.__hittyProjection={setEnabled(value){enabled=value;},restore(){geometry.getScreenPosition=original;delete geometry.__hittyProjection;}};
}
// Reuse settled native furniture, including the thousands of construction
// pieces in expanded settlements. Custom updates and running animations stay native.
export function installStaticTerrainUpdates(canvas){
 if(!canvas)return;if(canvas.__hittyStaticTerrain){canvas.__hittyStaticTerrain();return;}
 const examined=new WeakSet();let enabled=true;
 function refresh(){for(const object of canvas._container?.objects?.values()||[]){
  const visual=object?.visualization;
  if(visual&&!examined.has(visual)){
   examined.add(visual);
   if(object.model?.getValue('furniture_size_x')>0){
    let base=Object.getPrototypeOf(visual);while(base&&!Object.hasOwn(base,'updateAnimation'))base=Object.getPrototypeOf(base);
    const animation=base&&String(base.updateAnimation),zeroAnimation=/^updateAnimation\([^)]*\)\{\s*return\s+0\s*\}$/.test(animation);
    // Native single-frame and completed animations are stable until an object,
    // model, scale or direction changes. Keep active/custom animations native.
    const nativeAnimation=animation?.includes('this.updateAnimations(')&&animation?.includes('this._directionChanged');
    const nativeUpdate=visual.__hittyGroundNativeUpdate||visual.update;
    if(base&&(zeroAnimation||nativeAnimation)&&nativeUpdate===base.update){
     const update=visual.update;
     visual.update=function(geometry,time,visible,slow){
      const settled=zeroAnimation||this._animationData?.animationOver===true&&!this._directionChanged;
      if(enabled&&settled&&this._data&&this.totalSprites>0&&this.object?.model&&this.updateObjectCounter===this.object.updateCounter&&this.updateModelCounter===this.object.model.updateCounter&&this._scale===geometry?.scale&&this._lastCameraAngle===geometry.direction.x&&!this._alphaChanged&&!this._animationNumber)return;
      return update.call(this,geometry,time,visible,slow);
     };visual.__hittyStaticTerrain=true;
    }
   }
  }
 }}refresh.setEnabled=value=>{enabled=value;};canvas.__hittyStaticTerrain=refresh;refresh();
}
