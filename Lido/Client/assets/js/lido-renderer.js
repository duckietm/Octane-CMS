import {lidoHeadPlacement,lidoSplashPlacement} from './lido-sprites.js?v=6';
import {lidoDirection,lidoCastDirection,lidoDepth,lidoSample} from './lido-motion.js?v=1';
import {lidoPoint,lidoHeight,lidoTile,lidoViewport,lidoPosition} from './lido-geometry.js?v=1';
import {gameCanvasBounds,gameCanvasPoint} from './mobile-game-presentation.js?v=1';
export async function loadLidoAssets(){
 const response=await fetch('/assets/lido/manifest.json?v=4');if(!response.ok)throw Error('No se pudo cargar la piscina.');
 const assets=await response.json();assets.texture=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('No se pudieron cargar los gráficos de Lido.'));image.src='/assets/lido/atlas.png?v=2';});return assets;
}
export class LidoRenderer{
 constructor(canvas,assets,avatar){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.assets=assets;this.avatar=avatar;this.scenes=new Map();this.pieces=new Map();this.hover=null;this.mon=new OffscreenCanvas(722,558);}
 piece(name,color){
  const key=name+':'+(color||'');if(this.pieces.has(key))return this.pieces.get(key);
  const item=this.assets.images[name];if(!item)return null;const c=document.createElement('canvas');c.width=item.width;c.height=item.height;const g=c.getContext('2d');g.drawImage(this.assets.texture,...item.atlas,0,0,c.width,c.height);
  if(color){g.globalCompositeOperation='multiply';g.fillStyle=color;g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation='destination-in';g.drawImage(this.assets.texture,...item.atlas,0,0,c.width,c.height);}
  this.pieces.set(key,c);return c;
 }
 sprite(g,name,x,y,{alpha=1,flip=false,color=null}={}){
  let item=this.assets.images[name];if(!item){const alias=this.assets.aliases[name];if(!alias)return false;name=alias[0];flip=flip!==alias[1];item=this.assets.images[name];}
  const piece=this.piece(name,color);if(!item||!piece)return false;
  g.save();g.globalAlpha=alpha;g.translate(Math.round(x),Math.round(y));if(flip)g.scale(-1,1);g.drawImage(piece,-item.reg[0],-item.reg[1]);g.restore();return true;
 }
 background(area){
  if(this.scenes.has(area))return this.scenes.get(area);
  const c=document.createElement('canvas');c.width=722;c.height=area==='tower'?558:493;const g=c.getContext('2d');g.imageSmoothingEnabled=false;
  if(area==='tower'){
   g.fillStyle='#9dceff';g.fillRect(0,0,722,558);
   for(const e of this.assets.tower.elements)this.sprite(g,e.member,e.x,e.y-64);
  }else{
   const room=this.assets.rooms[area];
   for(const e of room.elements)if(e.id==='floor')this.sprite(g,e.member,e.x,e.y);
   // Water is a registered translucent layer over the original pool tiles.
   for(const e of room.elements)if(e.id==='vesi1'||e.id==='vesi2')this.sprite(g,e.member,e.x,e.y,{alpha:.68});

  }
  this.scenes.set(area,c);return c;
 }
 layers(room){
  const layers=[];
  for(const f of room.furniture){
   const [x,y]=lidoPoint(room,f.x,f.y,f.z);
   for(const layer of ['a','b']){const name=`${f.sprite}_${layer}_0_${f.dir}_0`;if(this.assets.images[name]||this.assets.aliases[name])layers.push({name,x:x-16,y:y+2,depth:(f.x+f.y)*1000+(layer==='b'?1:0)});}
  }
  for(const e of room.elements){
   if(['floor','vesi1','vesi2','cam1','pool_clickarea','noswimthere','hiliter'].includes(e.id)||e.member.startsWith('splash')||e.member.startsWith('big_splash')||e.member==='ClickAreaMask')continue;
   let depth=e.locZ??(e.y*125);
   if(e.member==='verhot auki'){
    const image=this.assets.images[e.member],bottom=e.y-image.reg[1]+image.height;
    depth=(bottom-room.geometry.offsety+2+7*room.geometry.factorh)/8*1000+500;
   }
   layers.push({name:e.member,x:e.x,y:e.y,flip:!!e.flipH,depth});
  }
  return layers;
 }
 scenery(area){
  const key=area+':scenery';if(this.scenes.has(key))return this.scenes.get(key);
  const c=document.createElement('canvas');c.width=722;c.height=493;const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(this.background(area),0,0);
  for(const e of this.layers(this.assets.rooms[area]).sort((a,b)=>a.depth-b.depth))this.sprite(g,e.name,e.x,e.y,{flip:e.flip});
  this.scenes.set(key,c);return c;
 }
 pose(g,player,x,y,action='std',frame=0,up=true,direction=2){
  // The original somersault turns the head before the torso finishes turning.
  const headDirection=action==='jus'&&frame===2?6:direction;
  const {cast:dir,flip}=lidoCastDirection(direction),headCast=lidoCastDirection(headDirection),person=this.avatar(player.figure,headDirection,'head'),skin=person?.skin||'#efc994',suit=player.suit||'#de3d35';
  const resolve=part=>{
   const model='s01';let name=`sh_${action}_${part}_${model}_${dir}_${frame}`;
   if(!this.assets.images[name])name=`sh_${action}_${part}_${model}_${dir}_0`;
   if(!this.assets.images[name])name=`sh_std_${part}_${model}_${dir}_0`;
   return name;
  };
  g.save();g.translate(Math.round(x)-26,Math.round(y)+(up?-56:56));if(!up)g.scale(1,-1);
  const bodyName=resolve('bd'),body=this.assets.images[bodyName];
  const part=part=>{g.save();if(flip){g.translate(52,0);g.scale(-1,1);}this.sprite(g,resolve(part),10,52,{color:part==='ch'?suit:skin});g.restore();};
  part('bd');part('lh');
  if(person?.image&&body){
   const head=person.image,anchor=lidoHeadPlacement(this.assets.images,action,headCast.cast,frame,headCast.flip,head.width,head.height,person.crop,this.assets.nativeBody?.[headCast.cast]);
   if(anchor)g.drawImage(head,anchor.x,anchor.y,anchor.width,anchor.height);
  }
  part('ch');part('rh');g.restore();
 }
 drawPlayer(g,player,room,now){
  const p=lidoSample(player,now),pos=lidoPosition(p,now),z0=lidoHeight(room,p.x,p.y)||0,next=p.path?.[0],z1=next?lidoHeight(room,...next)??z0:z0;
  const z=pos.moving?z0+(z1-z0)*Math.min(1,Math.max(0,(now-p.stepAt)/.3)):z0;
  const [x,y]=lidoPoint(room,pos.x,pos.y,z),frame=Math.floor(now*10)%4;
  const direction=next?lidoDirection(next[0]-p.x,next[1]-p.y,p.direction):p.direction;
  if(player.swimsuit){
   const swim=z<7;
   if(swim){g.save();g.beginPath();g.rect(x-42,y-100,84,82);g.clip();}
   this.pose(g,player,x,y,swim?(pos.moving?'swm':'sws'):(pos.moving?'wlk':'std'),pos.moving?frame:0,true,direction);
   if(swim){g.restore();g.strokeStyle='#9ae8ee';g.globalAlpha=.6;g.beginPath();g.ellipse(x,y-18,13+Math.sin(now*4),3,0,0,Math.PI*2);g.stroke();g.globalAlpha=1;}
  }else{
   const person=this.avatar(player.figure,direction,'full',pos.moving?'mv':'std',pos.moving?frame:0);
   if(person?.image){const img=person.image,scale=.5;g.drawImage(img,Math.round(x-img.width*scale/2),Math.round(y-img.height*scale),Math.round(img.width*scale),Math.round(img.height*scale));}
  }
  if(this.state.me===player.id){g.fillStyle='#ffec73';g.strokeStyle='#42413a';g.beginPath();g.moveTo(x-4,y-55);g.lineTo(x+4,y-55);g.lineTo(x,y-49);g.closePath();g.fill();g.stroke();}
 }

 dive(g,d,now){
  const player=this.state.players.find(p=>String(p.id)===String(d.user));if(!player)return;
  let action=d.action,frame=0;const maxFrame=action.endsWith('a')?(d.up?4:7):action.endsWith('d')?(d.up?6:5):action.endsWith('s')?3:1;
  if(d.phase==='run')frame=Math.floor(now*10)%4;else if(d.phase==='air')frame=Math.floor(Math.max(0,now-d.poseAt)*10)%(maxFrame+1);
  if(action==='jmp')frame=d.velocity>0?2:0;
  if(d.phase==='splash'){
   this.drawPlayer(g,player,this.assets.rooms.diving,now);
   const name='big_splash_'+Math.max(0,Math.min(19,Math.floor((now-d.phaseAt)*13))),image=this.assets.images[name];
   const splash=lidoSplashPlacement(this.assets.rooms.diving,player,now,image);
   this.sprite(g,name,splash.x,splash.y,{alpha:.8});
  }else this.pose(g,player,d.x,d.y+(d.up?26:-26),action,frame,d.up,d.up?4:0);
 }
 draw(state,now){
  this.state=state;this.now=now;const me=state.players.find(p=>p.id===state.me);if(!me)return;
  const dive=state.dive,ownDive=dive&&String(dive.user)===String(me.id),tower=ownDive&&dive.view==='tower';this.area=tower?'tower':me.area;
  const c=this.canvas,rect=gameCanvasBounds(c);if(c.width!==Math.round(rect.width)||c.height!==Math.round(rect.height)){c.width=Math.round(rect.width);c.height=Math.round(rect.height);}
  const g=this.ctx,v=lidoViewport(c.width,c.height,tower?558:493);this.view=v;g.imageSmoothingEnabled=false;g.fillStyle='#152a32';g.fillRect(0,0,c.width,c.height);
  // A subdued copy of the current scenery fills the sides on wider windows.
  const bg=tower?this.background('tower'):this.scenery(this.area),backdropKey=`${this.area}:${c.width}:${c.height}`;
  if(this.backdropKey!==backdropKey){
   this.backdropKey=backdropKey;this.backdrop=document.createElement('canvas');this.backdrop.width=c.width;this.backdrop.height=c.height;const b=this.backdrop.getContext('2d');b.globalAlpha=.25;b.filter='blur(16px)';const fill=Math.max(c.width/bg.width,c.height/bg.height);b.drawImage(bg,(c.width-bg.width*fill)/2,(c.height-bg.height*fill)/2,bg.width*fill,bg.height*fill);
  }
  g.drawImage(this.backdrop,0,0);
  g.save();g.translate(v.x,v.y);g.scale(v.scale,v.scale);g.drawImage(this.background(this.area),0,0);
  if(tower){
   for(let i=0;i<3;i++)this.sprite(g,'pilvi'+(i+1),((now*5+i*231)%950)-100,30+i*45,{alpha:.8});
   this.dive(g,dive,now);
  }else{
   const room=this.assets.rooms[me.area];
   if(this.hover){const [x,y]=lidoPoint(room,this.hover.x,this.hover.y);g.strokeStyle='#fff';g.lineWidth=1;g.beginPath();g.moveTo(x-16,y);g.lineTo(x,y-8);g.lineTo(x+16,y);g.lineTo(x,y+8);g.closePath();g.stroke();}
   const layers=this.layers(room);
   for(const p of state.players.filter(p=>p.area===me.area&&(!dive||String(p.id)!==String(dive.user)))){const pos=lidoPosition(p,now);layers.push({player:p,depth:lidoDepth(pos.x,pos.y)});}
   for(const layer of layers.sort((a,b)=>a.depth-b.depth)){if(layer.player)this.drawPlayer(g,layer.player,room,now);else this.sprite(g,layer.name,layer.x,layer.y,{flip:layer.flip});}
   if(me.area==='diving'){
    if(dive?.view==='diving')this.dive(g,dive,now);
    const monitor=this.mon.getContext('2d');monitor.imageSmoothingEnabled=false;monitor.clearRect(0,0,722,558);
    if(dive){monitor.drawImage(this.background(dive.view==='tower'?'tower':'diving'),0,0);this.dive(monitor,dive,now);g.save();g.beginPath();g.rect(607,22,108,102);g.clip();g.drawImage(this.mon,Math.max(0,Math.min(614,dive.x-54)),Math.max(0,Math.min(456,dive.y-55)),108,102,607,22,108,102);g.restore();}
    else{g.fillStyle='#29363c';g.fillRect(607,22,108,102);g.fillStyle='#e5f9ff';g.font='bold 13px Arial';g.textAlign='center';g.fillText('LIDO DIVING',661,57);const d=state.lastDive;if(d&&now<d.until){const votes=Object.values(d.votes),score=votes.length?(votes.reduce((a,b)=>a+b,0)/votes.length).toFixed(1):'—';g.font='12px Arial';g.fillText(d.name,661,80,100);g.fillText(score+' / 10',661,101);}}
   }
  }
  g.restore();
 }
 localPoint(clientX,clientY){const [x,y]=gameCanvasPoint(this.canvas,clientX,clientY),v=this.view;return [(x-v.x)/v.scale,(y-v.y)/v.scale];}
 tile(clientX,clientY){
  if(this.area==='tower'||!this.state||!this.view)return null;
  const [x,y]=this.localPoint(clientX,clientY);
  if(this.area==='pool'&&x>=35&&x<=95&&y>=95&&y<=160)return {x:0,y:25,z:7,door:true};
  if(this.area==='diving'&&x>=548&&x<=570&&y>=177&&y<=217)return {x:26,y:4,z:7,lift:true};
  const tile=lidoTile(this.assets.rooms[this.area],x,y);if(tile&&this.area==='diving'&&tile.x===26&&tile.y===4)tile.lift=true;return tile;
 }
}
