export function stepLidoDive(d,at,held){
 if(d.phase==='lift'){if(at-d.phaseAt>=1.5){d.phase='run';d.phaseAt=at;}return d;}
 if(d.phase==='run'){
  const running=held===undefined?at<=(d.runUntil||0):held;
  d.speed=running?Math.min(3.2,d.speed+.5):Math.max(0,d.speed-.5);
  d.x-=2*d.speed;d.y+=d.speed;d.action=d.speed>.01?'run':'std';
  if(d.x<=396){d.phase='air';d.velocity=1;d.phaseAt=at;d.action='jmp';}
  if(at-d.phaseAt>15){d.phase='air';d.x=393;d.y=175;d.velocity=1;d.action='jmp';}
 }else if(d.phase==='air'){
  d.x-=2*d.speed;d.y+=d.speed-d.velocity;d.velocity=Math.max(-12,d.velocity-1.5);d.speed=Math.max(0,d.speed-.08);
  if(d.view==='tower'&&d.x>393&&d.y>=99+(545-d.x)/2){d.y=99+(545-d.x)/2;d.phase='run';d.action='std';d.velocity=0;}
  if(d.view==='tower'&&d.y>511){d.view='diving';d.y=-20;}
  if(d.view==='diving'&&d.y>=310+(429-d.x)/2){d.y=310+(429-d.x)/2;d.phase='splash';d.phaseAt=at;}
 }
 return d;
}
export function projectLidoDive(model,stamp,now,held){
 const d={...model},elapsed=Math.max(0,Math.min(1.25,now-stamp)),steps=Math.floor(elapsed/.1+1e-5);
 for(let i=1;i<=steps;i++)stepLidoDive(d,stamp+i*.1,held);
 const next=stepLidoDive({...d},stamp+(steps+1)*.1,held),fraction=(elapsed-steps*.1)/.1;
 if(next.phase===d.phase&&next.view===d.view){d.x+=(next.x-d.x)*fraction;d.y+=(next.y-d.y)*fraction;}
 return d;
}
export class LidoDiveMotion{
 constructor(){this.model=null;this.held=false;this.own=false;this.at=0;this.jumpAt=0;this.pose=null;this.correction=null;}
 receive(d,stamp,now,own){
  if(!d){this.model=null;this.jumpAt=0;this.pose=null;this.correction=null;return;}
  if(this.model?.id!==d.id){this.model={...d};this.at=stamp;this.own=own;this.jumpAt=0;this.pose=null;this.correction=null;return;}
  if(own&&this.jumpAt&&d.phase==='run'&&now-this.jumpAt<.8)return;
  const previous=this.sample(now),target=projectLidoDive(d,stamp,now,own?this.held:undefined);
  if(own&&previous?.view===target.view&&['run','air'].includes(previous.phase)&&previous.phase===target.phase){
   target.x=Math.min(previous.x,target.x);
   if(target.phase==='run'){target.y=99+(545-target.x)/2;if(this.held)target.speed=Math.max(previous.speed,target.speed);}
  }
  if(this.pose&&(d.action===this.pose.action||now-this.pose.at>.8))this.pose=null;
  if(this.pose&&target.phase==='air'){target.action=this.pose.action;target.up=this.pose.up;target.poseAt=this.pose.at;}
  this.model=target;this.at=now;this.own=own;this.jumpAt=0;
  this.correction=previous&&previous.view===target.view&&previous.phase!=='splash'&&target.phase!=='splash'?{x:previous.x-target.x,y:previous.y-target.y,at:now}:null;
 }
 input(key,pressed,now){
  const d=this.model&&this.own?this.sample(now):null;
  if(key==='run')this.held=pressed;
  if(!d)return;this.model={...d};this.at=now;this.correction=null;
  if(key==='space'&&d.phase==='run'){
   Object.assign(this.model,{phase:'air',velocity:5+Math.max(0,(523-d.x)/22)*d.speed,action:'jmp',phaseAt:now});this.jumpAt=now;
  }else if(['w','e','a','s','d','z','x'].includes(key)&&d.phase==='air'){
   const up=key==='s'?!d.up:d.up,action='j'+(up?'u':'d')+key;
   Object.assign(this.model,{action,up,poseAt:now});this.pose={action,up,at:now};
  }
 }
 sample(now){
  if(!this.model)return null;
  const d=projectLidoDive(this.model,this.at,now,this.own?this.held:undefined);
  if(this.correction){const weight=Math.max(0,1-(now-this.correction.at)/.16);d.x+=this.correction.x*weight;d.y+=this.correction.y*weight;}
  // The authoritative snapshot supplies the actual swimmer tile at splash time.
  if(d.phase==='splash'&&this.model.phase!=='splash')d.phase='air';
  return d;
 }
}
