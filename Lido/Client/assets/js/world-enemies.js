import {WowVfxPlayer} from './wow-vfx-player.js?v=2';
import {prepareEnemyFrames} from './world-enemy-frames.js?v=7';
import {h as Sprite} from '../nitro-renderer.edf40803.js';
import {T as Texture} from '../vendor.1856757d.js';
import {createEnemyMotion} from './world-enemy-motion.js?v=2';
import {projectScenePoint} from './world-scene-point.js?v=1';
export function worldPoint(current,canvas,geometry,x,y,z=0){
 const loc=current.object.getLocation();
 return projectScenePoint(canvas,geometry,new loc.constructor(x,y,z));
}
export function unprojectTile(current,canvas,geometry,x,y){
 const loc=current.object.getLocation(),o=worldPoint(current,canvas,geometry,loc.x,loc.y),a=worldPoint(current,canvas,geometry,loc.x+1,loc.y),b=worldPoint(current,canvas,geometry,loc.x,loc.y+1);if(!o||!a||!b)return null;
 const dx=(x-canvas.screenOffsetX)/canvas.scale-o.x,dy=(y-canvas.screenOffsetY)/canvas.scale-o.y,ax=a.x-o.x,ay=a.y-o.y,bx=b.x-o.x,by=b.y-o.y,det=ax*by-ay*bx;if(Math.abs(det)<.001)return null;
 return [Math.round(loc.x+(dx*by-dy*bx)/det),Math.round(loc.y+(dy*ax-dx*ay)/det)];
}
export function enemyPosition(e,serverTime){const duration=e.moveDuration||.65,progress=e.health>0?Math.max(0,Math.min(1,(serverTime-(e.moveStarted||0))/duration)):1;return {x:(e.fromX??e.x)+(e.x-(e.fromX??e.x))*progress,y:(e.fromY??e.y)+(e.y-(e.fromY??e.y))*progress,kind:e.kind};}
export function createWorldEnemies(nitro){
 const rows=new Map(),players=new Map(),seenHits=new Map(),loading=new Map(),lastUsed=new Map();let offset=0,disposed=false,scene=null,cursor=null,hoveredId=null,lastServerTime=-Infinity,engaged=false;
 const labels=document.createElement('div');labels.className='hitty-enemy-labels';document.body.append(labels);
 const style=document.createElement('style');style.textContent=`.hitty-enemy-labels{position:fixed;inset:0;pointer-events:none;z-index:4}.hitty-enemy-label{position:absolute;transform:translate(-50%,-100%);width:156px;text-align:center;pointer-events:none;color:#fff;font:12px/1.4 HittyEquipment,Ubuntu,Arial;text-shadow:1px 1px #16222b,-1px -1px #16222b,1px -1px #16222b,-1px 1px #16222b}.hitty-enemy-label strong{display:block;font-weight:600;color:#ffe4b2;white-space:nowrap}.hitty-enemy-label small{font:10px/1.4 Ubuntu,Arial}.hitty-enemy-hp{width:78px;height:7px;margin:2px auto 0;border:1px solid #17222b;border-radius:3px;background:#391f27;box-shadow:0 1px #0008;overflow:hidden}.hitty-enemy-label.is-boss{width:340px;padding:8px;background:#141d28ee;border:1px solid #b7884a;border-radius:6px}.hitty-enemy-label.is-boss .hitty-enemy-hp{width:300px;height:10px}.hitty-enemy-hp i{display:block;height:100%;background:linear-gradient(#ed977c,#c9473e);border-top:1px solid #ffc6a0;transition:width .12s linear}`;document.head.append(style);
 const variants=new Map();
 const ready=fetch('/assets/habbo-enemies/library.json?v=2').then(r=>r.json()).then(data=>data.variants.forEach(v=>variants.set(v.species+':'+v.variant,v)));
 function prepare(e){const key=(e.kind==='demonling'?'demonmonkey':e.kind)+':'+e.variant;lastUsed.set(key,performance.now());if(loading.has(key)||!variants.has(key))return;loading.set(key,true);const v=variants.get(key);Promise.all(['idle','walk','attack','death'].map(async clip=>{try{const player=await WowVfxPlayer.load('/assets/habbo-enemies/'+v.clips[clip]+'?v=1');if(disposed)return;players.set(key+':'+clip,player);const gpu=await prepareEnemyFrames(player,nitro()?.application?.renderer);if(disposed)gpu.dispose();else player.gpu=gpu;}catch(error){console.error('No se pudo preparar mascota enemiga',error);}})).then(()=>loading.set(key,false));}

 function makeSurface(name){const canvas=document.createElement('canvas');canvas.width=canvas.height=192;const texture=Texture.from(canvas),sprite=new Sprite(texture);sprite.name=name;sprite.interactive=false;sprite.visible=false;return {canvas,ctx:canvas.getContext('2d'),texture,sprite,stamp:'',depth:0,world:true};}
 function destroy(row){row.sprite.parent=null;row.sprite.destroy({texture:false,baseTexture:false});row.texture.destroy(true);row.label?.remove();}
 function remove(id){const r=rows.get(id);if(r)destroy(r);rows.delete(id);}
 function ingest(data){
  if(!data||disposed||!Number.isFinite(data.serverTime)||data.serverTime<lastServerTime)return;
  const received=performance.now(),candidateOffset=received-data.serverTime*1000;
  offset=lastServerTime===-Infinity?candidateOffset:Math.min(offset,candidateOffset);
  lastServerTime=data.serverTime;engaged=data.engaged===true;const ids=new Set();
  for(const enemy of data.enemies||[]){
   if(!['gnome','monsterplant','demonmonkey','demonling'].includes(enemy.kind))continue;ids.add(enemy.id);let row=rows.get(enemy.id);
   if(!row){row=makeSurface('hitty-enemy-'+enemy.id);row.floats=[];row.label=document.createElement('div');row.label.hidden=true;row.label.className='hitty-enemy-label';row.label.innerHTML='<strong></strong><div class="hitty-enemy-hp"><i></i></div><small></small>';row.name=row.label.querySelector('strong');row.hp=row.label.querySelector('i');row.amount=row.label.querySelector('small');labels.append(row.label);rows.set(enemy.id,row);}
   const old=row.enemy;
   row.motion??=createEnemyMotion();row.motion.ingest(enemy,(received-offset)/1000,received);
   if(enemy.lastAttack>0&&enemy.lastAttack!==old?.lastAttack&&data.serverTime-enemy.lastAttack<2.5)row.attackStart=performance.now();row.enemy=enemy;row.label.classList.toggle('is-boss',enemy.kind==='demonmonkey');
   if(enemy.kind!==old?.kind||enemy.level!==old?.level)row.name.textContent=(enemy.kind==='demonmonkey'?'Mono diabólico':enemy.kind==='demonling'?'Cría diabólica':enemy.kind==='gnome'?'Gnomo':'Monster Plant')+' · '+enemy.level;
   if(enemy.health!==old?.health||enemy.maxHealth!==old?.maxHealth){row.hp.style.width=100*enemy.health/enemy.maxHealth+'%';row.amount.textContent=enemy.kind==='demonmonkey'&&enemy.health<=0?'Jefe derrotado':enemy.health.toLocaleString('es-PE')+' / '+enemy.maxHealth.toLocaleString('es-PE');}
  }
  for(const id of rows.keys())if(!ids.has(id))remove(id);
  // Combat numbers use a separate screen overlay so sprites and labels cannot cover them.
  for(const [id,time] of seenHits)if(performance.now()-time>6000)seenHits.delete(id);
 }
 function render(current,canvas,geometry,time){
  scene={current,canvas,geometry};const outdoor=/^hitty_(stream|dungeon)_/.test(current.engine.getRoomInstanceModelName(current.room)||''),nameplates=[];
  const showLabel=(row,show)=>{if(row.label.hidden===show)row.label.hidden=!show;};
  for(const row of rows.values()){
   const e=row.enemy,s=row.sprite;if(e.kind==='demonmonkey')row.label.style.transform='translate('+innerWidth/2+'px,76px) translate(-50%,-100%)';s.visible=false;if(!outdoor||disposed||e.roomId!==undefined&&e.roomId!==current.room){showLabel(row,false);continue;}
   const dead=e.health<=0,motion=row.motion.sample(time),walking=!dead&&motion.moving,attackElapsed=row.attackStart===undefined?Infinity:time-row.attackStart,key=(e.kind==='demonling'?'demonmonkey':e.kind)+':'+e.variant,attackPlayer=players.get(key+':attack');
   const clip=dead?'death':attackElapsed>=0&&attackElapsed<(attackPlayer?.effect.duration_ms||0)?'attack':walking?'walk':'idle',player=players.get(key+':'+clip)||players.get(key+':idle');
   const elapsed=dead?Math.max(0,time-(e.diedAt*1000+offset)):clip==='attack'?attackElapsed:walking?motion.walkTime/((e.moveDuration||.65)*1000)*(player?.effect.duration_ms||650):time;if(dead&&elapsed>=(player?.effect.duration_ms||1000)){showLabel(row,e.kind==='demonmonkey');continue;}
   const {x,y}=motion;
   const point=worldPoint(current,canvas,geometry,x,y);if(!point){showLabel(row,false);continue;}const scale=geometry.scale/64*(e.scale||1);
   const screenX=point.x*canvas.scale+canvas.screenOffsetX,screenY=point.y*canvas.scale+canvas.screenOffsetY;if(screenX<-180||screenX>innerWidth+180||screenY<-(250*(e.scale||1))||screenY>innerHeight+100*(e.scale||1)){showLabel(row,false);continue;}prepare(e);if(!player){showLabel(row,false);continue;}
   const d=e.direction%8,f=player.directions[d],[w,h]=player.effect.frame_size;if(row.canvas.width!==w||row.canvas.height!==h){row.canvas.width=w;row.canvas.height=h;row.texture.baseTexture.setRealSize(w,h);row.texture.frame.width=w;row.texture.frame.height=h;row.texture.updateUvs();row.stamp='';}
   row.floats=row.floats.filter(hit=>time-hit.started<1300);const flash=time-(e.lastHit*1000+offset)<150,frame=Math.floor((elapsed%player.effect.duration_ms)/player.effect.duration_ms*player.effect.frame_count),stamp=[clip,d,frame,flash,row.floats.map(hit=>hit.id+':'+Math.floor((time-hit.started)/80)).join(',')].join(':');
   const cached=player.gpu?.frameAt(elapsed,d,!dead&&clip!=='attack');row.hitAlpha=cached?.alpha;
   if(cached){s.texture=flash?cached.flashTexture:cached.texture;row.stamp=stamp;row.cached=true;}
   else if(row.cached||row.stamp!==stamp){row.cached=false;s.texture=row.texture;const ctx=row.ctx;ctx.clearRect(0,0,w,h);ctx.imageSmoothingEnabled=false;player.draw(ctx,elapsed,{direction:d,x:f.anchor[0]*w,y:f.anchor[1]*h,repeat:!dead&&clip!=='attack'});
    if(flash){ctx.globalCompositeOperation='source-atop';ctx.fillStyle='#ff463455';ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';}
    row.texture.baseTexture.update();row.stamp=stamp;
   }
   s.anchor.set(...f.anchor);s.scale.set(scale);s.position.set(point.x,point.y);s.visible=true;row.depth=point.depth;
   if(e.kind==='demonmonkey'){showLabel(row,true);row.label.style.transform='translate('+innerWidth/2+'px,76px) translate(-50%,-100%)';continue;}
   const shown=!dead&&screenX>=80&&screenX<=innerWidth-80&&screenY>=40&&screenY<=innerHeight;showLabel(row,shown);if(shown)nameplates.push({row,x:screenX,y:screenY-(e.kind==='demonmonkey'?70:e.kind==='gnome'?75:56)*scale*canvas.scale});
  }
  const placed=[];for(const plate of nameplates){let y=plate.y;for(let pass=0;pass<nameplates.length;pass++){const overlap=placed.find(p=>Math.abs(p.x-plate.x)<156&&Math.abs(p.y-y)<42);if(!overlap)break;y=overlap.y-46;}const transform='translate('+plate.x+'px,'+y+'px) translate(-50%,-100%)';if(plate.row.lastTransform!==transform){plate.row.label.style.transform=transform;plate.row.lastTransform=transform;}placed.push({x:plate.x,y});}
  // Release decoded animation sheets after leaving the camera, rather than retaining every colour forever.
  for(const [key,last] of lastUsed)if(!loading.get(key)&&time-last>15000){for(const clip of ['idle','walk','attack','death']){players.get(key+':'+clip)?.gpu?.dispose();players.delete(key+':'+clip);}loading.delete(key);lastUsed.delete(key);}

 }
 function pointer(e){if(e.target!==nitro()?.application?.renderer?.view)return;cursor={x:e.clientX,y:e.clientY};}
 function aim(){
  hoveredId=null;
  if(!scene)return null;const {current,canvas,geometry}=scene,view=nitro()?.application?.renderer?.view;if(!view)return null;const rect=view.getBoundingClientRect(),renderer=nitro().application.renderer,px=cursor?.x??rect.left+rect.width/2,py=cursor?.y??rect.top+rect.height/2,x=(px-rect.left)*renderer.screen.width/rect.width,y=(py-rect.top)*renderer.screen.height/rect.height;
  for(const row of [...rows.values()].filter(r=>r.sprite.visible&&r.enemy.health>0).sort((a,b)=>a.depth-b.depth)){const p=row.sprite.worldTransform.applyInverse({x,y}),xx=Math.floor(p.x+row.sprite.anchor.x*row.canvas.width),yy=Math.floor(p.y+row.sprite.anchor.y*row.canvas.height);if(xx>=0&&yy>=0&&xx<row.canvas.width&&yy<row.canvas.height&&(row.hitAlpha?row.hitAlpha[yy*row.canvas.width+xx]:row.ctx.getImageData(xx,yy,1,1).data[3])){hoveredId=row.enemy.id;const own=current.object.getLocation(),r=row.enemy.radius||0;return [Math.max(row.enemy.x-r,Math.min(row.enemy.x+r,Math.round(own.x))),Math.max(row.enemy.y-r,Math.min(row.enemy.y+r,Math.round(own.y)))];}}
  return unprojectTile(current,canvas,geometry,x,y);
 }
 window.addEventListener('pointermove',pointer,true);window.addEventListener('pointerdown',pointer,true);
 function stop(){for(const id of [...rows.keys()])remove(id);seenHits.clear();scene=null;}
 return {ready,ingest,render,stop,aim,target:()=>hoveredId,engaged:()=>engaged,boss:()=>[...rows.values()].find(r=>r.enemy.kind==='demonmonkey')?.enemy,surfaces:()=>[...rows.values()],enemy:id=>rows.get(id)?.enemy,position:id=>{const row=rows.get(id);return row?{...row.motion.sample(performance.now()),kind:row.enemy.kind,radius:row.enemy.radius||0,scale:row.enemy.scale||1}:null;},dispose(){disposed=true;stop();for(const p of players.values())p.gpu?.dispose();players.clear();labels.remove();style.remove();window.removeEventListener('pointermove',pointer,true);window.removeEventListener('pointerdown',pointer,true);}};
}
