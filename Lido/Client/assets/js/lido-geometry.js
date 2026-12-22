export function lidoHeight(room,x,y){const c=room.heights[Math.round(y)]?.[Math.round(x)];return /\d/.test(c||'')?Number(c):null;}
export function lidoPoint(room,x,y,z=lidoHeight(room,x,y)||0){const g=room.geometry;return [g.offsetx+16+(x-y)*g.factorx/2,g.offsety-2+(x+y)*g.factory/2-z*g.factorh];}
export function lidoTile(room,sx,sy){
 let best=null,distance=1.25;
 for(let y=0;y<room.heights.length;y++)for(let x=0;x<room.heights[y].length;x++){
  const z=lidoHeight(room,x,y);if(z===null)continue;
  const [px,py]=lidoPoint(room,x,y,z),d=Math.abs((sx-px)/16)+Math.abs((sy-py)/8);
  if(d<distance){distance=d;best={x,y,z};}
 }
 return best;
}
export function lidoViewport(width,height,sceneHeight=493){const scale=Math.max(.25,Math.min(width/722,height/sceneHeight,2.5));return {scale,x:(width-722*scale)/2,y:(height-sceneHeight*scale)/2};}
export function lidoWalkable(room,x,y){
 if(x<0||y<0||lidoHeight(room,x,y)===null)return false;
 return !room.furniture.some(i=>i.x===x&&i.y===y&&!['poolEnter','poolExit','poolBooth','poolLift','queue_tile2'].includes(i.sprite));
}
export function lidoPath(room,x,y,tx,ty,swimsuit){
 if(!lidoWalkable(room,tx,ty)||!swimsuit&&lidoHeight(room,tx,ty)<7)return [];
 const queue=[[x,y]],came=new Map([[`${x},${y}`,null]]),end=`${tx},${ty}`;
 for(let i=0;i<queue.length&&i<2400;i++){
  const [ax,ay]=queue[i];if(`${ax},${ay}`===end)break;
  for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0],[1,-1],[1,1],[-1,1],[-1,-1]]){
   const nx=ax+dx,ny=ay+dy,key=`${nx},${ny}`;if(came.has(key)||!lidoWalkable(room,nx,ny))continue;
   const a=lidoHeight(room,ax,ay),b=lidoHeight(room,nx,ny);if(!swimsuit&&b<7)continue;
   if(Math.abs(a-b)>1&&!room.furniture.some(i=>['poolEnter','poolExit'].includes(i.sprite)&&(i.x===ax&&i.y===ay||i.x===nx&&i.y===ny)))continue;
   if(dx&&dy&&(!lidoWalkable(room,ax+dx,ay)||!lidoWalkable(room,ax,ay+dy)))continue;
   came.set(key,`${ax},${ay}`);queue.push([nx,ny]);
  }
 }
 if(!came.has(end))return [];const path=[];for(let k=end;k!==`${x},${y}`;k=came.get(k))path.push(k.split(',').map(Number));return path.reverse();
}
export function lidoPosition(player,now){
 let x=player.x,y=player.y,path=player.path||[],elapsed=Math.max(0,now-player.stepAt),steps=Math.min(path.length,Math.floor(elapsed/.3));
 if(steps)[x,y]=path[steps-1];const next=path[steps],t=next?Math.min(1,(elapsed-steps*.3)/.3):0;
 return {x:x+(next?next[0]-x:0)*t,y:y+(next?next[1]-y:0)*t,moving:!!next};
}
