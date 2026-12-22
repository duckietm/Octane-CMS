import {WowVfxPlayer} from './wow-vfx-player.js?v=2';
import {acquireGpuVfx} from './world-vfx-gpu.js?v=6';
import {WORLD_POWERS,phaseAt,inTranquilityTile,HAND_ANCHORS} from './world-spell-rules.js?v=11';
import {createWorldEnemies,worldPoint} from './world-enemies.js?v=23';
import {swingWeapon,stopWeaponSwings} from './world-forearm-swing.js?v=4';
import {createCombatText} from './world-combat-text.js?v=2';
import {createWorldSounds} from './world-sounds.js?v=1';
import {stationaryAttackTarget} from './world-attack-facing.js?v=18';
import {WorldSceneLayout} from './world-scene-layout.js?v=2';
import {nativeHands,nativeWeaponTip} from './world-hand-anchors.js?v=6';
import {IMPACT_MS,spellEnd,bossHitScale,bossChest,castPhase,hitsBody,orderEnemyEffects} from './world-boss-combat.js?v=1';
import {fanPoints} from './world-dungeon-shapes.js?v=1';
import {drawFanFire} from './world-fan-fire.js?v=2';
import {drawSummonWarning} from './world-dungeon-telegraphs.js?v=1';
import {g as Container,h as Sprite,od as AvatarLookToComposer} from '../nitro-renderer.edf40803.js';
import {T as Texture} from '../vendor.1856757d.js';
export {WORLD_POWERS};
export function createWorldPowers(nitro,onState=()=>{},options={}){
 const ground=new Container();ground.name='hitty-ground-powers';ground.interactive=ground.interactiveChildren=false;
 const players=new Map(),instances=new Map(),surfaces=new Map(),seen=new Map(),sounds=new Map(),bossCasts=new Map(),soundBank=createWorldSounds();
 let disposed=false,binding=null,clockOffset=0;
 const gpuPlayers=new Map(),gpuLeases=[],query=new URLSearchParams(location.search);
 const useGpu=(options.renderer||query.get('powerRenderer')||(options.compact?'canvas':'gpu'))!=='canvas';
 const enemies=createWorldEnemies(nitro);
 const numbers=createCombatText();
 function actor(){const n=nitro(),engine=n?.roomEngine,room=engine?.activeRoomId,session=n?.roomSessionManager?.getSession(room),object=session&&engine.getRoomObject(room,session.ownRoomIndex,100);return object?{n,engine,room,session,object,unit:session.ownRoomIndex,userId:n.sessionDataManager.userId}:null;}
 function isOwn(instance){return instance.userId===Number(nitro()?.sessionDataManager?.userId);}
 function activeKeys(){return [...instances.values()].filter(isOwn).map(i=>i.power);}
 function state(key,phase){onState(key,{ready:readyKeys.has(key),active:activeKeys().includes(key),phase});}
 const readyKeys=new Set();
 const effectIds=[...new Set(Object.values(WORLD_POWERS).flatMap(c=>[c.effect,c.state,c.impact].filter(Boolean)))];
 const gpuIds=useGpu?[...new Set(Object.entries(WORLD_POWERS).filter(([key])=>Number(key)<=9).flatMap(([,c])=>[c.effect,c.state,c.impact].filter(Boolean)))].filter(id=>id!==WORLD_POWERS[1].effect||query.get('power1Renderer')!=='canvas'):[];
 const waitToStart=options.startup||Promise.resolve();
 function schedule(items,limit,run,after=waitToStart){
  return after.then(()=>{
   let index=0;
   return Promise.all(Array.from({length:Math.min(items.length,limit)},async()=>{
    while(!disposed&&index<items.length)await run(items[index++]);
   }));
  });
 }
 function enableReadyPowers(){
  for(const [key,c] of Object.entries(WORLD_POWERS)){
   const id=Number(key);
   if(!readyKeys.has(id)&&[c.effect,c.state,c.impact].filter(Boolean).every(effect=>players.has(effect))){
    readyKeys.add(id);state(id);
   }
  }
 }
 const gpuReady=schedule(gpuIds,2,async id=>{
  const url=id===WORLD_POWERS[1].effect?'/assets/wow-combat/gpu/166127/atlas.json':`/assets/wow-combat/gpu/world/${id}/atlas.json`;
  try{const lease=await acquireGpuVfx(url);if(disposed){lease.release();return;}gpuLeases.push(lease);gpuPlayers.set(String(lease.player.effect.id),lease.player);}
  catch(error){console.warn('Se conservará el compositor original de '+id,error);}
 },waitToStart.then(()=>new Promise(resolve=>setTimeout(resolve,500))));
 const originalReady=schedule(effectIds,options.compact?2:3,async id=>{
  try{
   const config=Object.values(WORLD_POWERS).find(c=>c.effect===id);
   const player=await WowVfxPlayer.load(config?.effectUrl||`/assets/wow-vfx/${id}/effect.json`);
   if(!disposed){players.set(id,player);enableReadyPowers();}
  }catch(error){console.error('No se pudo cargar el efecto '+id,error);}
 });
 const dungeonFireReady=schedule(['dungeon-fire'],1,async id=>{
  try{const player=await WowVfxPlayer.load('/assets/wow-combat/previews/166128/effect.json');if(!disposed)players.set(id,player);}
  catch(error){console.error('No se pudo preparar el fuego del jefe',error);}
 },originalReady);
 const ready=Promise.all([originalReady,gpuReady,dungeonFireReady]);
 for(const c of Object.values(WORLD_POWERS))for(const name of [c.sound,c.stateSound].filter(Boolean)){const url=name===c.sound&&c.soundUrl?c.soundUrl:`/assets/wow-vfx/audio/${name}.ogg`;sounds.set(name,url);}
 function play(name,volume=.45){if(!name||disposed)return;const url=sounds.get(name);if(url)soundBank.play(url,volume);}
 function surface(id,size=192){
  if(surfaces.get(id)?.sharedTexture)erase(id);if(surfaces.has(id))return surfaces.get(id);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const texture=Texture.from(canvas),sprite=new Sprite(texture);sprite.interactive=false;sprite.visible=false;sprite.name='hitty-spell-'+id;
  const result={canvas,ctx:canvas.getContext('2d'),texture,sprite,unit:null,back:false,ground:false,stamp:null};surfaces.set(id,result);return result;
 }
 function erase(id){const s=surfaces.get(id);if(!s)return;if(s.sprite.parent===ground)ground.removeChild(s.sprite);s.sprite.parent=null;s.sprite.destroy({texture:!s.sharedTexture,baseTexture:!s.sharedTexture});surfaces.delete(id);}
 function stopInstance(id){const i=instances.get(id);if(!i)return;instances.delete(id);for(const sid of [...surfaces.keys()])if(sid.startsWith(id+':'))erase(sid);if(isOwn(i))state(i.power);}
 function stopAll(){for(const id of [...instances.keys()])stopInstance(id);for(const sid of [...surfaces.keys()])if(sid.startsWith('boss-'))erase(sid);bossCasts.clear();soundBank.stop();enemies.stop();numbers.stop();stopWeaponSwings();unbind();}
 function unbind(){if(!binding)return;if(binding.display.render===binding.render)binding.display.render=binding.original;ground.parent=null;for(const s of surfaces.values())if(!s.ground)s.sprite.parent=null;binding=null;}
 function bind(roomCanvas){
  const display=roomCanvas.display;if(binding?.display===display)return;unbind();const original=display.render,layout=new WorldSceneLayout(),ordered=[];
  const render=function(renderer){
   const visible=[...surfaces.values(),...enemies.surfaces()].filter(s=>s.sprite.visible);if(!visible.length)return original.call(this,renderer);
   const native=this.children,{terrain,foreground}=layout.update(native,roomCanvas._sortableSprites);
   if(!terrain.length)return original.call(this,renderer);
   ordered.length=0;for(const child of terrain)ordered.push(child);if(ground.children.some(s=>s.visible)){ground.parent=this;ground.updateTransform();ordered.push(ground);}
   // Attached effects share their avatar's depth; nearer scenery still draws over them.
   const world=visible.filter(s=>s.world&&!s.afterEnemyId).sort((a,b)=>b.depth-a.depth);let wi=0;const addWorld=orderEnemyEffects(world,visible.filter(s=>s.afterEnemyId),s=>{s.sprite.parent=this;s.sprite.updateTransform();ordered.push(s.sprite);});
   const byUnit=new Map();for(const s of visible)if(!s.ground&&!s.world){if(!byUnit.has(s.unit))byUnit.set(s.unit,[]);byUnit.get(s.unit).push(s);}for(const row of foreground){const child=row.child;while(wi<world.length&&world[wi].depth>=row.depth)addWorld(world[wi++]);const attached=byUnit.get(row.unit)||[];byUnit.delete(row.unit);
    for(const s of attached)if(s.back){s.sprite.parent=this;s.sprite.updateTransform();ordered.push(s.sprite);}
    ordered.push(child);
    for(const s of attached)if(!s.back){s.sprite.parent=this;s.sprite.updateTransform();ordered.push(s.sprite);}
   }
   while(wi<world.length)addWorld(world[wi++]);
   this.children=ordered;try{return original.call(this,renderer);}finally{this.children=native;ground.parent=null;for(const s of visible)if(!s.ground)s.sprite.parent=null;}
  };
  binding={display,original,render};display.render=render;
 }
 function unitFor(current,userId){if(userId===current.userId)return current.unit;for(const user of current.session.userDataManager._userDataByRoomIndex.values())if(user.type===1&&Number(user.webID)===userId)return user.roomIndex;return null;}
 function ingest(events,serverTime){
  if(!Array.isArray(events))return;clockOffset=performance.now()-serverTime*1000;const current=actor();if(!current)return;
  for(const e of events){
   if(!WORLD_POWERS[e.power]||e.roomId!==current.room||!readyKeys.has(e.power))continue;
   const id='cast-'+e.id,existing=instances.get(id);
   if(existing){existing.ends=spellEnd(e,existing.started,existing.travelMs,clockOffset);if(existing.ends<=performance.now())stopInstance(id);continue;}
   if(seen.has(id)&&(!WORLD_POWERS[e.power].persistent||e.ends<=serverTime||e.userId===current.userId))continue;seen.set(id,performance.now());
   const replay=[1,2,3,7,10,11].includes(e.power)&&serverTime-e.started<2.5&&e.ends<=serverTime;
   if(e.power!==5&&e.ends<=serverTime&&!replay)continue;
   if(e.power===5&&serverTime-e.started>4)continue;
   const c=WORLD_POWERS[e.power],travelMs=e.combat?(e.combat.hitAt-e.started)*1000:0,lateFlight=c.attachment==='projectile'&&serverTime*1000-e.started*1000>=travelMs-100;
   const started=e.power===5||replay||lateFlight?performance.now():e.started*1000+clockOffset;
   const instance={...e,started,travelMs,ends:e.power===5?started+2500:replay||lateFlight?started+(c.attachment==='projectile'?travelMs+200:1500):e.ends*1000+clockOffset,targets:[...e.targets],unitTargets:[],phase:null};
   instance.ends=Math.max(instance.ends,spellEnd(e,started,travelMs,clockOffset));
   // Bots/avatars visible at the cast tile also receive the visual pulse.
   if(e.power===5)for(const u of current.session.userDataManager._userDataByRoomIndex.values()){
    if(u.type!==1&&u.type!==4)continue;const p=current.engine.getRoomObject(current.room,u.roomIndex,100)?.getLocation();
    if(p&&inTranquilityTile(p.x,p.y,e.x,e.y)){if(u.type===4)instance.unitTargets.push(u.roomIndex);else if(!instance.targets.includes(Number(u.webID)))instance.targets.push(Number(u.webID));}
   }
   if(isOwn(instance))for(const [oldId,old] of instances)if(old.power===e.power&&isOwn(old))stopInstance(oldId);
   instances.set(id,instance);if(isOwn(instance))state(e.power,'cast');
   if(c.attachment!=='projectile'&&performance.now()-started<players.get(c.effect).effect.duration_ms)play(c.sound);
   if(e.power===5)[...instance.targets,...instance.unitTargets].forEach(()=>play(c.sound,.12));
  }
  for(const [id,t] of seen)if(performance.now()-t>120000)seen.delete(id);
 }
 function synchronize(keys,profile={}){
  const desired=new Set(keys),current=actor();if(!current)return;
  for(const [id,i] of [...instances])if(isOwn(i)&&WORLD_POWERS[i.power].persistent&&!desired.has(i.power))stopInstance(id);
  if(desired.has(4)&&!activeKeys().includes(4))instances.set('own-4',{power:4,userId:current.userId,roomId:current.room,started:performance.now(),ends:Infinity,phase:null});
  for(const key of [9,6,8])if(readyKeys.has(key)&&desired.has(key)&&!activeKeys().includes(key)&&profile.powerExpires?.[key]>profile.serverTime){
   const end=profile.powerExpires[key],id='resume-'+key,total=WORLD_POWERS[key].duration+(WORLD_POWERS[key].state?players.get(WORLD_POWERS[key].effect).effect.duration_ms:0);
   instances.set(id,{power:key,userId:current.userId,roomId:current.room,started:performance.now()-(total-(end-profile.serverTime)*1000),ends:performance.now()+(end-profile.serverTime)*1000,phase:null});
  }
  for(const key of Object.keys(WORLD_POWERS))state(Number(key));
 }
 function paint(id,player,elapsed,direction,repeat){
  const gpu=gpuPlayers.get(String(player.effect.id));if(gpu?.frameAt(elapsed,direction,repeat))return paintGpu(id,gpu,elapsed,direction,repeat);
  const s=surface(id),f=player.directions[direction],frame=Math.floor((elapsed%player.effect.duration_ms)/player.effect.duration_ms*player.effect.frame_count),stamp=player.effect.id+':'+direction+':'+frame;
  if(s.stamp!==stamp){const [w,h]=player.effect.frame_size;if(s.canvas.width!==w||s.canvas.height!==h){s.canvas.width=w;s.canvas.height=h;s.texture.baseTexture.setRealSize(w,h);s.texture.frame=new s.texture.frame.constructor(0,0,w,h);}s.ctx.clearRect(0,0,w,h);s.ctx.imageSmoothingEnabled=false;player.draw(s.ctx,elapsed,{direction,x:f.anchor[0]*w,y:f.anchor[1]*h,scale:1,repeat});s.texture.baseTexture.update();s.stamp=stamp;}
  s.sprite.anchor.set(...f.anchor);return s;
 }
 function paintGpu(id,player,elapsed,direction,repeat){
  const texture=player.frameAt(elapsed,direction,repeat);if(!texture)return null;
  let s=surfaces.get(id);
  if(s&&!s.sharedTexture){erase(id);s=null;}
  if(!s){const sprite=new Sprite(texture);sprite.interactive=false;sprite.visible=false;sprite.name='hitty-spell-gpu-'+id;s={sprite,sharedTexture:true,unit:null,back:false,ground:false};surfaces.set(id,s);}
  if(s.sprite.texture!==texture)s.sprite.texture=texture;
  s.sprite.anchor.set(...player.directions[direction].anchor);return s;
 }
 function place(current,roomCanvas,geometry,unit,id,phase,elapsed,hand=null){
  const obj=current.engine.getRoomObject(current.room,unit,100),point=current.engine.getRoomObjectScreenLocation(current.room,unit,100,roomCanvas.id??1);if(!obj||!point)return;
  const dir8=((Math.round((obj.getDirection()?.x||0)/45)%8)+8)%8,dir=((Math.round(dir8/2)%4)+4)%4;
  const p=players.get(phase.id),s=paint(id,p,elapsed,dir,phase.repeat),f=p.directions[dir];s.unit=unit;s.ground=phase.attachment==='ground';s.back=phase.attachment==='hand'&&[0,1,7].includes(dir8);
  if(s.ground&&s.sprite.parent!==ground)ground.addChild(s.sprite);
  let x=(point.x-roomCanvas.screenOffsetX)/roomCanvas.scale,y=(point.y-roomCanvas.screenOffsetY)/roomCanvas.scale;
  if(phase.attachment==='head')y-=geometry.scale*1.18;
  if(phase.attachment==='body')y-=geometry.scale*.57;
  if(phase.attachment==='hand'){x+=hand?.x??HAND_ANCHORS[dir8][0]*geometry.scale;y+=hand?.y??HAND_ANCHORS[dir8][1]*geometry.scale;s.back=hand?.back??s.back;}
  s.sprite.scale.set(f.model_units_per_pixel*geometry.scale*(['ground','base','body'].includes(phase.attachment) ? .45 : .3)*(phase.visualScale||1));s.sprite.position.set(x,y);s.sprite.visible=true;
 }
 function area(current,roomCanvas,geometry,instance,elapsed){
  const p=players.get('tranquility_area'),gpu=gpuPlayers.get(String(p.effect.id)),sid='cast-'+instance.id+':area',s=gpu?paintGpu(sid,gpu,elapsed,0,false):surface(sid);if(!s)return;s.ground=true;if(s.sprite.parent!==ground)ground.addChild(s.sprite);
  const loc=current.object.getLocation(),center=new loc.constructor(instance.x,instance.y,0),origin=geometry.getScreenPoint(center);if(!origin)return;
  const relative=[[-1.5,-1.5],[1.5,-1.5],[1.5,1.5],[-1.5,1.5]].map(([dx,dy])=>{const q=geometry.getScreenPoint(new loc.constructor(center.x+dx,center.y+dy,center.z));return [q.x-origin.x,q.y-origin.y];});
  const minX=Math.min(...relative.map(p=>p[0])),minY=Math.min(...relative.map(p=>p[1])),width=Math.max(...relative.map(p=>p[0]))-minX,height=Math.max(...relative.map(p=>p[1]))-minY;
  const frame=Math.floor(elapsed/p.effect.duration_ms*p.effect.frame_count);if(!gpu&&s.stamp!==frame){s.ctx.clearRect(0,0,192,192);s.ctx.save();s.ctx.beginPath();relative.forEach(([x,y],i)=>s.ctx[i?'lineTo':'moveTo']((x-minX)/width*192,(y-minY)/height*192));s.ctx.closePath();s.ctx.clip();const f=p.directions[0];p.draw(s.ctx,elapsed,{direction:0,x:f.anchor[0]*192,y:f.anchor[1]*192,repeat:false});s.ctx.restore();s.texture.baseTexture.update();s.stamp=frame;}
  // Native geometry gives the exact projected footprint of the central tile + eight neighbours.
  const ownPoint=current.engine.getRoomObjectScreenLocation(current.room,current.unit,100,roomCanvas.id??1),ownOrigin=geometry.getScreenPoint(loc);
  s.sprite.anchor.set(-minX/width,-minY/height);s.sprite.scale.set(width/192,height/192);
  s.sprite.position.set((ownPoint.x-roomCanvas.screenOffsetX)/roomCanvas.scale+origin.x-ownOrigin.x,(ownPoint.y-roomCanvas.screenOffsetY)/roomCanvas.scale+origin.y-ownOrigin.y);s.sprite.visible=true;
 }
 function offense(current,canvas,geometry,i,id,phase,elapsed){
  const plan=i.combat;if(!plan)return;
  const p=players.get(phase.id),enemy=enemies.position(plan.targetEnemyId),target=(phase.attachment==='target-chest'||(phase.attachment==='projectile'&&plan.homing))?enemy:null,x=target?.x??plan.targetX,y=target?.y??plan.targetY;
  let point=worldPoint(current,canvas,geometry,x,y),direction=0;if(!point)return;
  if(phase.attachment==='projectile'){
   const travel=Math.max(1,i.travelMs),progress=Math.min(1,elapsed/travel);
   if(progress>=1){if(!i.impactPlayed){play(WORLD_POWERS[i.power].sound);i.impactPlayed=true;}impact(current,canvas,geometry,id+':impact',bossChest(point,geometry,target),target,plan.targetEnemyId,elapsed-travel,i.power===1?'#53deff':'#ddd8ff');return;}
   const start=worldPoint(current,canvas,geometry,i.x,i.y);if(!start)return;
   const dx=point.x-start.x,dy=point.y-start.y;direction=((Math.round(Math.atan2(dy,dx)/(Math.PI/2))+4)%4);
   if(!i.launchOffset){const unit=unitFor(current,i.userId),obj=unit===null?null:current.engine.getRoomObject(current.room,unit,100),tip=nativeWeaponTip(obj)||nativeHands(obj).find(h=>h.hand==='rh');i.launchOffset=tip?{x:tip.x,y:tip.y}:{x:0,y:-geometry.scale*.5};}start.x+=i.launchOffset.x;start.y+=i.launchOffset.y;point=bossChest(point,geometry,target);
   point={x:start.x+(point.x-start.x)*progress,y:start.y+(point.y-start.y)*progress,depth:start.depth+(point.depth-start.depth)*progress};
  }
  const s=paint(id+':combat',p,elapsed,direction,phase.repeat),f=p.directions[direction];if(!s)return;s.unit=null;s.world=phase.attachment!=='combat-area';s.ground=!s.world;s.depth=point.depth-.02;s.back=false;s.afterEnemyId=s.world&&target?.kind==='demonmonkey'?plan.targetEnemyId:null;
  if(s.ground){if(s.sprite.parent!==ground)ground.addChild(s.sprite);const radius=plan.radius+.5,loc=current.object.getLocation(),corners=[[-radius,-radius],[radius,-radius],[radius,radius],[-radius,radius]].map(([a,b])=>geometry.getScreenPoint(new loc.constructor(plan.targetX+a,plan.targetY+b,0)));const width=Math.max(...corners.map(q=>q.x))-Math.min(...corners.map(q=>q.x));s.sprite.scale.set(width/p.effect.frame_size[0]);}
  else{s.sprite.scale.set(f.model_units_per_pixel*geometry.scale*(phase.attachment==='projectile'?.25:.30)*bossHitScale(target));if(phase.attachment==='target-chest')point=bossChest(point,geometry,target);}
  s.sprite.position.set(point.x,point.y);s.sprite.visible=true;
  if(s.ground&&enemy?.kind==='demonmonkey'&&hitsBody(enemy,plan.targetX,plan.targetY,plan.radius)){
   const body=worldPoint(current,canvas,geometry,enemy.x,enemy.y);if(body)impact(current,canvas,geometry,id+':body-impact',bossChest(body,geometry,enemy),enemy,plan.targetEnemyId,elapsed%IMPACT_MS);
  }
 }
 function impact(current,canvas,geometry,id,point,target,enemyId,elapsed,color=null){
  const p=players.get(WORLD_POWERS[3].effect);if(!p||elapsed<0||elapsed>=IMPACT_MS)return;
  const s=paint(id,p,elapsed/IMPACT_MS*p.effect.duration_ms,0,false);if(!s)return;
  s.world=true;s.ground=false;s.unit=null;s.afterEnemyId=target?.kind==='demonmonkey'?enemyId:null;s.depth=point.depth-.03;
  s.sprite.scale.set(p.directions[0].model_units_per_pixel*geometry.scale*.4*bossHitScale(target));s.sprite.position.set(point.x,point.y);s.sprite.visible=true;
  if(color){
   const flare=surface(id+':flare'),ctx=flare.ctx,t=elapsed/IMPACT_MS;
   ctx.clearRect(0,0,192,192);ctx.globalAlpha=1-t;const glow=ctx.createRadialGradient(96,96,0,96,96,75);glow.addColorStop(0,'#ffffff');glow.addColorStop(.15,color);glow.addColorStop(1,'transparent');ctx.fillStyle=glow;ctx.fillRect(0,0,192,192);ctx.strokeStyle=color;ctx.lineWidth=4*(1-t)+1;ctx.beginPath();ctx.arc(96,96,12+70*t,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;flare.texture.baseTexture.update();
   flare.world=true;flare.ground=false;flare.unit=null;flare.depth=s.depth-.001;flare.afterEnemyId=s.afterEnemyId;flare.sprite.anchor.set(.5,.5);flare.sprite.scale.set(geometry.scale*.009*bossHitScale(target));flare.sprite.position.set(point.x,point.y);flare.sprite.visible=true;
  }
 }
 function ingestBoss(data){
  if(!Number.isFinite(data?.serverTime))return;
  const active=new Set();
  for(const c of data.bossCasts||[]){active.add(c.id);bossCasts.set(c.id,{...c,offset:performance.now()-data.serverTime*1000});}
  for(const [id,c] of bossCasts)if(!active.has(id)){bossCasts.delete(id);for(const sid of [...surfaces.keys()])if(sid.startsWith('boss-'+id+':'))erase(sid);}
 }
 function renderBoss(current,canvas,geometry,time){
  for(const [id,c] of bossCasts){
   if(c.roomId!==current.room)continue;const now=(time-c.offset)/1000,phase=castPhase(c,now);if(!phase)continue;
   const point=worldPoint(current,canvas,geometry,c.x,c.y),boss=enemies.position(c.enemyId);if(!point||!boss)continue;
   if(c.kind==='fan'){
    const points=fanPoints(c).map(([x,y])=>worldPoint(current,canvas,geometry,x,y));if(points.some(p=>!p))continue;
    const minX=Math.min(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),width=Math.max(1,Math.max(...points.map(p=>p.x))-minX),height=Math.max(1,Math.max(...points.map(p=>p.y))-minY);
    const s=surface('boss-'+id+':fan'),ctx=s.ctx,progress=Math.max(0,Math.min(1,(now-c.started)/(c.hits-c.started)));
    ctx.clearRect(0,0,192,192);ctx.beginPath();points.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](4+(p.x-minX)/width*184,4+(p.y-minY)/height*184));ctx.closePath();
    ctx.fillStyle=phase==='impact'?'rgba(255,83,15,.06)':'rgba(255,62,25,'+(.12+.2*progress)+')';ctx.fill();ctx.strokeStyle='#ffba48';ctx.lineWidth=2;ctx.stroke();
    s.texture.baseTexture.update();s.ground=true;s.world=false;s.afterEnemyId=null;s.sprite.anchor.set(0,0);s.sprite.scale.set(width/184,height/184);s.sprite.position.set(minX-width*4/184,minY-height*4/184);if(s.sprite.parent!==ground)ground.addChild(s.sprite);s.sprite.visible=true;
    if(phase==='impact'){
     const fire=surface('boss-'+id+':fan-fire',512),bounds=drawFanFire(fire.ctx,c,now-c.hits,(x,y)=>worldPoint(current,canvas,geometry,x,y),geometry.scale,players.get('dungeon-fire'));
     if(bounds){fire.texture.baseTexture.update();fire.ground=true;fire.world=false;fire.afterEnemyId=null;fire.sprite.anchor.set(0,0);fire.sprite.scale.set(bounds.width/512,bounds.height/512);fire.sprite.position.set(bounds.left,bounds.top);if(fire.sprite.parent!==ground)ground.addChild(fire.sprite);fire.sprite.visible=true;}
    }
    continue;
   }
   if(phase!=='impact'){
    const s=surface('boss-'+id+':warning'),ctx=s.ctx,progress=Math.max(0,Math.min(1,(now-c.started)/(c.hits-c.started))),pulse=.65+.35*Math.sin(time/90);
    if(c.kind==='summon')drawSummonWarning(ctx,progress);
    else{
     ctx.clearRect(0,0,192,192);ctx.beginPath();ctx.moveTo(96,51);ctx.lineTo(186,96);ctx.lineTo(96,141);ctx.lineTo(6,96);ctx.closePath();ctx.fillStyle='rgba(255,62,25,'+(.12+.1*progress)+')';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='rgba(255,184,56,'+pulse+')';ctx.stroke();
     ctx.beginPath();ctx.ellipse(96,96,12+74*progress,6+37*progress,0,0,Math.PI*2);ctx.strokeStyle='#ff6939';ctx.lineWidth=2;ctx.stroke();
    }
    s.texture.baseTexture.update();s.sprite.anchor.set(.5,.5);
    s.ground=true;s.world=false;s.afterEnemyId=null;if(s.sprite.parent!==ground)ground.addChild(s.sprite);
    const edge=worldPoint(current,canvas,geometry,c.x+c.radius+.5,c.y-c.radius-.5),width=Math.abs(edge.x-point.x)*2;s.sprite.scale.set(width/180);s.sprite.position.set(point.x,point.y);s.sprite.visible=true;
   }
   if(phase==='flight'&&['ember','spit'].includes(c.kind)){
    const from=worldPoint(current,canvas,geometry,c.fromX,c.fromY);if(!from)continue;const start=bossChest(from,geometry,boss),t=Math.max(0,Math.min(1,(now-c.launches)/(c.hits-c.launches))),p=players.get('dungeon-fire');if(!p)continue;
    const direction=((Math.round(Math.atan2(point.y-start.y,point.x-start.x)/(Math.PI/2))+4)%4),s=paint('boss-'+id+':missile',p,(now-c.launches)*1000,direction,true);
    s.world=true;s.ground=false;s.afterEnemyId=c.enemyId;s.depth=point.depth-.03;s.sprite.scale.set(p.directions[direction].model_units_per_pixel*geometry.scale*.75);s.sprite.position.set(start.x+(point.x-start.x)*t,start.y+(point.y-start.y)*t);s.sprite.visible=true;
   }
   if(phase==='impact'){
    const elapsed=(now-c.hits)*1000;
    impact(current,canvas,geometry,'boss-'+id+':impact',point,null,null,elapsed);
    const s=surfaces.get('boss-'+id+':impact');if(s){s.afterEnemyId=c.enemyId;s.sprite.scale.set(s.sprite.scale.x*(c.kind==='slam'?12:c.kind==='spit'||c.kind==='claw'?1.4:5));}
   }
  }
 }
 function render(time){
  if(disposed)return;const current=actor();if(!current){stopAll();return;}
  for(const s of surfaces.values())s.sprite.visible=false;
  const roomCanvas=current.engine.getRoomInstanceRenderingCanvas(current.room)||current.engine.getRoomInstanceRenderingCanvas(current.room,1),geometry=current.engine.getRoomInstanceGeometry(current.room,roomCanvas?.id??1);if(!roomCanvas?.display||!geometry){unbind();return;}
  enemies.render(current,roomCanvas,geometry,time);
  renderBoss(current,roomCanvas,geometry,time);
  numbers.render(time,event=>{
   if(!/^hitty_(stream|dungeon)_/.test(current.engine.getRoomInstanceModelName(current.room)||''))return null;
   if(event.enemyId){const e=enemies.position(event.enemyId);if(!e)return null;const p=worldPoint(current,roomCanvas,geometry,e.x,e.y);return p?{x:p.x*roomCanvas.scale+roomCanvas.screenOffsetX,y:(p.y-geometry.scale*(e.kind==='demonmonkey'?11:e.kind==='gnome'?2.0:1.7))*roomCanvas.scale+roomCanvas.screenOffsetY}:null;}
   const unit=unitFor(current,event.userId),p=unit===null?null:current.engine.getRoomObjectScreenLocation(current.room,unit,100,roomCanvas.id??1);return p?{x:p.x,y:p.y-geometry.scale*roomCanvas.scale*1.3}:null;
  });
  for(const [id,i] of [...instances]){
   if(i.roomId!==current.room||time>=i.ends){stopInstance(id);continue;}
   const c=WORLD_POWERS[i.power],elapsed=time-i.started,phase=phaseAt(c,elapsed,players);if(!phase){stopInstance(id);continue;}
   if(!i.swingPlayed){i.swingPlayed=true;const unit=unitFor(current,i.userId),obj=unit===null?null:current.engine.getRoomObject(current.room,unit,100);if(obj&&elapsed<1500)swingWeapon(obj,geometry,time);}
   if(i.phase!==phase.phase){i.phase=phase.phase;if(phase.phase==='state')play(c.stateSound);if(isOwn(i))state(i.power,phase.phase);}
   if(i.power===11){const unit=unitFor(current,i.userId);if(unit!==null)place(current,roomCanvas,geometry,unit,id+':melee',phase,phase.elapsed);if(i.combat){const target=enemies.position(i.combat.targetEnemyId),point=target&&worldPoint(current,roomCanvas,geometry,target.x,target.y);if(point)impact(current,roomCanvas,geometry,id+':melee-impact',bossChest(point,geometry,target),target,i.combat.targetEnemyId,elapsed);}}
   else if(i.combat)offense(current,roomCanvas,geometry,i,id,phase,elapsed);
   else if(i.power===5){area(current,roomCanvas,geometry,i,elapsed);for(const uid of i.targets){const unit=unitFor(current,uid);if(unit!==null)place(current,roomCanvas,geometry,unit,id+':impact-'+uid,{id:c.impact,repeat:false,attachment:'base'},elapsed);}for(const unit of i.unitTargets)place(current,roomCanvas,geometry,unit,id+':bot-'+unit,{id:c.impact,repeat:false,attachment:'base'},elapsed);}
   else{const unit=unitFor(current,i.userId);if(unit!==null){
    if(phase.attachment==='hand'){
     const obj=current.engine.getRoomObject(current.room,unit,100),dir8=((Math.round((obj.getDirection()?.x||0)/45)%8)+8)%8;
     const resolved=nativeHands(obj),fallback=HAND_ANCHORS[dir8];
     for(const [index,name] of ['rh','lh'].entries()){
      const hand=resolved.find(h=>h.hand===name)||{x:fallback[0]*geometry.scale*(index?-1:1),y:fallback[1]*geometry.scale,back:index?[2,3,4].includes(dir8):[0,1,7].includes(dir8)};
      place(current,roomCanvas,geometry,unit,id+':'+name,phase,phase.elapsed,hand);
     }
    }else place(current,roomCanvas,geometry,unit,id+':main',{...phase,visualScale:c.visualScale},phase.elapsed);
   }}
  }
  if(instances.size||enemies.surfaces().some(s=>s.sprite.visible))bind(roomCanvas);else unbind();
 }
 function dispose(){disposed=true;stopAll();enemies.dispose();numbers.dispose();for(const id of [...surfaces.keys()])erase(id);for(const lease of gpuLeases)lease.release();gpuLeases.length=0;gpuPlayers.clear();ground.destroy({children:true});soundBank.dispose();players.clear();sounds.clear();seen.clear();}
 function buffs(time=performance.now()){return [...instances.values()].filter(i=>isOwn(i)&&WORLD_POWERS[i.power].timed).map(i=>({power:i.power,duration:WORLD_POWERS[i.power].duration,remaining:Math.max(0,Math.min(WORLD_POWERS[i.power].duration,i.ends-time))})).filter(b=>b.remaining>0);}
 return {position:()=>actor()?.object.getLocation(),ready,render,dispose,synchronize,activeKeys,ingest,ingestCombat:data=>{enemies.ingest(data);numbers.ingest(data);ingestBoss(data);},boss:()=>enemies.boss(),engaged:()=>enemies.engaged(),faceAttack(aim){const a=actor(),target=stationaryAttackTarget(a?.object,aim);if(target)a.engine.connection.send(new AvatarLookToComposer(...target));},aim:()=>enemies.aim(),target:()=>enemies.target(),enemyPosition:id=>enemies.enemy(id),stopAll,buffs,isReady:key=>readyKeys.has(key),available:()=>{const a=actor();return !!a&&/^hitty_(stream|dungeon)_/.test(a.engine.getRoomInstanceModelName(a.room)||'');}};
}
