const tile=p=>({x:Math.round(p.x),y:Math.round(p.y),z:p.z??0});
const key=p=>p.x+','+p.y;
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
const same=(a,b)=>distance(a,b)<1e-6;
// Native RoomLayout ordering, costs (10/14) and first-insertion tie breaking.
const neighbors=[[-1,0],[1,0],[0,-1],[0,1],[1,1],[-1,-1],[1,-1],[-1,1]];
export function predictedTilePath(start,goal,canStep,budget=192){
 start=tile(start);goal=tile(goal);
 if(same(start,goal))return [];
 const full=canStep(start,goal,true);if(!full&&canStep.failure?.reason!=='loading')return [];
 const heuristic=p=>10*(Math.abs(p.x-goal.x)+Math.abs(p.y-goal.y));
 const open=[{...start,g:0,f:heuristic(start),parent:null}],nodes=new Map([[key(start),open[0]]]),closed=new Set();
 let closest=open[0];
 const unwind=node=>{const path=[];for(let n=node;n.parent;n=n.parent)path.unshift({x:n.x,y:n.y,z:start.z});Object.defineProperty(path,'partial',{value:!full});return path;};
 for(let count=0;open.length&&count<budget;count++){
  let index=0;for(let i=1;i<open.length;i++)if(open[i].f<open[index].f)index=i;
  const node=open.splice(index,1)[0];
  if(heuristic(node)<heuristic(closest))closest=node;
  if(same(node,goal))return unwind(node);
  closed.add(key(node));
  for(const [dx,dy] of neighbors){
   const next={x:node.x+dx,y:node.y+dy},k=key(next);if(closed.has(k)||!canStep(node,next))continue;
   const g=node.g+(dx&&dy?14:10),old=nodes.get(k);if(old&&old.g<=g)continue;
   if(old){old.g=g;old.f=g+heuristic(next);old.parent=node;}
   else{const n={...next,g,f:g+heuristic(next),parent:node};nodes.set(k,n);open.push(n);}
  }
 }
 // Only the checked prefix is needed to anticipate the next step. Do not keep
 // an obsolete direction just because the far destination is still streaming.
 return !full&&closest.parent?unwind(closest):[];
}

/** Local presentation follows adjacent tile centers; authority stays native. */
export function createTilePrediction(canStep,{lead=2,timeout=2500}={}){
 let position=null,authority=null,goal=null,segment=null,route=[],active=false,recovering=false,heading=90,intentStart=null;
 let lastTime=0,lastAck=0,lastIntent=0,lastMovingAck=0,nextSearch=0,rejected=null,pendingResponse=null,debt=0,lastWasIdle=false,resumeGrace=0,hasMovingAck=false,turnSlack=0;
 const stats={intents:0,searches:0,corrections:0,timeouts:0,teleports:0,responses:[],turns:[]};
 function reset(point,time,direction=heading){
  position={...point};authority=tile(point);goal=null;segment=null;route=[];active=false;recovering=false;heading=direction;
  lastTime=lastAck=lastIntent=lastMovingAck=time;nextSearch=0;rejected=null;pendingResponse=null;debt=0;lastWasIdle=false;resumeGrace=0;hasMovingAck=false;turnSlack=0;
 }
 function finishNativeSegment(native,step){
  if(!step||same(step.from,step.to)||distance(step.from,step.to)>1)return null;
  const dx=step.to.x-step.from.x,dy=step.to.y-step.from.y,progress=dx?(native.x-step.from.x)/dx:(native.y-step.from.y)/dy;
  if(progress<0||progress>=1||Math.abs(native.x-step.from.x-progress*dx)>1e-5||Math.abs(native.y-step.from.y-progress*dy)>1e-5)return null;
  return {from:{...step.from},to:{...step.to},progress};
 }
 function search(from,to,time){stats.searches++;nextSearch=time+200;return predictedTilePath(from,to,canStep);}
 function offer(target,time,native,step){
  if(!position)reset(native,time);
  const next=tile(target);if(rejected===key(next)&&time-lastIntent<1000)return false;
  if(active&&goal&&same(goal,next))return true;
  if(!active&&same(native,next)&&(!step||same(step.from,step.to)))return false;
  const current=active?segment:finishNativeSegment(native,step),start=current?.to||(active?tile(position):tile(native));
  // Never acquire a fractional native pose unless its original segment is known.
  if(!current&&!active&&!same(native,start))return false;
  const destinationReady=canStep(start,next,true);
  if(!destinationReady&&canStep.failure?.reason!=='loading')return false;
  const path=search(start,next,time);
  if(!path.length&&!same(start,next)&&!(active&&!destinationReady))return false;
  if(!active){
   position={...native};segment=current;lastTime=time;lastAck=time;authority=tile(step?.to||native);debt=0;
   turnSlack=0;hasMovingAck=!!current;lastWasIdle=false;lastMovingAck=time;
   if(current)heading=(Math.round((Math.atan2(current.to.y-current.from.y,current.to.x-current.from.x)*180/Math.PI+90)/45)*45+360)%360;
  }
  goal=next;route=path;intentStart={...start};active=true;recovering=false;rejected=null;lastIntent=time;stats.intents++;
  pendingResponse={at:time,heading,responded:false};return true;
 }
 function confirm(origin,target,time,direction){
  const next=target||origin;if(!next)return;
  if(!position){reset(next,time,direction);return;}
  if(distance(authority,next)>6||Math.abs((position.z??0)-(next.z??0))>.5){reset(next,time,direction);stats.teleports++;return;}
  authority=tile(next);lastAck=time;lastWasIdle=!!origin&&same(origin,next);
  if(origin&&!same(origin,next)){
   lastMovingAck=time;rejected=null;hasMovingAck=true;
   // A redirect can cross an already committed server step in the opposite
   // direction. Reserve one adjacent step until the two paths converge.
   // This shares the same total cap as delayed packets; it cannot grow.
   if(active&&goal&&(next.x-origin.x)*(goal.x-next.x)+(next.y-origin.y)*(goal.y-next.y)<0)turnSlack=1;
   else if(distance(position,next)<=Math.max(0,lead-1))turnSlack=0;
  }
  if(!active)heading=direction??heading;
 }
 function handBack(native,time){position={...native};active=false;recovering=false;goal=null;segment=null;route=[];lastTime=time;}
 function beginRecovery(){
  if(recovering)return;recovering=true;route=[];nextSearch=0;rejected=goal&&key(goal);stats.corrections++;
 }
 function sample(time,native,stepMs=500){
  if(!position)reset(native,time);
  const dt=Math.max(0,time-lastTime),base=Math.min(40,dt);lastTime=time;
  // Let queued native callbacks run after a main-thread stall before declaring
  // a network timeout. The spatial bound still applies throughout this grace.
  if(dt>100)resumeGrace=time+250;
  debt+=dt-base;const catchup=Math.min(debt,dt*.15,40-base);debt-=catchup;
  let remaining=(base+catchup)/stepMs;
  if(!active){position={...native};debt=0;return {position:{...position},owned:false,moving:false,heading,segment:null};}
  if(time>=resumeGrace&&time-lastAck>timeout&&!recovering){stats.timeouts++;beginRecovery();}
  // A refused/blocked destination is reconciled only after the in-flight step.
  if(time>=resumeGrace&&lastWasIdle&&time-lastIntent>1000&&time-lastMovingAck>1000&&lastAck>lastIntent&&goal&&!same(goal,authority))beginRecovery();
  let moving=false,waiting=null;
  for(let count=0;remaining>1e-8&&count<3;count++){
   if(!segment){
    const destination=recovering?authority:goal;
    if(!destination||same(position,destination))break;
    if(route.partial&&time>=nextSearch&&canStep(tile(position),destination,true))route=search(tile(position),destination,time);
    if(!route.length&&time>=nextSearch)route=search(tile(position),destination,time);
    const next=route[0];if(!next){waiting='path';break;}
    if(!canStep(tile(position),next)){waiting=canStep.failure?.reason||'collision';route=[];nextSearch=0;break;}
    // Approve a whole step at a center. A bound never freezes a half-step.
    // The initial two-step allowance covers the first native 500 ms cycle.
    // Confirmed walking can arrive in a delayed batch while a terrain window
    // is prepared. Cover at most two missing native cycles on known terrain;
    // an unacknowledged first click or an explicit server stop gets no credit.
    const missing=hasMovingAck&&!lastWasIdle?Math.max(0,Math.min(2,Math.floor((time-lastAck)/stepMs))):0;
    const fresh=time-lastIntent<650,bound=Math.min(lead+2,lead+missing+turnSlack);
    // A redirect can reach us while one old server step is already in flight.
    // Allow its first adjacent step, without a growing speculative route.
    const freshTurn=fresh&&intentStart&&distance(next,intentStart)<=1&&distance(next,authority)<=lead+1.5;
    if(!recovering&&!freshTurn&&distance(next,authority)>bound){
     // Streaming or moving occupants can invalidate an old detour. Replace
     // its remaining waypoints at this center rather than waiting on it.
     if(time>=nextSearch){route=search(tile(position),destination,time);continue;}
     waiting='authority';break;
    }
    segment={from:tile(position),to:{...next},progress:0};route.shift();
    heading=(Math.round((Math.atan2(next.y-position.y,next.x-position.x)*180/Math.PI+90)/45)*45+360)%360;
    if(pendingResponse&&heading!==pendingResponse.heading){
     if(!pendingResponse.responded){stats.responses.push(time-pendingResponse.at);if(stats.responses.length>32)stats.responses.shift();}
     stats.turns.push(time-pendingResponse.at);if(stats.turns.length>32)stats.turns.shift();pendingResponse=null;
    }
   }
   const amount=Math.min(remaining,1-segment.progress);segment.progress+=amount;remaining-=amount;
   const {from,to,progress}=segment;
   position={x:from.x+(to.x-from.x)*progress,y:from.y+(to.y-from.y)*progress,z:(from.z??0)+((to.z??from.z??0)-(from.z??0))*progress};moving ||= amount>0;
   if(segment.progress>=1-1e-8){position={...to};segment=null;}
  }
  if(moving&&pendingResponse&&!pendingResponse.responded){stats.responses.push(time-pendingResponse.at);if(stats.responses.length>32)stats.responses.shift();pendingResponse.responded=true;}
  if(!segment&&distance(position,native)<.001&&(recovering||goal&&same(position,goal)))handBack(native,time);
  return {position:{...position},owned:active,moving,heading,waiting,segment:segment&&{from:{...segment.from},to:{...segment.to},progress:segment.progress}};
 }
 return {offer,confirm,sample,reset,stats,get active(){return active;}};
}
