import {setWorldLegacyHeights} from '../js/world-legacy-heights.js?v=1';
export function testLegacyHeights(nitro){
 const Native=nitro.roomEngine.getLegacyWallGeometry(nitro.roomEngine.activeRoomId).constructor;let queries=0;
 const check=(a,b,key)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Legacy height mismatch: '+key);};
 for(const [x,y] of [[0,0],[600,360],[588,348],[1184,704]]){
  const dense=new Native(),sparse=new Native(),window={x,y,width:96,height:96},w=x+96,h=y+97;dense.initialize(w,h,0);for(let yy=0;yy<h;yy++)dense._heightMap[yy].fill(3.6);for(let yy=y;yy<y+96;yy++)dense._heightMap[yy].fill(0,x,x+96);setWorldLegacyHeights(sparse,window,3.6,0);
  for(let i=0;i<3000;i++){const xx=i*53%(w+4)-2,yy=i*97%(h+4)-2;for(const method of ['getHeight','isRoomTile','getFloorAltitude']){check(dense[method](xx,yy),sparse[method](xx,yy),method);queries++;}}
  for(const point of [[x,y],[x+95,y+95],[x+96,y],[x-1,y],[10.5,20],[10,20.5]])check(dense.getHeight(...point),sparse.getHeight(...point),'fractional/edge');
  for(const direction of ['r','l']){check(dense.getLocation(x,y,8,10,direction),sparse.getLocation(x,y,8,10,direction),'wall location');check(dense.getLocation(0,0,8,10,direction),sparse.getLocation(0,0,8,10,direction),'automatic wall location');}
  sparse.initialize(2,2,0);if(!sparse.setHeight(1,1,2)||sparse.getHeight(1,1)!==2)throw Error('Ordinary legacy initialization failed');dense.dispose();sparse.dispose();
 }
 return {queries,exact:true,wallLocations:true,ordinaryRooms:true};
}
