import {SnowTrack} from './snowstorm-motion.js?v=3';
import {snowTerrainTopology,drawSnowChannels} from './snowstorm-terrain.js?v=2';
import {gameCanvasBounds} from './mobile-game-presentation.js?v=1';
const ROOT='/assets/snowstorm/';
const loaded=new Map();
export function snowImage(file){
 if(!loaded.has(file)){const image=new Image();image.src=ROOT+file;loaded.set(file,image);}
 const image=loaded.get(file);return image.complete&&image.naturalWidth?image:null;
}
export async function loadSnowAssets(){
 const response=await fetch(ROOT+'manifest.json');if(!response.ok)throw Error('No se pudieron cargar los recursos de SnowStorm.');
 const manifest=await response.json(),files=new Set();
 for(const name of Object.keys(manifest))if(manifest[name]?.spritesheet)files.add(name+'.png');
 for(const name of Object.keys(manifest.machine))files.add(name+'.png');
 for(const team of manifest.uniforms)for(const asset of Object.values(team))if(asset.file)files.add(asset.file);
 for(const file of files)snowImage(file);
 for(let i=1;i<=8;i++)snowImage(`load_${i}.png`);
 for(let i=1;i<=4;i++)snowImage(`ui_no_balls_${i}.png`);
 await Promise.all([...loaded.values()].map(image=>image.complete?Promise.resolve():new Promise(resolve=>{image.onload=resolve;image.onerror=resolve;})));
 return manifest;
}

/** Original uniform frames + personalized hotel heads, with original head offsets.
 * Terrain/object coordinates come from Havana's seven published maps.
 */
export class SnowRenderer {
 constructor(canvas,assets,headProvider){
  this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.assets=assets;this.headProvider=headProvider;
  this.zoom=1.6;this.camera={x:0,y:0};this.overview=false;this.points=[];this.hover=null;this.previous=new Map();this.current=null;this.received=0;this.floor=null;this.floorMap='';this.motion=null;this.visualSerial=0;this.localShots=[];this.localThrow=-Infinity;this.tracks=new Map();this.stopIntent=null;this.hiddenShots=new Set();this.lastFrame=performance.now();this.visualNow=0;
 }
 predictMove(){return null;}
 visiblePosition(){const me=this.current?.room?.players.find(p=>String(p.id)===String(this.current.me)),track=this.tracks.get(String(me?.id));return track?{x:track.x,y:track.y}:me?{x:me.x,y:me.y}:null;}
 predictStop(action){
  const me=this.current?.room?.players.find(p=>String(p.id)===String(this.current.me));if(!me||me.stun>this.current.now||me.making>this.current.now)return null;
  const track=this.tracks.get(String(me.id)),anchor=track?.stop()||this.visiblePosition(),token=++this.visualSerial;
  this.stopIntent={token,seq:null,at:performance.now(),anchor,action};return token;
 }
 predictThrow(params){
  const me=this.current?.room?.players.find(p=>String(p.id)===String(this.current.me)),now=performance.now();if(!me||me.stun>this.current.now||me.making>this.current.now||now-this.localThrow<250||me.ammo<=this.pendingShots())return null;
  const start=this.visiblePosition(),distance=Math.hypot(params.x-start.x,params.y-start.y),speed=params.lob===2?8:params.lob?10:13;
  if(distance<.4||distance>(params.lob===2?31:params.lob?19:14))return null;
  const token=this.predictStop('throw');this.localShots.push({token,seq:null,at:now,duration:distance/speed*1000,sx:start.x,sy:start.y,tx:params.x,ty:params.y,lob:params.lob,confirmed:false});this.localThrow=now;return token;
 }
 tagIntent(action,token,seq){if(this.stopIntent&&this.stopIntent.token===token)this.stopIntent.seq=seq;if(action==='throw'){const shot=this.localShots.find(s=>s.token===token);if(shot){shot.seq=seq;this.hiddenShots.add(seq);}}}
 pendingShots(){const me=this.current?.room?.players.find(p=>String(p.id)===String(this.current.me));return this.localShots.filter(s=>s.seq===null||s.seq>(me?.seq||0)).length;}
 cancelIntent(token){if(this.stopIntent&&this.stopIntent.token===token)this.stopIntent=null;this.localShots=this.localShots.filter(s=>s.token!==token);}
 resize(){const box=gameCanvasBounds(this.canvas),dpr=Math.min(2,devicePixelRatio||1);this.canvas.width=Math.round(box.width*dpr);this.canvas.height=Math.round(box.height*dpr);this.width=box.width;this.height=box.height;this.dpr=dpr;}
 accept(data){
  if(this.current&&data.now<this.current.now)return;
  if(data.room&&!data.room.map&&this.current?.room?.arena===data.room.arena)data.room.map=this.current.room.map;
  if(data.room?.id!==this.current?.room?.id||data.room?.arena!==this.current?.room?.arena){this.tracks.clear();this.stopIntent=null;this.localShots=[];this.hiddenShots.clear();}
  this.current=data;this.received=performance.now();this.visualNow=Math.max(this.visualNow,data.now);
  const me=data.room?.players.find(p=>String(p.id)===String(data.me)),now=performance.now();
  for(const player of data.room?.players||[]){
   const id=String(player.id);let track=this.tracks.get(id);if(!track){track=new SnowTrack(player);this.tracks.set(id,track);continue;}
   if(id===String(data.me)&&this.stopIntent){
    const intent=this.stopIntent;
    if(intent.seq===null||player.seq<intent.seq)continue;
    // The stop acknowledgement starts a new travelled trail, at the validated
    // visible anchor. Never replay the pre-stop path after throwing or picking.
    track.stop();track.lastTime=data.now;this.stopIntent=null;
   }
   track.accept(player);
  }
  this.localShots=this.localShots.filter(shot=>{
   if(!me||now-shot.at>Math.max(2000,shot.duration+1500))return false;
   if(shot.seq!==null&&me.seq>=shot.seq){const exists=data.room.balls.some(b=>String(b.owner)===String(me.id)&&b.seq===shot.seq);if(!exists)return false;shot.confirmed=true;}
   return true;
  });
 }
 updatePresentation(time=performance.now()){
  const dt=Math.max(0,Math.min(.05,(time-this.lastFrame)/1000));this.lastFrame=time;
  for(const [id,track] of this.tracks){if(id===String(this.current?.me)&&this.stopIntent)continue;track.advance(dt);}
  // One monotonic clock for all animation and projectile phases.
  this.visualNow=Math.max(this.visualNow,(this.current?.now||0)+Math.min(.3,(time-this.received)/1000));
  return this.visualNow;
 }
 iso(x,y){return {x:(x-y)*16,y:(x+y)*8};}
 screen(x,y){const p=this.iso(x,y);return {x:(p.x-this.camera.x)*this.zoom+this.width/2,y:(p.y-this.camera.y)*this.zoom+this.height/2};}
 tile(sx,sy){const x=(sx-this.width/2)/this.zoom+this.camera.x,y=(sy-this.height/2)/this.zoom+this.camera.y;return {x:Math.round(x/32+y/16),y:Math.round(y/16-x/32)};}
 pick(sx,sy){return this.points.slice().reverse().find(p=>Math.abs(p.sx-sx)<20*this.zoom&&sy>p.sy-49*this.zoom&&sy<p.sy+5*this.zoom)?.player;}
 polygon(ctx,points,fill,stroke){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.5;ctx.stroke();}}
 buildFloor(map){
  const margin=100,width=(map.width+map.height)*16+margin*2,height=(map.width+map.height)*8+margin*2;
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const c=canvas.getContext('2d');const ox=map.height*16+margin,oy=margin;
  const terrain=snowTerrainTopology(map);let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++){
   if(map.tiles[y][x]==='x'&&!terrain.water.has(`${x},${y}`))continue;
   const p=this.iso(x,y),sx=p.x+ox,sy=p.y+oy;
   minX=Math.min(minX,p.x-16);maxX=Math.max(maxX,p.x+16);minY=Math.min(minY,p.y-85);maxY=Math.max(maxY,p.y+10);
   if(map.tiles[y][x]!=='x')this.polygon(c,[[sx,sy-8],[sx+16,sy],[sx,sy+8],[sx-16,sy]],'#fff');
   if(!terrain.channel.has(`${x},${y}`)&&(x*17+y*29)%37===0){c.fillStyle='#eaf5f8';c.beginPath();c.ellipse(sx,sy,14,2,0,0,Math.PI*2);c.fill();}
  }
  drawSnowChannels(c,terrain,(x,y)=>{const p=this.iso(x,y);return {x:p.x+ox,y:p.y+oy};},(ctx,points,fill,stroke)=>this.polygon(ctx,points,fill,stroke));
  for(const o of map.objects){if(o.background||o.asset==='hidden')continue;const p=this.iso(o.x,o.y);minX=Math.min(minX,p.x-50);maxX=Math.max(maxX,p.x+50);minY=Math.min(minY,p.y-110);maxY=Math.max(maxY,p.y+20);}
  this.bounds={minX,maxX,minY,maxY};
  this.floor={canvas,ox,oy};this.floorMap=map.id;
 }
 atlas(name,layer,direction,frame,x,y,alpha=1){
  const meta=this.assets[name];if(!meta)return;
  const visual=meta.visualizations.find(v=>v.size===64),dirs=Object.keys(visual?.directions||{'0':{}});
  if(!dirs.includes(String(direction)))direction=Number(dirs[0]);
  let key=`${name}_64_${layer}_${direction}_${frame}`,asset=meta.assets[key]||meta.assets[`${name}_64_${layer}_${direction}_0`];if(!asset)return;
  let source=asset.source||key,f=meta.spritesheet.frames[name+'_'+source]?.frame,flip=false;
  // The local fence atlas contains only its native 32px-facing images; the
  // second direction is reflected by Nitro rather than stored a second time.
  if(!f&&name==='snst_fence'&&direction===2){key=`${name}_64_${layer}_0_${frame}`;asset=meta.assets[key]||meta.assets[`${name}_64_${layer}_0_0`];if(!asset)return;f=meta.spritesheet.frames[name+'_'+(asset.source||key)]?.frame;flip=true;}
  const image=snowImage(name+'.png');if(!f||!image)return;
  const scale=name==='snst_fence'?1:.5,c=this.ctx;c.save();c.globalAlpha=alpha;c.translate(x,y);if(flip)c.scale(-1,1);
  c.drawImage(image,f.x,f.y,f.w,f.h,-asset.x*scale,-asset.y*scale,f.w*scale,f.h*scale);c.restore();

 }
 object(o,now,room){
  if(o.background||o.asset==='hidden')return;
  const c=this.ctx,p=this.iso(o.x,o.y),hit=room.objectHits?.[`${o.x},${o.y}`];
  if(o.asset==='machine'){
   const machine=room.machines?.[`${o.x},${o.y}`],stock=Math.max(0,Math.min(5,Math.floor(machine?.stock??0)));
   for(const layer of ['sd','a','b']){
    const name=layer==='sd'?'s_snowball_machine_32_sd':`s_snowball_machine_32_${layer}_0_${layer==='a'?stock:stock===1?1:0}`;
    const asset=this.assets.machine[name],image=snowImage(name+'.png');if(asset&&image){c.save();if(layer==='sd')c.globalAlpha=.18;c.drawImage(image,p.x-asset.x,p.y-asset.y);c.restore();}
   }
   return;
  }
  const visual=this.assets[o.asset]?.visualizations.find(v=>v.size===64);if(!visual)return;
  this.atlas(o.asset,'sd',o.direction||0,0,p.x,p.y,.25);
  const layers=Array.from({length:visual.layerCount},(_,i)=>i).sort((a,b)=>(visual.layers?.[a]?.z||0)-(visual.layers?.[b]?.z||0));
  for(const i of layers){let frame=0;if(o.asset==='snst_tree1'&&i===1)frame=hit?Math.min(2,hit.count):0;this.atlas(o.asset,String.fromCharCode(97+i),o.direction||0,frame,p.x,p.y);}
  // Represent the height of old multi-level ice obstacles using their original
  // height field and the available local block artwork.
  if(o.height>1&&o.asset!=='snst_tree1')for(let level=1;level<o.height;level++)this.atlas(o.asset,'a',o.direction||0,0,p.x,p.y-level*13);
  if(hit&&now-hit.at<.5){c.fillStyle='#fff';for(let i=0;i<6;i++){const t=now-hit.at;c.fillRect(p.x+Math.sin(i*2)*t*28,p.y-35+t*45+i*2,2,2);}}
 }
 uniform(p,now,x,y){
  const c=this.ctx,team=this.assets.uniforms[p.team],part=20000+p.team;let action='std',frame=0,animation='';
  if(p.stun>now){action='swdie';frame=Math.max(0,Math.min(1,Math.floor((now-(p.stun-5))*5)))+(p.fallBack?2:0);animation=p.fallBack?'SnowWarDieBack':'SnowWarDieFront';}
  else if(p.making>now){action='swpick';animation='SnowWarPick';}
  else if(now-p.lastThrow<.4){action='swthrow';frame=now-p.lastThrow<.12?0:1;animation='SnowWarThrow';}
  else if(p.walking){action='swrun';frame=[3,2,1,0][Math.floor(now*10)%4];animation='SnowWarRun';}
  const direction=p.direction??2;let bodyDirection=direction,flip=false;
  if(direction>=4&&direction<=6){bodyDirection=6-direction;flip=true;}
  let key=`sh_${action}_ch_${part}_${bodyDirection}_${frame}`,asset=team[key];
  for(let i=0;asset?.link&&i<4;i++){flip=flip!==!!asset.flip;key=asset.link;asset=team[key];}
  if(!asset)return;
  const body=snowImage(asset.file);if(!body)return;
  const offsets=this.assets.animationOffsets[animation]?.[action==='swdie'?frame%2:frame]?.[direction]||[0,0];
  c.save();c.translate(x,y);if(p.immune>now)c.globalAlpha=.5+.3*Math.sin(now*16);
  const dx=-16-asset.offset[0],dy=-asset.offset[1],side=Number(key.split('_').at(-2));
  // SnowWar has two canonical fall facings. Use that same native head facing
  // and mirror the complete pose once; aliases must not mirror an already
  // direction-mirrored head a second time.
  // Native final fall artwork already contains the snow-covered head. The AIR
  // animation hides the avatar head in its final two animation frames.
  const covered=action==='swdie'&&frame%2===1;
  const head=covered?null:this.headProvider?.(p.figure,action==='swdie'?side:direction);
  if(action==='swdie'){
   const poses=side===0?[[1,-22,0],[20,-10,63],[-5,-20,0],[-20,8,-117]]:
    [[5,-21,0],[20,8,117],[-5,-20,0],[-20,-10,-63]];
   const [nx,ny,degrees]=poses[frame];
   c.save();if(flip)c.scale(-1,1);c.drawImage(body,dx,dy);
   if(head?.complete&&head.naturalWidth){
    const hw=head.naturalWidth/2,hh=head.naturalHeight/2,neck=head.snowNeck||{x:hw/2,y:hh-2};
    c.save();c.translate(nx,ny);c.rotate(degrees*Math.PI/180);c.drawImage(head,-neck.x,-neck.y,hw,hh);c.restore();
   }
   c.restore();
  }else{
   if(flip){c.save();c.scale(-1,1);c.drawImage(body,dx,dy);c.restore();}else c.drawImage(body,dx,dy);
   if(head?.complete&&head.naturalWidth){const hw=head.naturalWidth/2,hh=head.naturalHeight/2,neck=head.snowNeck||{x:hw/2,y:hh-2};c.drawImage(head,-neck.x+offsets[0]/2,-20-neck.y+offsets[1]/2,hw,hh);}
  }
  c.restore();
  if(now-p.lastHit<.3){c.fillStyle='#fff';for(let i=0;i<8;i++)c.fillRect(x+Math.sin(i*4)*12,y-23+Math.cos(i*4)*12,2,2);}
 }
 draw(){
  if(!this.width)this.resize();const c=this.ctx;c.setTransform(this.dpr,0,0,this.dpr,0,0);c.imageSmoothingEnabled=false;
  c.fillStyle='#f7fcfd';c.fillRect(0,0,this.width,this.height);
  const data=this.current,room=data?.room,map=room?.map;if(!map)return;
  const now=this.updatePresentation(),me=room.players.find(p=>String(p.id)===String(data.me));
  if(this.floorMap!==map.id)this.buildFloor(map);
  if(this.overview){const b=this.bounds;this.zoom=Math.min((this.width-(this.width<400?8:80))/(b.maxX-b.minX+30),(this.height-(this.width<400?8:95))/(b.maxY-b.minY+30));this.camera={x:(b.minX+b.maxX)/2,y:(b.minY+b.maxY)/2};}
  else if(me){const track=this.tracks.get(String(me.id))||me,target=this.iso(track.x,track.y);this.camera.x+=(target.x-this.camera.x)*.12;this.camera.y+=(target.y-25-this.camera.y)*.12;}
  c.save();c.translate(this.width/2,this.height/2);c.scale(this.zoom,this.zoom);c.translate(-this.camera.x,-this.camera.y);
  c.drawImage(this.floor.canvas,-this.floor.ox,-this.floor.oy);
  if(this.hover){const p=this.iso(this.hover.x,this.hover.y);this.polygon(c,[[p.x,p.y-8],[p.x+16,p.y],[p.x,p.y+8],[p.x-16,p.y]],'#c6ecff99','#4b9ac1');}
  const sorted=map.objects.map(o=>({depth:o.x+o.y+.1,object:o}));
  this.points=[];
  for(const player of room.players){
   const track=this.tracks.get(String(player.id))||player;
   let x=track.x,y=track.y,visual={...player,x,y,walking:track.walking,direction:track.walking?track.direction:player.direction};
   if(String(player.id)===String(data.me)&&this.stopIntent){const intent=this.stopIntent;visual={...visual,walking:false};if(intent.action==='make')visual.making=now+1;}
   if(String(player.id)===String(data.me)&&performance.now()-this.localThrow<400)visual={...visual,lastThrow:now-(performance.now()-this.localThrow)/1000,walking:false};
   sorted.push({depth:x+y+.5,player:visual,x,y});
  }
  sorted.sort((a,b)=>a.depth-b.depth);
  for(const entry of sorted){
   if(entry.object){this.object(entry.object,now,room);continue;}
   const p=entry.player,point=this.iso(entry.x,entry.y);
   c.fillStyle=p.team===0?'#55b9ee88':'#ef665f88';c.beginPath();c.ellipse(point.x,point.y,11,5,0,0,Math.PI*2);c.fill();
   this.uniform(p,now,point.x,point.y);
   const screen=this.screen(entry.x,entry.y);this.points.push({sx:screen.x,sy:screen.y,player:p});
   const isMe=String(p.id)===String(data.me),hovered=this.hover&&Math.hypot(this.hover.x-entry.x,this.hover.y-entry.y)<1;
   if(isMe||hovered){c.font='8px Verdana';c.textAlign='center';c.fillStyle='#155775';c.fillText(p.name,point.x,point.y-56);}
   if(isMe)this.polygon(c,[[point.x-3,point.y-67],[point.x+3,point.y-67],[point.x,point.y-59]],'#78cdf1','#277491');

  }
  for(const ball of room.balls){if(String(ball.owner)===String(data.me)&&this.hiddenShots.has(ball.seq))continue;const f=Math.min(1,Math.max(0,(now-ball.start)/(ball.end-ball.start))),x=ball.sx+(ball.tx-ball.sx)*f,y=ball.sy+(ball.ty-ball.sy)*f,z=(ball.lob===2?6:(ball.lob?4:.6))*Math.sin(Math.PI*f),p=this.iso(x,y),image=snowImage('snowball_small.png'),shadow=snowImage('snowball_small_shadow.png');if(shadow)c.drawImage(shadow,p.x-3,p.y-1);if(image)c.drawImage(image,p.x-3,p.y-12-z*13-3);}
  for(const ball of this.localShots){const f=Math.min(1,(performance.now()-ball.at)/ball.duration);if(f>=1)continue;const p=this.iso(ball.sx+(ball.tx-ball.sx)*f,ball.sy+(ball.ty-ball.sy)*f),z=(ball.lob===2?6:ball.lob?4:.6)*Math.sin(Math.PI*f),image=snowImage('snowball_small.png');if(image)c.drawImage(image,p.x-3,p.y-15-z*13);}
  for(const splash of room.splashes||[]){const frame=Math.min(3,1+Math.floor((now-splash.at)*7)),image=snowImage(`snowball_splash_${frame}.png`),p=this.iso(splash.x,splash.y);if(image)c.drawImage(image,p.x-image.width/2,p.y-splash.z*13-image.height/2);}
  c.restore();
 }
}
