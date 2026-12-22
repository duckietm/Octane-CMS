const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
const tile=p=>({x:Math.round(p.x),y:Math.round(p.y)});
const key=p=>p.x+','+p.y;
const directions=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];

// Check a short continuous segment against the same live tile collisions.
// Replanning from a rounded start alone can send a fractional avatar sideways
// to a grid waypoint on every pointer change, even on unobstructed ground.
function clearSegment(start,end,canStep){
 const count=Math.ceil(distance(start,end)*4);if(count>128)return false;
 let previous=tile(start);
 for(let i=1;i<=count;i++){
  const next=tile({x:start.x+(end.x-start.x)*i/count,y:start.y+(end.y-start.y)*i/count});
  if(!canStep(previous,next))return false;previous=next;
 }
 return true;
}

// Bounded local search, only when the destination/waypoint changes. Unknown
// terrain is blocked. Native pathfinding remains authoritative on the server.
export function predictedPath(start,goal,canStep,budget=256){
 if(!canStep(start,goal,true))return [];
 if(key(start)===key(goal))return [goal];
 const open=[{...start,g:0,f:distance(start,goal),line:0,parent:null}],best=new Map([[key(start),0]]);
 let count=0;
 while(open.length&&count++<budget){
  let index=0;for(let i=1;i<open.length;i++)if(open[i].f<open[index].f||open[i].f===open[index].f&&(open[i].line<open[index].line||open[i].line===open[index].line&&open[i].g>open[index].g))index=i;
  const node=open.splice(index,1)[0];
  if(key(node)===key(goal)){const path=[];for(let n=node;n.parent;n=n.parent)path.unshift({x:n.x,y:n.y});return path;}
  for(const [dx,dy] of directions){
   const next={x:node.x+dx,y:node.y+dy};if(!canStep(node,next))continue;
   const g=node.g+1,k=key(next);if((best.get(k)??Infinity)<=g)continue;
   const line=Math.abs((goal.x-start.x)*(next.y-start.y)-(goal.y-start.y)*(next.x-start.x));
   best.set(k,g);open.push({...next,g,f:g+distance(next,goal),line,parent:node});
  }
 }
 return [];
}

/** Predict ONLY the local avatar's presentation, never its gameplay position. */
export function createMovementPrediction(canStep,{lead=1.5,timeout=1000}={}){
 let position=null,authority=null,accepted=null,goal=null,route=[],lastTime=null,lastAck=0,lastIntent=0,active=false,recovering=false,rejected=null,heading=0,nextSearch=0,pendingIntent=null;
 const stats={intents:0,corrections:0,timeouts:0,teleports:0,searches:0,responses:[]};
 function reset(point,time,direction=heading){position={...point};authority={...point};accepted={...point};goal=null;route=[];lastTime=time;lastAck=time;lastIntent=time;active=false;recovering=false;rejected=null;heading=direction;nextSearch=0;pendingIntent=null;}
 function offer(target,time,native){
  if(!position)reset(native,time);
  const next=tile(target),k=key(next);if(rejected===k)return false;
  if(goal&&key(goal)===k)return active;
  if(!canStep(tile(position),next,true))return false;
  if(!active){position={...native};authority={...native};accepted={...native};lastAck=time;lastTime=time;}
  goal=next;route=[];nextSearch=0;active=true;recovering=false;rejected=null;lastIntent=time;stats.intents++;pendingIntent={time,position:{...position}};return true;
 }
 function confirm(origin,target,time,direction){
  const next=target||origin;if(!next)return;
  if(!position){reset(next,time,direction);return;}
  if(authority&&distance(authority,next)>6||Math.abs((position.z??0)-(next.z??0))>.5){reset(next,time,direction);stats.teleports++;return;}
  accepted={...next};lastAck=time;
  // One last step from the previous path may be in flight. Keep the existing
  // bounded anchor for that short gap if the packet moves against the new
  // intent; it must not stop or reverse the preview of a fresh turn.
  const against=(a,b)=>(goal.x-position.x)*(b.x-a.x)+(goal.y-position.y)*(b.y-a.y)<-.001;
  const oldTurn=active&&goal&&origin&&time-lastIntent<650&&(against(origin,next)||against(authority,next));
  if(!oldTurn)authority={...next};
  if(origin&&distance(origin,next)>.01)rejected=null;
  if(!active)heading=direction??heading;
 }
 function advance(target,amount,native){
  const d=distance(position,target);if(d<.0001)return false;
  const step=Math.min(1,amount/d),next={x:position.x+(target.x-position.x)*step,y:position.y+(target.y-position.y)*step,z:position.z};
  const from=tile(position),to=tile(next);
  if(!canStep(from,to))return false;
  // During the acknowledgement gap, the current native interpolation is also
  // a valid bounded anchor. A perpendicular turn should not stall merely
  // because the old endpoint lies one full step ahead in another direction.
  const nativeBound=lastTime-lastIntent<650&&native&&(distance(next,native)<=lead||distance(next,native)<distance(position,native));
  if(!recovering&&!nativeBound&&distance(next,authority)>lead&&distance(next,authority)>distance(position,authority))return false;
  const desired=(Math.atan2(next.y-position.y,next.x-position.x)*180/Math.PI+90+360)%360;
  // Habbo supplies eight discrete facings, not a continuous rotation. Sweeping
  // through those frames on a reversal makes the avatar look in unrelated
  // directions. A small sector hysteresis also prevents boundary flicker.
  const diff=(desired-heading+540)%360-180;
  if(!recovering&&Math.abs(diff)>26)heading=Math.round(desired/45)*45%360;
  position=next;return true;
 }
 function sample(time,native,stepMs=500){
  if(!position)reset(native,time);
  const dt=Math.min(40,Math.max(0,time-(lastTime??time)));lastTime=time;
  if(time-lastIntent>=650&&accepted)authority={...accepted};
  if(!active){position={...native};return {position:{...position},owned:false,moving:false,heading};}
  if(time-lastAck>timeout&&!recovering){recovering=true;rejected=goal&&key(goal);route=[];stats.timeouts++;}
  // The confirmed endpoint is one full native step ahead of interpolation.
  // Compare corrections to the actual native presentation, so that a normal
  // incoming step doesn't repeatedly interrupt an otherwise valid preview.
  // A recently accepted turn can point behind the old native interpolation.
  // Do not walk back toward that old presentation while the preview remains
  // inside the bound of the server's latest accepted endpoint.
  // A redirect can arrive just after the server started a 500 ms old step.
  // Let that step finish before deciding the new intent was refused. Advance
  // still enforces the same lead bound during this short acknowledgement gap.
  if(time-lastIntent>650&&distance(position,native)>lead+.1&&distance(position,authority)>lead+.1&&!recovering){recovering=true;route=[];stats.corrections++;}
  let moving=false;
  if(recovering){
   // Follow the native interpolation if prediction was refused or became stale.
   // Corrections are bounded per frame, rather than snapping across tiles.
   const target=tile(native);
   if(distance(position,native)<.75)moving=advance(native,dt/stepMs*1.25,native);
   if(!moving){
    if(!route.length&&time>=nextSearch){stats.searches++;nextSearch=time+200;route=predictedPath(tile(position),target,canStep,128);}
    if(route.length){moving=advance(route[0],dt/stepMs*1.25,native);if(distance(position,route[0])<.001)route.shift();}
   }
   if(distance(position,native)<.025){position={...native};active=false;recovering=false;goal=null;route=[];}
  }else if(goal){
   if(!route.length&&distance(position,goal)>.001&&time>=nextSearch){stats.searches++;nextSearch=time+200;route=clearSegment(position,goal,canStep)?[goal]:predictedPath(tile(position),goal,canStep,128);}
   if(route.length){
    const waypoint=route[0],dx=waypoint.x-position.x,dy=waypoint.y-position.y,nx=native.x-position.x,ny=native.y-position.y;
    // Gently catch up when the server has accepted the same direction, without
    // taking control away from a freshly reversed pointer.
    const aligned=dx*nx+dy*ny>0&&distance(position,native)>.5;
    moving=advance(waypoint,dt/stepMs*(aligned?1.12:1),native);if(distance(position,waypoint)<.001)route.shift();
   }
   // Hand presentation back to native logic only once the real avatar arrived.
   if(distance(position,goal)<.001&&distance(native,goal)<.08){position={...native};goal=null;active=false;route=[];}
  }
  if(pendingIntent&&moving&&distance(position,pendingIntent.position)>.001){stats.responses.push(time-pendingIntent.time);if(stats.responses.length>24)stats.responses.shift();pendingIntent=null;}
  return {position:{...position},owned:active,moving,heading:Math.round(heading/45)*45%360};
 }
 return {offer,confirm,sample,reset,stats,get active(){return active;}};
}
