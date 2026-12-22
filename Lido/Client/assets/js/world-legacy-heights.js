/** Uniform streamed rectangles need no allocated matrix for the blocked prefix. */
export function setWorldLegacyHeights(legacy,window,blocked,floorHeight,enabled=true){
 if(!legacy.__hittyHeightAccess){
  const get=legacy.getHeight,set=legacy.setHeight,isTile=legacy.isRoomTile,initialize=legacy.initialize,reset=legacy.reset;
  legacy.getHeight=function(x,y){const state=this.__hittyHeightWindow;if(!state)return get.call(this,x,y);if(x<0||y<0||x>=this._width||y>=this._height||!Number.isInteger(y))return 0;const key=state.overrides.size?y+':'+x:null;if(key!==null&&state.overrides.has(key))return state.overrides.get(key);if(!Number.isInteger(x))return undefined;const w=state.window;return x>=w.x&&x<w.x+w.width&&y>=w.y&&y<w.y+w.height?0:state.blocked;};
  legacy.setHeight=function(x,y,value){const state=this.__hittyHeightWindow;if(!state)return set.call(this,x,y,value);if(x<0||y<0||x>=this._width||y>=this._height||!Number.isInteger(y))return false;state.overrides.set(y+':'+x,value);return true;};
  legacy.isRoomTile=function(x,y){return this.__hittyHeightWindow&&Number.isInteger(y)?x>=0&&y>=0&&x<this._width&&y<this._height&&this.getHeight(x,y)>=0:isTile.call(this,x,y);};
  legacy.initialize=function(...args){if(this.__hittyHeightWindow){this.__hittyHeightWindow=null;this._width=0;this._height=0;}return initialize.apply(this,args);};
  legacy.reset=function(...args){this.__hittyHeightWindow=null;return reset.apply(this,args);};
  legacy.__hittyHeightAccess={materialize(){if(!legacy.__hittyHeightWindow)return;const matrix=[];for(let y=0;y<legacy._height;y++){const row=[];for(let x=0;x<legacy._width;x++)row.push(legacy.getHeight(x,y));matrix.push(row);}legacy._heightMap=matrix;legacy.__hittyHeightWindow=null;}};
 }
 legacy._width=window.x+window.width;legacy._height=window.y+window.height+1;legacy._floorHeight=floorHeight;
 legacy.__hittyHeightWindow={window,blocked,overrides:new Map()};legacy._heightMap=[];
 if(!enabled)legacy.__hittyHeightAccess.materialize();
}
