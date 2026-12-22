import {SnowRenderer,loadSnowAssets,snowImage} from './snowstorm-renderer.js?v=19';
import {SNOW_ARENAS as ARENAS,snowRoulette,snowCarousel,loadSnowThumbnails} from './snowstorm-roulette.js?v=2';
import {snowAmmoState,drawSnowAmmo} from './snowstorm-ammo.js?v=1';
import {N as Nitro} from '../nitro-renderer.edf40803.js';
import {gameCanvasPoint,presentMobileGame} from './mobile-game-presentation.js?v=1';

const ROOT='/assets/snowstorm/';
let mounted=false;
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function mountSnowStorm(getClient){
 if(mounted)return;mounted=true;
 const style=document.createElement('link');style.rel='stylesheet';style.href='/assets/css/snowstorm.css?v=14';document.head.append(style);
 const opener=document.createElement('button');
 const heads=new Map(),headPending=new Set(),portraitCache=new Map(),neckReferences=new Map(),neckPending=new Set();
 let shell=null,view='lobby',state=null,renderer=null,assets=null,busy=false,closed=false,sequence=0,raf=0,lastUi=0,resultsShown=false,soundEnabled=true,lastSound=new Map(),pointer=null,generation=0,stageKey='',thumbnails=null,rouletteLast=0,roulettePeek=null,lastPortraits=0,emptyAmmoUntil=0;
 let client=null,unsubscribe=null;
 let endPresentation=null;
 const commands=[],touch=matchMedia('(pointer: coarse)');let lastDraw=0;
 const observer=new ResizeObserver(()=>renderer?.resize());
 function alphaBounds(image){
  const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let left=canvas.width,top=canvas.height,right=-1,bottom=-1;
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(pixels[(y*canvas.width+x)*4+3]>0){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
  return {canvas,left,top,right,bottom};
 }
 function neckReference(direction){
  if(neckReferences.has(direction))return neckReferences.get(direction);if(neckPending.has(direction))return null;
  const manager=Nitro.instance?.avatar;if(!manager?.isReady)return null;neckPending.add(direction);let avatar;
  try{
   avatar=manager.createAvatarImage('hd-180-1','h',null,{disposed:false,resetFigure:()=>neckPending.delete(direction)});
   if(!avatar||avatar.isPlaceholder()){neckPending.delete(direction);avatar?.dispose();return null;}
   avatar.setDirection('full',direction);avatar.setDirection('head',direction);const image=avatar.getCroppedImage('head');
   const finish=()=>{const b=alphaBounds(image);if(b.right>=b.left)neckReferences.set(direction,{x:(b.left+b.right+1)/2,y:b.bottom+1});neckPending.delete(direction);};
   if(image?.src){image.onerror=()=>neckPending.delete(direction);if(image.complete)finish();else image.onload=finish;}else neckPending.delete(direction);
   avatar.dispose();return neckReferences.get(direction)||null;
  }catch(error){avatar?.dispose();neckPending.delete(direction);return null;}
 }
 function head(figure,direction){
  const key=figure+':'+direction;if(heads.has(key))return heads.get(key);if(headPending.has(key))return null;
  const manager=Nitro.instance?.avatar;if(!manager?.isReady)return null;headPending.add(key);
  let avatar;
  try{
   avatar=manager.createAvatarImage(figure,'h',null,{disposed:false,resetFigure:()=>headPending.delete(key)});
   if(!avatar||avatar.isPlaceholder()){headPending.delete(key);avatar?.dispose();return null;}
   avatar.setDirection('full',direction);avatar.setDirection('head',direction);const image=avatar.getCroppedImage('head');
   if(image?.src){
    const trim=()=>{
     const neck=neckReference(direction),{canvas,left,top,right,bottom}=alphaBounds(image);
     if(neck&&right>=left){const crop=document.createElement('canvas');crop.width=right-left+1;crop.height=bottom-top+1;crop.getContext('2d').drawImage(canvas,left,top,crop.width,crop.height,0,0,crop.width,crop.height);const result=new Image();result.snowNeck={x:(neck.x-left)/2,y:(neck.y-top)/2};result.src=crop.toDataURL();heads.set(key,result);}
     headPending.delete(key);
    };
    image.onerror=()=>headPending.delete(key);if(image.complete)trim();else image.onload=trim;
   }else headPending.delete(key);
   avatar.dispose();return heads.get(key)||null;
  }catch(error){avatar?.dispose();headPending.delete(key);return null;}
 }
 function sound(kind){
  if(!soundEnabled||!assets)return;
  const now=performance.now();if(now-(lastSound.get(kind)||0)<140)return;lastSound.set(kind,now);
  const file=assets.sounds.find(s=>s.includes('_'+kind+'.'));if(file){const audio=new Audio(ROOT+file);audio.volume=.3;audio.play().catch(()=>{});}
 }
 function showError(message){const node=shell?.querySelector('.snow-status');if(node)node.textContent=message;}
 const own=()=>state?.room?.players.find(p=>String(p.id)===String(state.me));
 const clock=()=>state?state.now+Math.min(1,(performance.now()-(state.received||performance.now()))/1000):0;
 function stopCanvas(){observer.disconnect();renderer=null;emptyAmmoUntil=0;roulettePeek=null;rouletteLast=0;pointer=null;commands.length=0;}
 function accept(data){
  if(data.room&&!data.room.map&&state?.room?.arena===data.room.arena)data.room.map=state.room.map;
  const oldMe=own(),me=data.room?.players.find(p=>String(p.id)===String(data.me));
  sequence=Math.max(sequence,me?.seq||0);
  if(oldMe&&me){if(me.ammo>oldMe.ammo)sound('get_snowball');if(me.lastHit>oldMe.lastHit)sound('hit1');if(me.lastThrow>oldMe.lastThrow)sound('throw');}
  data.received=performance.now();state=data;
  const stage=!data.room?'lobby':({waiting:'matching',preparing:'prepare',countdown:'game',playing:'game',ended:'results'}[data.room.status]||'lobby');
  const key=stage+':'+(data.room?.id||'');
  if(stageKey!==key&&!(stage==='lobby'&&view==='ranking')){stopCanvas();stageKey=key;if(stage==='lobby')showLobby();else if(stage==='matching')showMatching();else if(stage==='prepare')showPrepare();else if(stage==='results')showResults();else showGame();}
  renderer?.accept(data);if(view==='ranking'){const node=shell?.querySelector('[data-ranking-body]');if(node)node.innerHTML=state.leaders.length?table(state.leaders,true):'<p>Todavía no hay partidas multijugador terminadas.</p>';}updateStage();
 }
 async function transact(action,params={}){
  if(busy||!shell)return false;busy=true;const token=generation;
  try{const seq=++sequence;renderer?.tagIntent(action,params._visual,seq);const data=await client.request(action,{...params,seq});if(closed||token!==generation)return false;accept(data);showError('');return true;}
  catch(error){if(token===generation){renderer?.cancelIntent(params._visual);showError(error.message);}return false;}
  finally{if(token===generation){busy=false;if(commands.length)queueMicrotask(()=>{const next=takeCommand();if(next)stageAction(next.action,next.params);});}}
 }
 function takeCommand(){
  while(commands.length){const next=commands.shift();if(!['move','throw','make'].includes(next.action)||performance.now()-next.at<(next.action==='move'?2000:750))return next;renderer?.cancelIntent(next.params._visual);}
  return null;
 }
 function stageAction(action,params={}){
  if(!shell)return;
  if(busy){
   if(['move','throw','make'].includes(action))for(let i=commands.length-1;i>=0;i--)if(commands[i].action==='move'){renderer?.cancelIntent(commands[i].params._visual);commands.splice(i,1);}
   const next={action,params,at:performance.now()};if(commands.length<6)commands.push(next);else renderer?.cancelIntent(params._visual);
   return;
  }
  void transact(action,params);
 }
 const title=()=>'<header class="snow-title"><span>¡Juegos!</span><button class="snow-close" aria-label="Cerrar SnowStorm"></button></header>';
 const logo=()=>`<img class="snow-logo" src="${ROOT}snowstorm_logo.png" alt="SnowStorm">`;
 function showLobby(){
  view='lobby';stageKey='lobby:';
  shell.innerHTML=`<section class="snow-lobby" role="dialog" aria-modal="true" aria-label="SnowStorm">${title()}<div class="snow-intro">${logo()}<h2 class="snow-outline">¿Alcanzar o ser alcanzado?</h2><p>¡Enfréntate a otros Habbos en unas<br>épicas batallas de bolas de nieve!</p><img class="snow-teaser" src="${ROOT}quick_play_teaser.png" alt="Batalla de bolas de nieve"><div class="snow-links"><button data-ranking>Clasificación</button></div></div><div class="snow-lobby-bottom"><div class="snow-buttons"><button class="snow-play" data-join>¡Jugar ahora!</button><button class="snow-play snow-bots" data-practice>Jugar con bots</button></div><div class="snow-status" role="status"></div><div data-details></div></div></section>`;
  shell.querySelector('.snow-close').onclick=close;
  shell.querySelector('[data-join]').onclick=()=>join('join');shell.querySelector('[data-practice]').onclick=()=>join('practice');
  shell.querySelector('[data-ranking]').onclick=showRanking;
 }
 function showRanking(){
  view='ranking';
  shell.innerHTML=`<section class="snow-lobby snow-ranking" role="dialog" aria-modal="true" aria-label="Clasificación de SnowStorm">${title()}${logo()}<h2 class="snow-outline">Clasificación</h2><div class="snow-ranking-body" data-ranking-body></div><div class="snow-lobby-bottom"><button class="snow-link" data-back>‹ Volver a SnowStorm</button><div class="snow-status" role="status"></div></div></section>`;
  shell.querySelector('.snow-close').onclick=close;shell.querySelector('[data-back]').onclick=showLobby;
  const paint=()=>{const node=shell?.querySelector('[data-ranking-body]');if(node)node.innerHTML=state?.leaders?.length?table(state.leaders,true):'<p>Todavía no hay partidas multijugador terminadas.</p>';};
  paint();transact('state').then(paint);

 }
 function table(players,ranking=false){return `<table class="snow-table"><thead><tr><th>Habbo</th><th>Puntos</th><th>${ranking?'Partidas':'Impactos'}</th>${ranking?'':'<th>K.O.s</th>'}</tr></thead><tbody>${players.slice().sort((a,b)=>b.score-a.score).map(p=>`<tr><td>${escapeHtml(p.name)}</td><td>${p.score}</td><td>${ranking?p.games:p.hits}</td>${ranking?'':`<td>${p.knockdowns}</td>`}</tr>`).join('')}</tbody></table>`;}
 async function join(action){
  showError('Conectando…');shell.querySelectorAll('.snow-buttons button').forEach(b=>b.disabled=true);
  await transact(action);
  shell?.querySelectorAll('.snow-buttons button').forEach(b=>b.disabled=false);
 }
 function showMatching(){
  view='matching';
  shell.innerHTML=`<section class="snow-lobby snow-matching" role="dialog" aria-modal="true" aria-label="Buscando jugadores de SnowStorm">${title()}<div class="snow-intro">${logo()}<h2 class="snow-outline" data-match-time></h2><div class="snow-match-slots"></div><p data-match-info></p></div><div class="snow-lobby-bottom"><button class="snow-link" data-cancel>Cancelar</button><div class="snow-status" role="status"></div></div></section>`;
  shell.querySelector('.snow-close').onclick=close;shell.querySelector('[data-cancel]').onclick=()=>stageAction('leave');
 }
 function teamCards(team,results=false){
  const players=state.room.players.filter(p=>p.team===team).sort((a,b)=>results?b.score-a.score:0),color=team?'red':'blue';
  return players.map(p=>`<article class="snow-player-card ${color} ${String(p.id)===String(state.me)?'is-me':''}"><canvas class="snow-portrait" width="128" height="124" data-player="${escapeHtml(p.id)}" aria-label="${escapeHtml(p.name)}"></canvas><div class="snow-player-data"><strong>${escapeHtml(p.name)}</strong>${results?`<div class="snow-player-stats"><span>IMPACTOS: <b>${p.hits}</b></span><span>K.O.s: <b>${p.knockdowns}</b></span></div>`:`<div class="snow-stars" title="Nivel según puntos acumulados">${Array.from({length:10},(_,i)=>`<img src="${ROOT}${i<Math.min(10,Math.floor(Math.log2((p.careerScore||0)/10+1)))?'star_filled_gold':'star_empty'}.png?v=1" alt="">`).join('')}</div>`}</div><div class="snow-player-ball" data-ball-player="${escapeHtml(p.id)}">${results?p.score:'<span class="snow-spinner"></span>'}</div></article>`).join('');
 }
 function stageHeader(results=false){
  return `<div class="snow-stage-logo"><div class="snow-team-glove blue"><img src="${ROOT}blue_glove.png" alt="Equipo azul">${results?`<b>${state.room.score[0]}</b>`:''}</div>${logo()}<div class="snow-team-glove red"><img src="${ROOT}red_glove.png" alt="Equipo rojo">${results?`<b>${state.room.score[1]}</b>`:''}</div></div>`;
 }
 function showPrepare(){
  view='prepare';const room=state.room;
  shell.innerHTML=`<section class="snow-stage snow-prepare" role="dialog" aria-modal="true" aria-label="Preparación de SnowStorm">${stageHeader()}<div class="snow-stage-columns"><div class="snow-team-list blue">${teamCards(0)}</div><div class="snow-stage-center"><h1 class="snow-outline">¡Prepárate!</h1><p class="snow-outline" data-prepare-time></p>${snowCarousel(room.roulette,thumbnails)}</div><div class="snow-team-list red">${teamCards(1)}</div></div><button class="snow-link" data-cancel>‹ Dejar juego</button><div class="snow-status" role="status"></div></section>`;
  for(const [selector,delta] of [['[data-preview-prev]',-1],['[data-preview-next]',1]])for(const button of shell.querySelectorAll(selector))button.onclick=()=>{
   const spin=snowRoulette(state.room.roulette,clock());
   // During the draw, arrows preview briefly; after it stops, keep the winner centered.
   if(spin.done)return;
   roulettePeek={position:Math.max(0,Math.min(spin.target+ARENAS.length,Math.round(roulettePeek?.position??spin.position)+delta)),until:clock()+.9};
  };
  shell.querySelector('[data-cancel]').onclick=()=>stageAction('leave');
 }
 function showResults(){
  view='results';const room=state.room,winner=room.score[0]===room.score[1]?'¡Empate!':room.score[0]>room.score[1]?'¡Ganador el Equipo Azul!':'¡Ganador el Equipo Rojo!';
  const best=key=>room.players.filter(p=>p[key]>0).sort((a,b)=>b[key]-a[key]||b.score-a.score)[0];
  const award=(name,p)=>`<div class="snow-award"><h3 class="snow-outline">${name}</h3>${p?`<canvas class="snow-portrait" width="128" height="124" data-player="${escapeHtml(p.id)}" aria-label="${escapeHtml(p.name)}"></canvas><strong>${escapeHtml(p.name)}</strong>`:'<span>—</span>'}</div>`;
  shell.innerHTML=`<section class="snow-stage snow-end" role="dialog" aria-modal="true" aria-label="Resultados de SnowStorm">${stageHeader(true)}<div class="snow-stage-columns"><div class="snow-team-list blue">${teamCards(0,true)}</div><div class="snow-stage-center"><h1 class="snow-outline">${winner}</h1><div class="snow-awards">${award('Más K.O.s',best('knockdowns'))}${award('Más impactos',best('hits'))}</div><p class="snow-mode-note">${room.practice?'Las partidas en práctica no suman puntaje en la clasificación.':'Puntuación guardada en la clasificación'}</p><div class="snow-status" role="status"></div><button class="snow-link" data-cancel>‹ Dejar juego</button><button class="snow-play snow-rematch" data-rematch>Revancha</button><p data-rematch-info></p><button class="snow-link" data-new-match hidden>Nueva partida</button></div><div class="snow-team-list red">${teamCards(1,true)}</div></div></section>`;
  shell.querySelector('[data-cancel]').onclick=()=>stageAction('leave');shell.querySelector('[data-rematch]').onclick=()=>stageAction('rematch');
  shell.querySelector('[data-new-match]').onclick=async()=>{const action=room.practice?'practice':'join';if(await transact('leave'))join(action);};
 }
 function showGame(){
  view='game';
  shell.innerHTML=`<section class="snow-game" role="dialog" aria-modal="true" aria-label="Partida de SnowStorm"><div class="snow-game-main"><canvas class="snow-arena-canvas" tabindex="0" aria-label="Arena. Clic izquierdo o derecho para correr; clic izquierdo en un rival para lanzar; G para recargar."></canvas><button class="snow-exit" aria-label="Salir de la partida"><img src="${ROOT}ui_exit_up.png" alt="Salir"></button><div class="snow-score-hud" aria-label="Marcador"><b class="snow-outline" data-blue>0</b><b class="snow-outline snow-red-text" data-red>0</b><time class="snow-outline">2:00</time></div><div class="snow-ball-hud"><div class="snow-ammo" aria-label="Bolas de nieve"></div><canvas class="snow-ammo-fx" width="57" height="202" aria-hidden="true"></canvas><button class="snow-make" title="Preparar bola (G)" aria-label="Preparar bola de nieve"><img src="${ROOT}ui_make_balls_up.png" alt=""></button></div><div class="snow-own-hud"><canvas class="snow-face" width="128" height="124" data-face-me aria-label="Tu Habbo"></canvas><img class="snow-health" src="${ROOT}ui_me_health_5.png" alt="Resistencia 5 de 5"><strong class="snow-outline" data-own-score>0</strong></div><div class="snow-countdown" aria-live="polite"></div><div class="snow-exit-dialog" hidden><div><h2>¿Dejar la partida?</h2><p>Tu equipo seguirá jugando.</p><div class="snow-buttons"><button data-confirm>Dejar juego</button><button data-continue>Seguir jugando</button></div></div></div></div></section>`;
  const canvas=shell.querySelector('.snow-arena-canvas');renderer=new SnowRenderer(canvas,assets,head);renderer.overview=true;renderer.accept(state);renderer.resize();observer.observe(canvas);
  const aim=document.createElement('button');aim.type='button';aim.className='snow-touch-aim';aim.textContent='Apuntar';aim.setAttribute('aria-pressed','false');
  aim.onclick=()=>aim.setAttribute('aria-pressed',String(aim.getAttribute('aria-pressed')!=='true'));
  if(!document.documentElement.classList.contains('hitty-mobile-app'))canvas.after(aim);
  shell.querySelector('.snow-exit').onclick=()=>shell.querySelector('.snow-exit-dialog').hidden=false;
  shell.querySelector('[data-confirm]').onclick=()=>stageAction('leave');shell.querySelector('[data-continue]').onclick=()=>shell.querySelector('.snow-exit-dialog').hidden=true;
  shell.querySelector('.snow-make').onclick=make;
  canvas.addEventListener('pointermove',e=>{renderer.hover=renderer.tile(...gameCanvasPoint(canvas,e.clientX,e.clientY));});
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0&&e.button!==2)return;e.preventDefault();canvas.focus();canvas.setPointerCapture(e.pointerId);pointer={at:performance.now(),button:e.button,shift:e.shiftKey,id:e.pointerId,x:e.clientX,y:e.clientY};});
  canvas.addEventListener('pointercancel',()=>pointer=null);
  canvas.addEventListener('pointerup',e=>{
   if(!pointer||pointer.id!==e.pointerId)return;const down=pointer;pointer=null;if(Math.hypot(down.x-e.clientX,down.y-e.clientY)>18)return;
   const [x,y]=gameCanvasPoint(canvas,e.clientX,e.clientY),target=renderer.pick(x,y),tile=renderer.tile(x,y),me=own(),enemy=target&&target.team!==me?.team;
   const touchAim=e.pointerType==='touch'&&aim.getAttribute('aria-pressed')==='true';
   if(down.button===0&&(enemy||down.shift||e.shiftKey||touchAim)){const lob=performance.now()-down.at>500?2:down.shift||e.shiftKey||touchAim?1:0;command('throw',{x:enemy?Math.round(target.x):tile.x,y:enemy?Math.round(target.y):tile.y,lob});if(touchAim)aim.setAttribute('aria-pressed','false');}
   else{const machine=state.room.map.objects.find(o=>o.asset==='machine'&&Math.hypot(o.x-tile.x,o.y-tile.y)<2);command('move',machine?{x:machine.x,y:machine.y+1}:tile);}
  });
  canvas.addEventListener('wheel',e=>{e.preventDefault();renderer.overview=false;renderer.zoom=Math.max(.4,Math.min(3,renderer.zoom*(e.deltaY>0?.9:1.1)));},{passive:false});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.focus();
 }
 function command(action,params={}){
  if(state?.room?.status!=='playing')return;
  if(action==='throw'&&Math.max(0,(own()?.ammo||0)-(renderer?.pendingShots()||0))===0){emptyAmmoUntil=performance.now()+1800;paintAmmo();return;}
  if(action==='throw'||action==='make'){
   const position=renderer?.visiblePosition(),token=action==='throw'?renderer?.predictThrow(params):renderer?.predictStop('make');if(token==null||!position)return;
   params={...params,px:position.x,py:position.y,_visual:token};
  }
  stageAction(action,params);
 }
 function make(){const me=own();if(me?.ammo<5&&me.making<=clock()){sound('make_snowball');command('make');}}
 function portraits(){
  if(!assets)return;const players=state?.room?.players||[];
  for(const canvas of shell.querySelectorAll('canvas[data-player],canvas[data-face],canvas[data-face-me]')){
   const p=canvas.hasAttribute('data-face-me')?own():players.find(p=>String(p.id)===String(canvas.dataset.player||canvas.dataset.face));if(!p)continue;
   const c=canvas.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);c.imageSmoothingEnabled=false;c.scale(2,2);
   if(canvas.hasAttribute('data-face')||canvas.hasAttribute('data-face-me')){const image=head(p.figure,2);if(image?.complete&&image.naturalWidth){const w=Math.min(52,image.naturalWidth),h=image.naturalHeight*w/image.naturalWidth;c.drawImage(image,(64-w)/2,(62-h)/2,w,h);}}
   else{
    const key=p.figure+':'+p.team;let portrait=portraitCache.get(key);
    if(!portrait){
     const source=document.createElement('canvas');source.width=128;source.height=160;
     const sc=source.getContext('2d',{willReadFrequently:true});sc.scale(2,2);
     const miniature=new SnowRenderer(source,assets,head);miniature.uniform({...p,direction:2,stun:0,making:0,immune:0,lastThrow:-100,lastHit:-100,walking:false},0,32,68);
     const pixels=sc.getImageData(0,0,128,160).data;let left=128,top=160,right=-1,bottom=-1;
     for(let y=0;y<160;y++)for(let x=0;x<128;x++)if(pixels[(y*128+x)*4+3]){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
     if(right>=left){portrait={source,left,top,width:right-left+1,height:bottom-top+1};if(head(p.figure,2)?.complete)portraitCache.set(key,portrait);}
    }
    if(portrait){const scale=Math.min(52/portrait.width,53/portrait.height),w=portrait.width*scale,h=portrait.height*scale;c.drawImage(portrait.source,portrait.left,portrait.top,portrait.width,portrait.height,(64-w)/2,(62-h)/2,w,h);}
   }
  }
 }
 function updateStage(){
  const room=state?.room;if(!room||!shell)return;const now=clock(),me=own();
  if(view==='matching'){
   const left=Math.max(0,Math.ceil(room.matchEnds-now));shell.querySelector('[data-match-time]').textContent=left?`¡${left} segundos para comenzar!`:'Buscando más jugadores…';
   shell.querySelector('[data-match-info]').textContent=room.practice?'Práctica con bots':`${room.players.length} / 10 Habbos · Se necesitan al menos dos`;
   const slots=shell.querySelector('.snow-match-slots'),key=room.players.map(p=>p.id).join(',');
   if(slots.dataset.players!==key){slots.dataset.players=key;slots.innerHTML=Array.from({length:10},(_,i)=>room.players[i]?`<div class="snow-match-slot" title="${escapeHtml(room.players[i].name)}"><canvas width="128" height="124" data-face="${escapeHtml(room.players[i].id)}" aria-label="${escapeHtml(room.players[i].name)}"></canvas></div>`:'<div class="snow-match-slot"><span class="snow-spinner"></span></div>').join('');lastPortraits=0;}
  }else if(view==='prepare'){
   shell.querySelector('[data-prepare-time]').textContent=`Ir al terreno de juego… ${Math.max(0,Math.ceil(room.prepareEnds-now))}`;
   for(const p of room.players){const ball=shell.querySelector(`[data-ball-player="${p.id}"]`);if(ball)ball.textContent='✓';}
  }else if(view==='results'){
   const left=Math.max(0,Math.ceil(room.ends+15-now)),button=shell.querySelector('[data-rematch]'),ready=room.players.filter(p=>p.rematch).length;
   button.textContent=me?.rematch?`Esperando revancha (${left})`:`Revancha (${left})`;button.disabled=!!me?.rematch||!left;
   shell.querySelector('[data-rematch-info]').textContent=ready?`${ready} ${ready===1?'jugador listo':'jugadores listos'} para la revancha`:'';
   shell.querySelector('[data-new-match]').hidden=left>0;
   for(const p of room.players){const ball=shell.querySelector(`[data-ball-player="${p.id}"]`);ball?.classList.toggle('is-ready',!!p.rematch);}
  }else if(view==='game'&&me){
   shell.querySelector('[data-blue]').textContent=room.score[0];shell.querySelector('[data-red]').textContent=room.score[1];shell.querySelector('[data-own-score]').textContent=me.score;
   const time=room.status==='countdown'?120:Math.max(0,Math.ceil(room.ends-now));shell.querySelector('time').textContent=`${String(Math.floor(time/60)).padStart(2,'0')}:${String(time%60).padStart(2,'0')}`;
   const hp=shell.querySelector('.snow-health');hp.src=ROOT+`ui_me_health_${me.hp}.png`;hp.alt=`Resistencia ${me.hp} de 5`;
   shell.querySelector('.snow-make').disabled=me.ammo>=5||me.making>now||me.stun>now||room.status!=='playing';
   shell.querySelector('.snow-countdown').textContent=room.status==='countdown'?Math.max(1,Math.ceil(room.starts-now)):'';

  }
 }
 function paintAmmo(){
  const me=own(),canvas=shell?.querySelector('.snow-ammo-fx');if(!me||!canvas)return;
  const intent=renderer?.stopIntent,pendingPickup=intent?.action==='make'&&(intent.seq===null||me.seq<intent.seq);
  const hud=snowAmmoState(me,clock(),renderer?.pendingShots()||0,emptyAmmoUntil,pendingPickup),ammo=shell.querySelector('.snow-ammo');
  if(hud.ammo>0)emptyAmmoUntil=0;
  if(ammo.dataset.value!==String(hud.ammo)){ammo.innerHTML=Array.from({length:5},(_,i)=>`<i class="${4-i<hud.ammo?'on':''}"></i>`).join('');ammo.dataset.value=hud.ammo;}
  ammo.dataset.loading=String(hud.loading);ammo.dataset.warning=String(hud.warning);
  drawSnowAmmo(canvas.getContext('2d'),hud,snowImage,performance.now());
 }
 function paintRoulette(){
  const track=shell?.querySelector('[data-carousel-track]'),room=state?.room;if(!track||room?.status!=='preparing')return;
  const now=clock(),spin=snowRoulette(room.roulette,now);rouletteLast=Math.max(rouletteLast,spin.position);
  const position=!spin.done&&roulettePeek?.until>now?roulettePeek.position:rouletteLast;
  const card=track.querySelector('[data-map-card]');if(!card)return;
  // offsetWidth stays in CSS units when the hotel applies body zoom.
  track.style.transform=`translate3d(${-position*(card.offsetWidth+12)}px,0,0)`;
  shell.querySelector('[data-map-name]').textContent=ARENAS[Math.round(position)%ARENAS.length];
  for(const button of shell.querySelectorAll('[data-preview-prev],[data-preview-next]'))button.disabled=spin.done;
 }
 function draw(){
  if(!shell)return;const time=performance.now();if(view==='game'&&(!touch.matches||time-lastDraw>=30)){lastDraw=time;renderer?.draw();paintAmmo();}if(view==='prepare')paintRoulette();
  if(performance.now()-lastUi>100){updateStage();lastUi=performance.now();}
  if(performance.now()-lastPortraits>400){portraits();lastPortraits=performance.now();}
  raf=requestAnimationFrame(draw);
 }
 async function close(){
  if(!shell)return;closed=true;generation++;busy=false;commands.length=0;opener.disabled=true;cancelAnimationFrame(raf);stopCanvas();
  unsubscribe?.();unsubscribe=null;
  const closingClient=client;client=null;
  endPresentation?.();endPresentation=null;
  const element=shell;shell=null;state=null;view='lobby';stageKey='';element.remove();opener.focus();
  try{await closingClient?.request('close');}catch(error){/* disconnect releases the server subscription */}finally{opener.disabled=false;}
 }
 opener.onclick=async()=>{
  if(shell)return;const token=++generation;closed=false;shell=document.createElement('div');shell.className='snow-shell';document.body.append(shell);
  endPresentation=presentMobileGame(shell);
  for(const type of ['pointerdown','pointerup','pointermove','mousedown','mouseup','mousemove','click','dblclick','wheel','contextmenu'])shell.addEventListener(type,e=>e.stopPropagation());
  showLobby();shell.querySelector('.snow-close').focus();draw();
  const controls=shell.querySelectorAll('[data-join],[data-practice],[data-ranking]');
  controls.forEach(button=>button.disabled=true);
  try{
   assets=assets||await loadSnowAssets();thumbnails=thumbnails||await loadSnowThumbnails(assets,SnowRenderer);
   if(token!==generation)return;
   client=getClient();
   unsubscribe=client.subscribe(data=>{if(token===generation&&shell)accept(data);});
   if(await transact('state')&&token===generation){
    shell.querySelectorAll('[data-join],[data-practice],[data-ranking]').forEach(button=>button.disabled=false);
    shell.querySelector('[data-join]')?.focus();
   }
  }catch(error){if(token===generation)showError(error.message);}
 };
 document.addEventListener('hitty:open-snowstorm',()=>{if(!opener.disabled)opener.onclick();});
 window.addEventListener('keydown',e=>{
  if(!shell)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(view==='game')shell.querySelector('.snow-exit-dialog').hidden=!shell.querySelector('.snow-exit-dialog').hidden;else if(view==='ranking')showLobby();else close();return;}
  e.stopImmediatePropagation();
  if(e.key==='Tab'){
   const controls=[...shell.querySelectorAll('button:not(:disabled),select,canvas[tabindex],a[href]')].filter(node=>node.offsetParent!==null),first=controls[0],last=controls.at(-1);
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}return;
  }
  if(view!=='game'||e.key==='Enter')return;
  if(e.key.toLowerCase()==='g'||e.code==='Space'){e.preventDefault();if(!e.repeat)make();}
  if(e.key.toLowerCase()==='m'&&!e.repeat){renderer.overview=!renderer.overview;if(!renderer.overview)renderer.zoom=1.6;}
 },true);
 window.addEventListener('keyup',e=>{if(shell)e.stopImmediatePropagation();},true);
 window.addEventListener('blur',()=>pointer=null);
}

/* Hitty build: hitty-snowstorm-2026.12.12 */
