import {lidoPath} from './lido-geometry.js?v=1';
export function lidoDirection(dx,dy,fallback=2){
 dx=Math.sign(dx);dy=Math.sign(dy);if(!dx&&!dy)return fallback;
 return dx>0?(dy<0?1:dy>0?3:2):dx<0?(dy<0?7:dy>0?5:6):dy>0?4:0;
}
export function lidoSample(player,now){
 const path=player.path||[],steps=Math.min(path.length,Math.floor(Math.max(0,now-player.stepAt)/.3));
 const [x,y]=steps?path[steps-1]:[player.x,player.y];
 const from=steps>1?path[steps-2]:[player.x,player.y];
 return {...player,x,y,direction:steps?lidoDirection(x-from[0],y-from[1],player.direction):player.direction,path:path.slice(steps),stepAt:player.stepAt+steps*.3};
}
// A new destination preserves the current step, including its elapsed fraction.
export function lidoRetarget(room,player,now,tx,ty){
 const p=lidoSample(player,now),next=p.path[0],start=next||[p.x,p.y];
 const rest=lidoPath(room,...start,tx,ty,p.swimsuit);
 if(!rest.length&&(start[0]!==tx||start[1]!==ty))return null;
 const path=next?[next,...rest]:rest;
 return {...p,path,stepAt:next?p.stepAt:now,predicted:true};
}
// Acknowledging the same route must not restart its animation at receipt time.
export function lidoReconcile(previous,incoming,now){
 if(!previous?.predicted||previous.area!==incoming.area||incoming.seq>previous.seq)return incoming;
 const target=(previous.path||[]).at(-1)||[previous.x,previous.y];
 const confirmed=(incoming.path||[]).at(-1)||[incoming.x,incoming.y];
 if(incoming.seq===previous.seq&&(target[0]!==confirmed[0]||target[1]!==confirmed[1]))return incoming;
 const motion=lidoSample(previous,now);
 return {...incoming,x:motion.x,y:motion.y,path:motion.path,stepAt:motion.stepAt,direction:motion.direction,seq:previous.seq,
  predicted:incoming.seq<previous.seq||!!motion.path.length||!!incoming.path?.length};
}
export function lidoCastDirection(direction){
 direction=((direction%8)+8)%8;
 return {direction,cast:[0,1,2,3,2,1,0,7][direction],flip:direction>=4&&direction<=6};
}
export function lidoDepth(x,y){return (x+y)*1000+500;}
