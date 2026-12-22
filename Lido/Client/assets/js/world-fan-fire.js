import {fanPoints} from './world-dungeon-shapes.js?v=1';

// Match WorldDungeon::FAN_BANDS / FAN_STEP. Four radial bands, near to far.
export const FAN_BANDS=4,FAN_STEP=.22;
export function activeFanBands(elapsed){return elapsed<0?0:Math.min(FAN_BANDS,1+Math.floor((elapsed+1e-9)/FAN_STEP));}
export function fanBand(c,x,y){return Math.min(FAN_BANDS-1,Math.floor(Math.hypot(x-c.fromX,y-c.fromY)/c.radius*FAN_BANDS));}
export function fanBandPoints(c,band,steps=24){
 const outer=fanPoints({...c,radius:c.radius*(band+1)/FAN_BANDS},steps).slice(1);
 const inner=band?fanPoints({...c,radius:c.radius*band/FAN_BANDS},steps).slice(1).reverse():[[c.fromX,c.fromY]];
 return [...outer,...inner];
}
export function fanFireBases(c,band){
 const angle=Math.atan2(c.y-c.fromY,c.x-c.fromX),radius=c.radius*(band+.5)/FAN_BANDS,count=4+band*3;
 return Array.from({length:count},(_,i)=>{const a=angle-Math.PI/3+2*Math.PI/3*(i+.5)/count;return [c.fromX+Math.cos(a)*radius,c.fromY+Math.sin(a)*radius];});
}
/** The same animated atlas as the boss's spit, clipped to four expanding bands.
 * One reused canvas/texture avoids a separate display sprite for each fire patch. */
export function drawFanFire(ctx,c,elapsed,project,geometryScale,player){
 const active=activeFanBands(elapsed);if(!active||!player)return null;
 const outline=fanPoints(c).map(([x,y])=>project(x,y));if(outline.some(p=>!p))return null;
 const left=Math.min(...outline.map(p=>p.x)),top=Math.min(...outline.map(p=>p.y));
 const width=Math.max(1,Math.max(...outline.map(p=>p.x))-left),height=Math.max(1,Math.max(...outline.map(p=>p.y))-top);
 const fade=Math.max(0,Math.min(1,((c.ends-c.hits)-elapsed)/.28)),origin=project(c.fromX,c.fromY);
 ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.save();ctx.scale(ctx.canvas.width/width,ctx.canvas.height/height);ctx.translate(-left,-top);
 for(let band=0;band<active;band++){
  const boundary=fanBandPoints(c,band).map(([x,y])=>project(x,y));if(boundary.some(p=>!p))continue;
  ctx.save();ctx.beginPath();boundary.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](p.x,p.y));ctx.closePath();ctx.clip();
  const age=elapsed-band*FAN_STEP;ctx.globalAlpha=fade*Math.min(1,.35+age*8);
  for(const [x,y] of fanFireBases(c,band)){
   const point=project(x,y);if(!point)continue;
   const direction=((Math.round(Math.atan2(point.y-origin.y,point.x-origin.x)/(Math.PI/2))+4)%4);
   const scale=player.directions[direction].model_units_per_pixel*geometryScale*.5;
   player.draw(ctx,age*1000,{direction,x:point.x,y:point.y,scale,repeat:true});
  }
  ctx.restore();
 }
 ctx.restore();return {left,top,width,height,active};
}
