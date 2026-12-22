const key=(x,y)=>`${x},${y}`;
export function snowTerrainTopology(map){
 const outside=new Set(),queue=[];
 for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++)if((x===0||y===0||x===map.width-1||y===map.height-1)&&map.tiles[y][x]==='x'){outside.add(key(x,y));queue.push([x,y]);}
 for(let i=0;i<queue.length;i++){const [x,y]=queue[i];for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,k=key(nx,ny);if(map.tiles[ny]?.[nx]==='x'&&!outside.has(k)){outside.add(k);queue.push([nx,ny]);}}}
 const water=new Set();for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++)if(map.tiles[y][x]==='x'&&!outside.has(key(x,y)))water.add(key(x,y));
 const isWater=(x,y)=>water.has(key(x,y)),strips=new Map(),bridgeCells=new Set();
 for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++){
  if(map.tiles[y][x]==='x')continue;
  const axis=isWater(x,y-1)&&isWater(x,y+1)?'x':isWater(x-1,y)&&isWater(x+1,y)?'y':null;if(!axis)continue;
  const group=axis+':'+(axis==='x'?y:x);if(!strips.has(group))strips.set(group,[]);strips.get(group).push(axis==='x'?x:y);bridgeCells.add(key(x,y));
 }
 const bridges=[];
 for(const [group,values] of strips){const [axis,line]=group.split(':');values.sort((a,b)=>a-b);let first=values[0],last=first;const finish=()=>bridges.push({axis,line:Number(line),first,last});for(const n of values.slice(1)){if(n!==last+1){finish();first=n;}last=n;}finish();}
 // The channel continues below the traversable wooden spans.
 const channel=new Set([...water,...bridgeCells]),edges=[];
 for(const k of channel){const [x,y]=k.split(',').map(Number);for(const [dx,dy,a,b] of [[0,-1,[x-.5,y-.5],[x+.5,y-.5]],[1,0,[x+.5,y-.5],[x+.5,y+.5]],[0,1,[x+.5,y+.5],[x-.5,y+.5]],[-1,0,[x-.5,y+.5],[x-.5,y-.5]]])if(!channel.has(key(x+dx,y+dy)))edges.push([a,b]);}
 const starts=new Map();edges.forEach(([a],i)=>starts.set(key(...a),i));const used=new Set(),contours=[];
 for(let i=0;i<edges.length;i++){
  if(used.has(i))continue;const points=[];let n=i;
  while(!used.has(n)){used.add(n);const [a,b]=edges[n];points.push(a);n=starts.get(key(...b));if(n===undefined)break;}
  let simple=points.filter((p,j)=>{const a=points[(j+points.length-1)%points.length],b=points[(j+1)%points.length];return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0]);});
  if(simple.length>=3){
   const xs=simple.map(p=>p[0]),ys=simple.map(p=>p[1]),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
   const area=simple.reduce((sum,p,j)=>{const q=simple[(j+1)%simple.length];return sum+p[0]*q[1]-p[1]*q[0];},0)/2;
   // Smooth the one-cell staircase at almost-rectangular pool corners. This
   // affects only the snow/ice silhouette, never the authoritative floor map.
   if(simple.length>4&&Math.abs(area)/((right-left)*(bottom-top))>.95){simple=[[left,top],[right,top],[right,bottom],[left,bottom]];if(area<0)simple.reverse();}
   contours.push(simple);
  }
 }
 const cliffs=[];
 for(const contour of contours)for(let i=0;i<contour.length;i++){const a=contour[i],b=contour[(i+1)%contour.length];if(b[0]>a[0]||b[1]<a[1])cliffs.push([a,b]);}
 return {water,channel,bridges,contours,cliffs};
}
function roundedContours(ctx,contours,project){
 ctx.beginPath();for(const contour of contours){const p=contour.map(v=>project(...v)),corners=p.map((v,i)=>{const a=p[(i+p.length-1)%p.length],b=p[(i+1)%p.length],da=Math.hypot(a.x-v.x,a.y-v.y),db=Math.hypot(b.x-v.x,b.y-v.y),r=Math.min(12,da*.4,db*.4);return {v,a:{x:v.x+(a.x-v.x)*r/da,y:v.y+(a.y-v.y)*r/da},b:{x:v.x+(b.x-v.x)*r/db,y:v.y+(b.y-v.y)*r/db}};});ctx.moveTo(corners[0].a.x,corners[0].a.y);for(const {v,a,b} of corners){ctx.lineTo(a.x,a.y);ctx.quadraticCurveTo(v.x,v.y,b.x,b.y);}ctx.closePath();}
}
export function drawSnowChannels(ctx,topology,project,polygon){
 if(!topology.channel.size)return;
 ctx.save();roundedContours(ctx,topology.contours,project);ctx.fillStyle='#d4eff4';ctx.fill('evenodd');ctx.clip('evenodd');
 for(const [a,b] of topology.cliffs){const p=project(...a),q=project(...b),depth=15;
  ctx.save();polygon(ctx,[[p.x,p.y],[q.x,q.y],[q.x,q.y+depth],[p.x,p.y+depth]],'#a6cbd3');ctx.clip();
  const left=Math.floor(Math.min(p.x,q.x)),right=Math.ceil(Math.max(p.x,q.x)),top=Math.min(p.y,q.y),bottom=Math.max(p.y,q.y)+depth;
  for(let x=left;x<=right;x++){ctx.fillStyle=['#8eb9c4','#b5d8df','#c9e4e8','#9cc4ce'][((x%4)+4)%4];ctx.fillRect(x,top,1,bottom-top);}
  ctx.restore();ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.lineWidth=1;ctx.strokeStyle='#f5fdff';ctx.stroke();
 }
 ctx.restore();
 // One continuous raised span, rather than a separate diamond per floor tile.
 for(const bridge of topology.bridges){
  const start=bridge.first-.85,end=bridge.last+.85,width=.62,line=bridge.line;
  const point=(along,across)=>bridge.axis==='x'?project(along,line+across):project(line+across,along);
  const a=point(start,-width),b=point(end,-width),c=point(end,width),d=point(start,width);
  polygon(ctx,[[d.x,d.y],[c.x,c.y],[c.x,c.y+2],[d.x,d.y+2]],'#a4843e');
  polygon(ctx,[[a.x,a.y],[b.x,b.y],[c.x,c.y],[d.x,d.y]],'#d9b55c','#8f824d');
  ctx.save();ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath();ctx.clip();
  for(let plank=0;plank<6;plank++){
   const lo=-width+plank*width/3,hi=lo+width/3,p=point(start,lo),q=point(end,lo),r=point(end,hi),s=point(start,hi);
   polygon(ctx,[[p.x,p.y],[q.x,q.y],[r.x,r.y],[s.x,s.y]],plank%2?'#e3c36e':'#dabb64');
   ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle='#b09247';ctx.lineWidth=.6;ctx.stroke();
   const grainA=point(start+.3,lo+.08),grainB=point(end-.25,lo+.08);ctx.beginPath();ctx.moveTo(grainA.x,grainA.y);ctx.lineTo(grainB.x,grainB.y);ctx.strokeStyle='#f0d287';ctx.lineWidth=.5;ctx.stroke();
  }
  ctx.restore();
  for(const endAt of [start+.12,end-.12])for(const across of [-.43,.43]){const p=point(endAt,across);ctx.fillStyle='#fafdf0';ctx.fillRect(p.x-2,p.y-1,4,2);ctx.fillStyle='#8c8b70';ctx.fillRect(p.x,p.y-1,1,1);}
  for(const endAt of [start,end])for(const across of [-.55,0,.5]){const p=point(endAt,across);polygon(ctx,[[p.x-2,p.y],[p.x+2,p.y-1],[p.x+3,p.y+1],[p.x,p.y+2]],'#f5fdff');}
 }
}
