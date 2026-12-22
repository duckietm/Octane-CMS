// Local presentation of server-owned movement. No scoring or damage is predicted.
export const RUN_SPEED=3.34;
// Follow the actual travelled trail at a bounded speed. New packets extend the
// trail; they never restart a lerp from the preceding network snapshot.
export class SnowTrack {
 constructor(player){this.x=player.x;this.y=player.y;this.direction=player.direction;this.route=[];this.walking=false;this.lastTime=player.trail?.at(-1)?.[0]??0;}
 accept(player){const samples=(player.trail||[]).filter(s=>s[0]>this.lastTime);for(const [t,x,y] of samples){this.append(x,y);this.lastTime=t;}this.append(player.x,player.y);this.targetDirection=player.direction;}
 append(x,y){const last=this.route.at(-1)||[this.x,this.y];if(Math.hypot(last[0]-x,last[1]-y)>.0001)this.route.push([x,y]);}
 advance(seconds){advanceSnowMotion(this,seconds);if(!this.walking)this.direction=this.targetDirection??this.direction;return this;}
 stop(){this.route=[];this.walking=false;return {x:this.x,y:this.y};}
}
const obstacles=new WeakMap();
function blocked(map){if(!obstacles.has(map))obstacles.set(map,new Set(map.objects.filter(o=>o.height>0).map(o=>`${o.x},${o.y}`)));return obstacles.get(map);}
export function snowWalkable(map,x,y){return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<map.width&&y<map.height&&!['x','w'].includes(map.tiles[y][x])&&!blocked(map).has(`${x},${y}`);}
export function snowPath(map,sx,sy,tx,ty,players=[]){
 const occupied=new Set(players.filter(p=>p.hp>0).map(p=>`${Math.round(p.x)},${Math.round(p.y)}`));
 const free=(x,y)=>snowWalkable(map,x,y)&&!occupied.has(`${x},${y}`);
 if(!free(tx,ty))return [];
 const start=`${sx},${sy}`,target=`${tx},${ty}`,queue=[[sx,sy]],came=new Map([[start,null]]);
 for(let i=0;i<queue.length;i++){
  const [x,y]=queue[i];if(`${x},${y}`===target)break;
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){
   const nx=x+dx,ny=y+dy,key=`${nx},${ny}`;
   if(dx&&dy&&(!free(x+dx,y)||!free(x,y+dy)))continue;
   if(!came.has(key)&&free(nx,ny)){came.set(key,`${x},${y}`);queue.push([nx,ny]);}
  }
 }
 if(!came.has(target))return [];
 const path=[];for(let key=target;key!==start;key=came.get(key))path.push(key.split(',').map(Number));return path.reverse();
}
export function advanceSnowMotion(motion,seconds,players=[]){
 let remaining=RUN_SPEED*Math.max(0,Math.min(.15,seconds));motion.walking=false;
 while(remaining>0&&motion.route.length){
  const [x,y]=motion.route[0],dx=x-motion.x,dy=y-motion.y,d=Math.hypot(dx,dy),step=Math.min(d,remaining);
  if(d<.0001){motion.route.shift();continue;}
  const nx=motion.x+dx/d*step,ny=motion.y+dy/d*step;
  if(players.some(p=>String(p.id)!==String(motion.id)&&p.hp>0&&Math.hypot(nx-p.x,ny-p.y)<.62))break;
  motion.x=nx;motion.y=ny;motion.direction=(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+10)%8;motion.walking=true;remaining-=step;
  if(step===d)motion.route.shift();
 }
 return motion;
}
