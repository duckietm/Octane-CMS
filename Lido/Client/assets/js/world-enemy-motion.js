/** Visual movement only; damage, aggro and destinations stay authoritative. */
export function createEnemyMotion(){
 let position=null,start=null,goal=null,elapsed=0,duration=0,lastTime=null,signature=null,walkTime=0;
 function sample(time){
  if(!position)return null;
  const dt=Math.max(0,time-(lastTime??time));lastTime=Math.max(lastTime??time,time);
  // A delayed main thread frame must not turn into a full tile jump.
  const step=Math.min(dt,50);if(elapsed<duration)walkTime+=step;
  elapsed+=step;
  const t=duration>0?Math.min(1,elapsed/duration):1;
  position={x:start.x+(goal.x-start.x)*t,y:start.y+(goal.y-start.y)*t};
  return {...position,moving:t<1,walkTime};
 }
 function ingest(enemy,serverTime,time){
  const next=[enemy.moveStarted,enemy.x,enemy.y,enemy.health>0].join(':');
  if(next===signature)return;
  const seconds=enemy.moveDuration||.65,t=Math.max(0,Math.min(1,(serverTime-(enemy.moveStarted||0))/seconds));
  if(!position){position={x:(enemy.fromX??enemy.x)+(enemy.x-(enemy.fromX??enemy.x))*t,y:(enemy.fromY??enemy.y)+(enemy.y-(enemy.fromY??enemy.y))*t};lastTime=time;}
  else sample(time);
  start={...position};goal={x:enemy.x,y:enemy.y};elapsed=0;
  const distance=Math.max(Math.abs(goal.x-start.x),Math.abs(goal.y-start.y));
  // Continue from the drawn position when a packet arrives late or skips a step.
  // Eight-direction native steps have the same duration. Reserve one combat
  // poll of interpolation while chasing so cardinal steps do not finish and
  // stand idle awaiting the next destination. Never extrapolate through walls.
  const chasing=enemy.health>0&&enemy.targetUserId!=null;
  duration=distance>0?Math.max(120,(enemy.moveStarted+seconds-serverTime)*1000+(chasing?250:0),distance*seconds*(chasing?1000:700)):0;
  signature=next;
 }
 return {ingest,sample};
}
