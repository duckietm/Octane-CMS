export const BATTLE_WIDTH=760,BATTLE_HEIGHT=520;
export function battleViewport(width,height,artWidth=BATTLE_WIDTH,artHeight=BATTLE_HEIGHT){
 const scale=Math.min(width/artWidth,height/artHeight);
 return {scale,x:(width-artWidth*scale)/2-(BATTLE_WIDTH-artWidth)/2*scale,y:(height-artHeight*scale)/2-(BATTLE_HEIGHT-artHeight)/2*scale};
}
// Sample one shared server clock, rather than accumulating a separate walking
// queue for every avatar. Discrete changes happen exactly at the landing frame.
export const BATTLE_BUFFER=.2;
export class BattleClock {
 accept(server,received,rtt=0){
  const sample=server+rtt/2-received/1000;
  if(this.offset===undefined){this.offset=sample;this.target=sample;this.last=received;this.best=rtt;}
  else if(rtt<=this.best+.025){this.best=Math.min(this.best,rtt);this.target=sample;}
 }
 read(local){
  const dt=Math.max(0,(local-this.last)/1000);this.last=local;
  this.offset+=Math.max(-dt*.02,Math.min(dt*.02,this.target-this.offset));
  return local/1000+this.offset;
 }
}
export function battleScene(room,now,delay=BATTLE_BUFFER){
 const frames=room.frames;if(!frames?.length)return room;
 const at=now-delay;let a=frames[0],b=a;
 for(const frame of frames){if(frame.at<=at)a=frame;else{b=frame;break;}b=a;}
 const t=b.at>a.at?Math.max(0,Math.min(1,(at-a.at)/(b.at-a.at))):0;
 const next=new Map(b.players.map(p=>[String(p.id),p]));
 const players=a.players.map(p=>{
  const q=next.get(String(p.id))||p,upcomingFlight=q.flight&&q.flight.started>a.at&&q.flight.started===b.at;
  const dx=upcomingFlight?0:q.x-p.x,dy=upcomingFlight?0:q.y-p.y,moving=!!(dx||dy);
  const height=(x,y)=>Number(room.map?.heightmap?.[y]?.[x])||0;
  if(p.flight&&at>=p.flight.started&&at<p.flight.ends){
   const f=p.flight,u=(at-f.started)/(f.ends-f.started),[x,y]=f.from,[tx,ty]=f.to;
   return {...p,renderX:x+(tx-x)*u,renderY:y+(ty-y)*u,renderZ:height(x,y)+(height(tx,ty)-height(x,y))*u,walking:false,lift:40*Math.sin(Math.PI*u)};
  }
  // The server announces the committed leg before landing. This provides
  // continuous motion without waiting 700 ms or guessing the next direction.
  if(p.motion&&at>=p.motion.started&&!['stun','broken','flying'].includes(p.effect)){
   const m=p.motion,u=Math.max(0,Math.min(1,(at-m.started)/(m.ends-m.started))),[x,y]=m.from,[tx,ty]=m.to;
   return {...p,renderX:x+(tx-x)*u,renderY:y+(ty-y)*u,renderZ:height(x,y)+(height(tx,ty)-height(x,y))*u,walking:u>0&&u<1,lift:0,
    direction:(Math.round(Math.atan2(ty-y,tx-x)/(Math.PI/4))+10)%8};
  }
  return {...p,renderX:p.x+dx*t,renderY:p.y+dy*t,renderZ:height(p.x,p.y)+(upcomingFlight?0:height(q.x,q.y)-height(p.x,p.y))*t,walking:moving&&t>0&&t<1,lift:0,
   direction:moving?(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+10)%8:p.direction};
 });
 return {...room,...a,players,presentedAt:Math.max(a.at,at)};
}
export function battleRoulette(roulette,now){
 const target=(roulette?.turns||4)*5+(roulette?.winner||1)-1;
 const start=roulette?.started||now,end=roulette?.stops||start;
 const progress=end>start?Math.max(0,Math.min(1,(now-start)/(end-start))):1;
 return {position:target*(1-Math.pow(1-progress,3)),done:progress===1,target};
}
export function battlePlaces(players){
 let lastScore=null,place=0;
 return players.slice().sort((a,b)=>b.score-a.score||String(a.id).localeCompare(String(b.id))).map((p,i)=>{
  if(p.score!==lastScore)place=i+1;lastScore=p.score;return {...p,place};
 });
}
