import {battleViewport,battleScene,BattleClock} from './battleball-presentation.js?v=18';
import {gameCanvasBounds,gameCanvasPoint} from './mobile-game-presentation.js?v=1';
export const BB_COLORS=['#ea4841','#4ba6eb','#f1d548','#65b841'];
const ROOT='/assets/battleball/';
const POWER_NAMES=['','lghtbulb','spring','flashlght','cannon','pinbox','harlequin','bomb','drill','qstnmark'];
export async function loadBattleImage(url,label){
 for(let attempt=0;attempt<3;attempt++){
  const img=new Image();
  try{await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(label)),12000);img.onload=()=>{clearTimeout(timer);resolve();};img.onerror=()=>{clearTimeout(timer);reject(Error(label));};img.src=url+(attempt?(url.includes('?')?'&':'?')+'retry='+attempt:'');});return img;}
  catch(error){if(attempt===2)throw error;}
 }
}
export async function loadBattleAssets(){
 const response=await fetch(ROOT+'manifest.json?v=2');if(!response.ok)throw Error('No se pudieron cargar los gráficos de Battle Ball.');
 const assets=await response.json();assets.texture=await loadBattleImage(ROOT+assets.atlas+'?v=2','No se pudo cargar el escenario.');
 // Extract previews from the already decoded atlas. Serving static images
 // with no-store must not turn the roulette into dozens of fresh requests.
 assets.thumbnails={};
 for(let i=1;i<=5;i++){const a=assets.images[`bb2_lvlthumb_${i}`],c=document.createElement('canvas');c.width=a.width;c.height=a.height;c.getContext('2d').drawImage(assets.texture,...a.atlas,0,0,a.width,a.height);assets.thumbnails[i]=c.toDataURL();}
 await Promise.all([
  loadBattleImage(ROOT+'bb_lobby_logo.png?v=18','No se pudo cargar el logo.').then(img=>{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);assets.logoSrc=c.toDataURL();}),
  fetch(ROOT+'hud/icons.json?v=18').then(r=>{if(!r.ok)throw Error('No se pudieron cargar los controles.');return r.json();}).then(icons=>{assets.hudIcons=Object.fromEntries(Object.entries(icons).map(([name,svg])=>[name,'data:image/svg+xml,'+encodeURIComponent(svg)]));})
 ]);
 return assets;
}

export class BattleRenderer {
 constructor(canvas,assets,avatar){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.assets=assets;this.avatar=avatar;this.tints=new Map();this.hover=null;this.clock=new BattleClock();}
 accept(state){this.state=state;if(Number.isFinite(state.now))this.clock.accept(state.now,state.received??performance.now(),state.roundTrip||0);}
 scene(){return battleScene(this.state.room,this.clock.read(performance.now()));}
 viewport(width,height){const art=this.assets.images[this.state.room.map.art];return battleViewport(width,height,art.width,art.height);}
 // CSS scales a fixed backing store. Observing and resizing the canvas itself
 // clears its pixels and can feed its intrinsic size back into modal layout.
 // Keep the bitmap independent of viewport, scrollbars and responsive HUD rows.
 resize(){if(this.canvas.width!==1520)this.canvas.width=1520;if(this.canvas.height!==1120)this.canvas.height=1120;}
 base(){const m=this.state.room.map,art=this.assets.images[m.art];return [(760-art.width)/2,(520-art.height)/2];}
 height(x,y){const m=this.state.room.map;return Number(m.heightmap[Math.round(y)]?.[Math.round(x)])||0;}
 point(x,y,z=this.height(x,y)){
  const m=this.state.room.map,[bx,by]=this.base(),cellOffset=(cx,cy)=>m.visualRegions?.find(r=>cx>=r.rect[0]&&cy>=r.rect[1]&&cx<=r.rect[2]&&cy<=r.rect[3])?.offset||[0,0];
  const fx=Math.floor(x),fy=Math.floor(y),u=x-fx,v=y-fy;let dx=0,dy=0;
  for(const [cx,cy,w] of [[fx,fy,(1-u)*(1-v)],[fx+1,fy,u*(1-v)],[fx,fy+1,(1-u)*v],[fx+1,fy+1,u*v]]){const d=cellOffset(cx,cy);dx+=d[0]*w;dy+=d[1]*w;}
  return [bx+m.offset[0]+(x-y)*16+dx,by+m.offset[1]+(x+y)*8-z*m.heightUnit+dy];
 }
 tile(clientX,clientY){
  const b=gameCanvasBounds(this.canvas),view=this.viewport(b.width,b.height),[x,y]=gameCanvasPoint(this.canvas,clientX,clientY),sx=(x-view.x)/view.scale,sy=(y-view.y)/view.scale,m=this.state.room.map;
  let best=null,dist=Infinity;
  for(let y=0;y<m.height;y++)for(let x=0;x<m.width;x++)if(/\d/.test(m.heightmap[y]?.[x]||'')||m.mask[y]?.[x]==='1'){
   const [px,py]=this.point(x,y),d=Math.abs((sx-px-1)/16)+Math.abs((sy-py-1)/8);
   if(d<dist){best={x,y};dist=d;}
  }
  return dist<=1?best:null;
 }
 sprite(name,x,y,alpha=1){const a=this.assets.images[name];if(!a)return false;const [sx,sy,w,h]=a.atlas;this.ctx.save();this.ctx.globalAlpha=alpha;this.ctx.drawImage(this.assets.texture,sx,sy,w,h,Math.round(x),Math.round(y),w,h);this.ctx.restore();return true;}
 centered(name,x,y){const a=this.assets.images[name];if(a)this.sprite(name,x-a.width/2,y-a.height);}
 ball(frame,team,x,y){
  const name=`sh_wlk_bl_001_1_${frame}`,key=name+':'+team,a=this.assets.images[name];if(!a)return;
  if(!this.tints.has(key)){
   const c=document.createElement('canvas');c.width=a.width;c.height=a.height;const g=c.getContext('2d');g.drawImage(this.assets.texture,...a.atlas,0,0,c.width,c.height);
   g.globalCompositeOperation='multiply';g.fillStyle=BB_COLORS[team];g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation='destination-in';g.drawImage(this.assets.texture,...a.atlas,0,0,c.width,c.height);this.tints.set(key,c);
  }
  this.ctx.drawImage(this.tints.get(key),Math.round(x-a.width/2-1),Math.round(y-a.height-1));
 }
 draw(){
  if(!this.state?.room?.map)return;const room=this.scene(),map=room.map,c=this.ctx,now=performance.now();
  const bounds=gameCanvasBounds(this.canvas),view=this.viewport(bounds.width,bounds.height),sx=this.canvas.width/bounds.width,sy=this.canvas.height/bounds.height;
  c.setTransform(1,0,0,1,0,0);
  // Only the original empty map fills the sides. Players, paint and powers are
  // excluded from this deliberately static, faint background.
  const art=this.assets.images[map.art],cover=Math.max(bounds.width/art.width,bounds.height/art.height);
  const backgroundKey=`${map.id}:${bounds.width}:${bounds.height}`;
  if(this.backgroundKey!==backgroundKey){
   this.backgroundKey=backgroundKey;this.background=document.createElement('canvas');this.background.width=this.canvas.width;this.background.height=this.canvas.height;
   const g=this.background.getContext('2d');g.fillStyle=['#83cce1','#216773','#577f29','#423b3d','#000000'][map.id-1]||'#83cce1';g.fillRect(0,0,this.canvas.width,this.canvas.height);
   g.setTransform(sx,0,0,sy,0,0);g.filter='blur(18px)';g.globalAlpha=.28;
   g.drawImage(this.assets.texture,...art.atlas,(bounds.width-art.width*cover)/2-20,(bounds.height-art.height*cover)/2-20,art.width*cover+40,art.height*cover+40);
  }
  c.drawImage(this.background,0,0);
  c.setTransform(view.scale*sx,0,0,view.scale*sy,view.x*sx,view.y*sy);c.imageSmoothingEnabled=false;
  const [bx,by]=this.base();this.sprite(map.art,bx,by);
  for(const [x,y,color,stage] of room.tiles){if(color<0||stage===0)continue;const [px,py]=this.point(x,y);this.sprite(`tile${color+1}_${stage}`,px-14,py-6);}
  if(this.hover){const [x,y]=this.point(this.hover.x,this.hover.y);c.strokeStyle='#ffffff';c.lineWidth=1.5;c.beginPath();c.moveTo(x+1,y-7);c.lineTo(x+17,y+1);c.lineTo(x+1,y+9);c.lineTo(x-15,y+1);c.closePath();c.stroke();}
  const frame=Math.floor(now/100),objects=[];
  for(const power of room.powers){const [x,y]=this.point(power.x,power.y);objects.push({depth:power.x+power.y,draw:()=>{
   const prefix=`s_bb2_pu_${POWER_NAMES[power.type]}_a_0_1_1_0_`,frames=Object.keys(this.assets.images).filter(n=>n.startsWith(prefix)).sort((a,b)=>Number(a.slice(prefix.length))-Number(b.slice(prefix.length)));
   this.centered(frames[frame%frames.length]||`bb2_pickup_0_${power.type-1}`,x,y);
  }});}
  for(const pin of room.pins){const [x,y]=this.point(pin.x,pin.y);objects.push({depth:pin.x+pin.y,draw:()=>this.centered('s_bb2_pu_pins_a_0_1_1_0_0',x,y)});}
  for(const p of room.players){const track={x:p.renderX??p.x,y:p.renderY??p.y,direction:p.direction,walking:p.walking,lift:p.lift},[x,y]=this.point(track.x,track.y,p.renderZ??this.height(p.x,p.y));objects.push({depth:track.x+track.y+.1,draw:()=>{
   const blocked=['broken','stun'].includes(p.effect),moving=[0,-.5,-1,-1.2,-1,-.5,0],idle=[0,-.3,-.4,-.5,-.4,-.1];
   const curve=track.walking?moving:idle,bounce=p.effect==='broken'?7:blocked?0:curve[frame%curve.length]*10-(p.effect==='spring'?7:0)-(track.lift||0);
   c.save();c.fillStyle='#0005';c.beginPath();c.ellipse(x,y+1,9,4,0,0,Math.PI*2);c.fill();c.restore();
   const source=p.effect==='harlequin'?room.players.find(v=>String(v.id)===String(p.by)):p;
   if(p.effect!=='broken')this.ball([0,1,3][frame%3],source?.team??p.team,x,y+bounce);
   // The original BB player stays seated when stunned; only its ball disappears
   // when broken. A generic Habbo lying pose is not a Battle Ball animation.
   const body=this.avatar?.(p.figure,track.direction,'sit');
   if(body?.complete&&body.naturalWidth)c.drawImage(body,Math.round(x-body.naturalWidth/4),Math.round(y+bounce-body.naturalHeight/2+2),body.naturalWidth/2,body.naturalHeight/2);
   if(p.effect!=='normal'&&p.effect!=='flying'){
    if(blocked)this.centered(`bb2_stunned_0_${frame%4}`,x,y+bounce-33);
   }
   if(String(p.id)===String(this.state.me)){c.fillStyle='#fff9';c.strokeStyle=BB_COLORS[p.team];c.lineWidth=2;c.beginPath();c.moveTo(x-5,y+bounce-63);c.lineTo(x+5,y+bounce-63);c.lineTo(x,y+bounce-57);c.closePath();c.fill();c.stroke();}
   if(this.hover&&Math.round(track.x)===this.hover.x&&Math.round(track.y)===this.hover.y){c.font='11px Verdana';const w=c.measureText(p.name).width+12;c.fillStyle='#101b29df';c.fillRect(x-w/2,y+bounce-81,w,17);c.fillStyle='white';c.textAlign='center';c.fillText(p.name,x,y+bounce-69);}
  }});}
  objects.sort((a,b)=>a.depth-b.depth);for(const object of objects)object.draw();
  for(const effect of room.effects){
   const [x,y]=this.point(effect.x,effect.y),name=POWER_NAMES[effect.type];
   const keys=Object.keys(this.assets.images).filter(n=>n.startsWith(`bb2_efct_pu_${name}_`)).sort();
   const age=Math.max(0,Math.min(.999,(room.presentedAt??this.state.now)-(effect.until-1)));
   const sprite=[3,4].includes(effect.type)?`bb2_efct_pu_${name}_${effect.direction}_0`:keys[Math.floor(age*keys.length)];
   // These Director effect members use additive ink: their black pixels are
   // the zero-light mask, rather than an opaque rectangle over the board.
   if(sprite){c.save();c.globalCompositeOperation='screen';this.centered(sprite,x,y);c.restore();}
  }
 }
}
