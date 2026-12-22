// Match WorldDungeon::FAN_ANGLE: a locked 120 degree sector in room coordinates.
export function fanPoints(c,steps=24){
 const angle=Math.atan2(c.y-c.fromY,c.x-c.fromX),points=[[c.fromX,c.fromY]];
 for(let i=0;i<=steps;i++){const a=angle-Math.PI/3+2*Math.PI/3*i/steps;points.push([c.fromX+Math.cos(a)*c.radius,c.fromY+Math.sin(a)*c.radius]);}
 return points;
}
export function fanContains(c,x,y){
 const dx=x-c.fromX,dy=y-c.fromY,length=Math.hypot(dx,dy),ax=c.x-c.fromX,ay=c.y-c.fromY;
 return length<=c.radius&&(length<.001||(dx*ax+dy*ay)/(length*Math.max(.001,Math.hypot(ax,ay)))>=.5-1e-9);
}
