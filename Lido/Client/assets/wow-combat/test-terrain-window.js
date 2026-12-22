import {installWindowPlaneParser,rebaseMapData} from '../js/world-terrain-window.js?v=7';
import {installWorldProjection} from '../js/world-render-budget.js?v=3';
const check=(ok,message)=>{if(!ok)throw Error(message);};
function planes(p){const xyz=v=>v?[v.x,v.y,v.z]:null;return Array.from({length:p.planeCount},(_,i)=>({type:p.getPlaneType(i),loc:xyz(p.getPlaneLocation(i)),left:xyz(p.getPlaneLeftSide(i)),right:xyz(p.getPlaneRightSide(i)),norm:xyz(p.getPlaneNormal(i)),secondary:p.getPlaneSecondaryNormals(i)?.map(xyz),masks:Array.from({length:p.getPlaneMaskCount(i)},(_,j)=>[p.getPlaneMaskLeftSideLoc(i,j),p.getPlaneMaskRightSideLoc(i,j),p.getPlaneMaskLeftSideLength(i,j),p.getPlaneMaskRightSideLength(i,j)])}));}
export function testTerrainWindow(nitro){
 const engine=nitro.roomEngine,Parser=engine._roomMessageHandler._planeParser.constructor,original=Parser.prototype.__hittyNativeInitializeFromMapData??Parser.prototype.initializeFromMapData;
 const local=new Parser();local.initializeTileMap(96,97);for(let y=0;y<96;y++)for(let x=0;x<96;x++)local.setTileHeight(x,y,0);local.initializeFromTileData(-1);const template=local.getMapData();template.doors.push({x:-1,y:-1,z:0,dir:0});
 installWindowPlaneParser(Parser);const results=[];
 for(const [x,y] of [[0,0],[592,352],[608,368],[1184,704]]){
  const window={x,y,width:96,height:96},data=rebaseMapData(template,window),before=new Parser(),after=new Parser();
  let start=performance.now();check(original.call(before,data),'Original parse failed');const beforeMs=performance.now()-start;
  start=performance.now();check(after.initializeFromMapData(data),'Compact parse failed');const afterMs=performance.now()-start;
  check(JSON.stringify(planes(before))===JSON.stringify(planes(after)),'Plane mismatch at '+x+','+y);
  for(const [xx,yy] of [[x,y],[x+95,y+95],[x+47,y+47],[x,y+96],[0,0],[x-1,y],[x,y-1],[x+96,y]])for(const method of ['getTileHeight','getTileHeightOriginal','getTileHeightInternal'])check(before[method](xx,yy)===after[method](xx,yy),method+' mismatch at '+xx+','+yy);
  const round=after.getMapData();check(JSON.stringify(data.dimensions)===JSON.stringify(round.dimensions),'Bounds changed');check(round.width===data.width&&round.height===data.height,'Dimensions changed');
  after.addFloorHole('test',x+44,y+45,2,3);const holeMap=after.getMapData();check(holeMap.holeMap[0].x===x+44&&holeMap.holeMap[0].y===y+45,'Hole lost global coordinates');
  before.addFloorHole('test',x+44,y+45,2,3);const oldHoleMap=before.getMapData();original.call(before,oldHoleMap);after.initializeFromMapData(holeMap);check(JSON.stringify(planes(before))===JSON.stringify(planes(after)),'Hole plane mismatch');
  results.push({x,y,beforeMs,afterMs,planes:after.planeCount});before.dispose();after.dispose();
 }
 const moving=new Parser();let layoutReuses=0;
 for(const [x,y] of [[600,360],[584,360],[584,344],[600,344],[1184,704],[0,0]]){
  const data=rebaseMapData(template,{x,y,width:96,height:96}),baseline=new Parser();original.call(baseline,data);moving.initializeFromMapData(data);
  check(JSON.stringify(planes(baseline))===JSON.stringify(planes(moving)),'Reused plane mismatch at '+x+','+y);baseline.dispose();
 }
 layoutReuses=moving.__hittyLayoutReuses||0;check(layoutReuses===5,'Rectangular geometry was not reused');
 const beforeThickness=layoutReuses;moving.floorThicknessMultiplier=2;moving.initializeFromMapData(rebaseMapData(template,{x:16,y:16,width:96,height:96}));check((moving.__hittyLayoutReuses||0)===beforeThickness,'Thickness change reused stale geometry');moving.dispose();
 const ordinary=new Parser();ordinary.initializeFromMapData(template);check(ordinary.minX===0&&ordinary.tileMapWidth===96,'Ordinary room changed');ordinary.dispose();local.dispose();
 const native=engine.getRoomInstanceGeometry(engine.activeRoomId,1),Geometry=native.constructor,Vector=native._loc.constructor,g=new Geometry(64,new Vector(135,30,0),new Vector(640,400,0)),project=g.getScreenPosition;installWorldProjection(g);let projections=0;
 for(const angle of [45,135,225,315])for(const scale of [32,64,96])for(const location of [new Vector(0,0,0),new Vector(640.23,400.47,1.2),new Vector(1250,780,0)]){
  g.direction=new Vector(angle,30,0);g.scale=scale;g.location=location;
  for(let i=0;i<400;i++){const p=new Vector(i*3.21%1280,i*7.32%800,i%6/4),a=project.call(g,p),b=g.getScreenPosition(p);check(JSON.stringify(a)===JSON.stringify(b),'Projection changed');projections++;}
 }
 const displaced=new Vector(640,400,0);g.location=new Vector(640,400,0);g.setDisplacement(displaced,new Vector(.3,-.2,.4));check(JSON.stringify(project.call(g,displaced))===JSON.stringify(g.getScreenPosition(displaced)),'Displacement changed');g.dispose();
 return {terrain:results,layoutReuses,projections,exactPlanes:true,exactProjection:true,holes:true,ordinaryRooms:true};
}
