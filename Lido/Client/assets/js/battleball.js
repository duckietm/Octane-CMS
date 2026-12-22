import {N as Nitro} from '../nitro-renderer.edf40803.js';
import {BattleRenderer,loadBattleAssets,BB_COLORS} from './battleball-renderer.js?v=19';
import {battleRoulette,battlePlaces} from './battleball-presentation.js?v=18';
import {battleCursor,mergeBattleSnapshot} from './battleball-snapshots.js?v=1';
import {presentMobileGame} from './mobile-game-presentation.js?v=1';
const ROOT='/assets/battleball/';
let mounted=false;
const MAPS=['Cumbre del cielo','Costa de los piratas','Jardín de la estatua','Salón del castillo','Arena clásica'];
const POWERS=['Sin potenciador','Bombilla','Muelle','Linterna','Cañón','Caja de pinchos','Arlequín','Bomba','Taladro'];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountBattleBall(post,parentOrigin){
 if(mounted)return;mounted=true;
 const css=document.createElement('link');css.rel='stylesheet';css.href='/assets/css/battleball.css?v=20';document.head.append(css);
 const opener=document.createElement('button');
 let endPresentation=null;
 let shell=null,state=null,assets=null,renderer=null,stage='',seq=0,busy=false,polls=0,timer=0,raf=0,generation=0,active=null,queued=null,lastUi=0,soundOn=true,musicOn=true,music=null,lastSound=0,rouletteLast=0,peek=null,lastPresentedPower=0;
 const pending=new Map(),avatars=new Map(),avatarPending=new Map(),touch=matchMedia('(pointer: coarse)');let lastDraw=0;
 const own=()=>state?.room?.players.find(p=>String(p.id)===String(state.me));
 const clock=()=>state?state.now+(performance.now()-state.received)/1000:0;
 function request(action,params={}){return new Promise((resolve,reject)=>{
  const id=crypto.randomUUID(),timeout=setTimeout(()=>{pending.delete(id);if(active?.id===id)active=null;reject(Error('La conexión tardó demasiado. Vuelve a intentarlo.'));},10000);
  pending.set(id,{resolve,reject,timeout,sent:performance.now(),action});active={id,action};post({type:'hitty:battleball-request',id,action,params:{...battleCursor(state),...params}});
 });}
 window.addEventListener('message',e=>{
  if(e.source!==window.parent||e.origin!==parentOrigin||e.data?.type!=='hitty:battleball-response')return;
  const p=pending.get(e.data.id);if(!p)return;clearTimeout(p.timeout);pending.delete(e.data.id);if(active?.id===e.data.id)active=null;
  if(e.data.ok)e.data.data.roundTrip=(performance.now()-p.sent)/1000;
  e.data.ok?p.resolve(e.data.data):p.reject(Object.assign(Error(e.data.data?.error||'No se pudo conectar con Battle Ball.'),{cancelled:!!e.data.cancelled}));
 });
 function avatar(figure,direction,posture='sit',part='full'){
  const key=figure+':'+direction+':'+posture+':'+part;if(avatars.has(key))return avatars.get(key);
  if((avatarPending.get(key)||0)>performance.now())return null;avatarPending.set(key,performance.now()+1000);
  const manager=Nitro.instance?.avatar;if(!manager?.isReady)return null;let a;
  try{
   a=manager.createAvatarImage(figure,'h',null,{disposed:false,resetFigure:()=>avatarPending.delete(key),dispose(){}});
   if(!a||a.isPlaceholder()){a?.dispose();return null;}
   a.setDirection('full',direction);a.setDirection('head',direction);a.initActionAppends();a.appendAction('posture',posture);a.endActionAppends();
   const image=a.getCroppedImage(part==='portrait'?'full':part);if(image?.src){const done=()=>{
    if(!image.naturalWidth)return;
    if(part==='head'||part==='portrait'){
     // Nitro may retain the full avatar canvas around the head. Trim its alpha
     // bounds before fitting the portrait, rather than shrinking that padding.
     const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const g=c.getContext('2d');g.drawImage(image,0,0);
     const pixels=g.getImageData(0,0,c.width,c.height).data;let l=c.width,t=c.height,r=-1,b=-1;
     for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(pixels[(y*c.width+x)*4+3]){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
     if(r>=l){const crop=document.createElement('canvas');crop.width=r-l+1;crop.height=b-t+1;crop.getContext('2d').drawImage(c,l,t,crop.width,crop.height,0,0,crop.width,crop.height);const head=new Image();head.onload=()=>{avatars.set(key,head);avatarPending.delete(key);};head.src=crop.toDataURL();return;}
    }
    avatars.set(key,image);avatarPending.delete(key);
   };image.onerror=()=>avatarPending.delete(key);if(image.complete)done();else image.onload=done;}
   return avatars.get(key)||null;
  }catch(error){return null;}finally{a?.dispose();}
 }
 function sound(name){if(!soundOn||!assets||performance.now()-lastSound<180)return;const file=Object.entries(assets.sounds).find(([key])=>key.includes(name))?.[1];if(file){lastSound=performance.now();const audio=new Audio(ROOT+file);audio.volume=.22;audio.play().catch(()=>{});}}
 function error(text){const node=shell?.querySelector('[data-status]');if(node)node.textContent=text;}
 function accept(data){
  if(state&&data.now<state.now)return;
  data.received=performance.now();state=mergeBattleSnapshot(data,state);const me=own();seq=Math.max(seq,me?.seq||0);
  const next=state.room?state.room.status:'lobby',key=(next==='countdown'?'playing':next)+':'+(state.room?.id||'');
  if(stage!==key&&!(next==='lobby'&&['ranking','help'].includes(stage))){renderer=null;stage=key;render();}
  renderer?.accept(state);update();
 }
 async function transact(action,params={}){
  const polling=action==='state';
  if(!shell||(!polling&&busy)||(polling&&polls>=3))return;
  if(polling)polls++;else busy=true;const token=generation;
  try{const data=await request(action,{...params,seq:++seq});if(shell&&token===generation){accept(data);error('');}}
  catch(e){if(shell&&token===generation&&!e.cancelled)error(e.message);}
  finally{if(token===generation){if(polling)polls--;else{busy=false;if(queued){const command=queued;queued=null;queueMicrotask(()=>act(command.action,command.params));}}schedule();}}
 }
 function schedule(){if(timer||!shell||!state?.room)return;timer=setTimeout(()=>{timer=0;transact('state');schedule();},50);}
 function act(action,params={}){
  clearTimeout(timer);timer=0;
  // Inputs never wait for a slow background response or its cancellation.
  for(const [id,p] of pending)if(p.action==='state')post({type:'hitty:battleball-cancel',id});
  if(busy){
   if(!queued||action!=='move'||queued.action==='move')queued={action,params};
   return;
  }
  transact(action,params);
 }

 const header=(title='¡Juegos!')=>`<header class="bb-title"><span>${title}</span><button data-close aria-label="Cerrar Battle Ball"></button></header>`;
 const icon=name=>assets?.hudIcons?.[name]||ROOT+'hud/'+name+'.svg';
 const logo=()=>`<img class="bb-logo" width="213" height="107" src="${assets?.logoSrc||ROOT+'bb_lobby_logo.png?v=18'}" alt="Battle Ball: Rebound!">`;
 function syncMusic(playing){
  if(playing&&musicOn){if(!music){music=new Audio(ROOT+'BB2-musicloop.mp3');music.loop=true;music.volume=.12;}music.play().catch(()=>{});}
  else music?.pause();
 }
 function frame(content,mode='lobby',title='¡Juegos!'){
  shell.className='bb-shell';syncMusic(mode==='game');
  shell.innerHTML=`<section class="bb-panel bb-${mode}" role="dialog" aria-modal="true" aria-label="Battle Ball">${header(mode==='game'?'Battle Ball':title)}${content}<p class="bb-status" data-status role="status"></p></section>`;
  const closeButton=shell.querySelector('[data-close]');if(closeButton)closeButton.onclick=close;
 }
 const loader=()=>`<span class="bb-ball-loader" aria-label="Esperando jugador">${[2,3,3,1,4,2].map(n=>`<img src="${ROOT}bb_ico_ball${n}.png" alt="">`).join('')}</span>`;
 function queueView(room){
  const preparing=room.status==='preparing',roulette=room.roulette||{winner:room.mapId,turns:4,started:clock(),stops:clock()},count=roulette.turns*5+roulette.winner+6;rouletteLast=0;peek=null;
  const cards=preparing?`<div class="bb-carousel" data-carousel><div class="bb-carousel-track" data-carousel-track>${Array.from({length:count},(_,i)=>`<figure class="bb-map-card" data-map-card="${i%5+1}"><img src="${assets.thumbnails?.[i%5+1]||ROOT+`bb2_lvlthumb_${i%5+1}.png`}" alt="${MAPS[i%5]}"></figure>`).join('')}</div><button class="bb-arrow bb-arrow-left" data-preview-prev aria-label="Ver mapa anterior"><svg viewBox="0 0 24 20" aria-hidden="true"><path d="M10 2H8V4H6V6H4V8H2V12H4V14H6V16H8V18H10V14H22V6H10Z"/></svg></button><button class="bb-arrow bb-arrow-right" data-preview-next aria-label="Ver mapa siguiente"><svg viewBox="0 0 24 20" aria-hidden="true"><path d="M10 2H8V4H6V6H4V8H2V12H4V14H6V16H8V18H10V14H22V6H10Z" transform="translate(24 0) scale(-1 1)"/></svg></button></div><div class="bb-map-label" data-map-name>${MAPS[0]}</div>`:'';
  frame(`<div class="bb-queue-scene">${logo()}<h2 class="bb-outline" data-clock>${preparing?'¡Prepárate!':'Esperando a más jugadores…'}</h2><div class="bb-queue-slots" data-queue-slots aria-label="Jugadores de la partida"></div></div><footer class="bb-bottom">${cards}<button class="bb-link" data-leave>Cancelar</button></footer>`,preparing?'selection':'queue');
  shell.querySelector('[data-leave]').onclick=()=>act('leave');
  if(preparing)for(const [selector,delta] of [['[data-preview-prev]',-1],['[data-preview-next]',1]])for(const button of shell.querySelectorAll(selector))button.onclick=()=>{
   const spin=battleRoulette(state.room.roulette||roulette,clock());peek={position:Math.max(0,Math.min(count-2,Math.round(peek?.position??spin.position)+delta)),until:clock()+.9};
  };
 }
 function paintRoulette(){
  const track=shell?.querySelector('[data-carousel-track]'),r=state?.room;if(!track||r?.status!=='preparing')return;
  const spin=battleRoulette(r.roulette||{winner:r.mapId,turns:4},clock());rouletteLast=Math.max(rouletteLast,spin.position);
  const position=peek&&peek.until>clock()?peek.position:rouletteLast,card=track.querySelector('[data-map-card]');if(!card)return;
  const step=(card.offsetWidth||250)+12;track.style.transform=`translate3d(${-position*step}px,0,0)`;
  shell.querySelector('[data-map-name]').textContent=MAPS[Math.round(position)%MAPS.length];
 }
 function render(){
  const room=state?.room;if(!room){showLobby();return;}
  if(room.status==='waiting'||room.status==='preparing'){queueView(room);return;}
  if(room.status==='ended'){showResults();return;}
  frame(`<div class="bb-arena"><canvas class="bb-board" tabindex="0" aria-label="Arena de Battle Ball. Haz clic en una casilla para desplazarte. Espacio activa el potenciador."></canvas><div class="bb-countdown" data-countdown></div></div><button class="bb-exit" data-leave aria-label="Dejar partida" title="Dejar partida"><img src="${icon('ig_icon_leave')}" alt=""></button><aside class="bb-scoreboard" aria-label="Tiempo y puntuación de los equipos"><div class="bb-time">Tiempo restante <time>02:00</time></div><div class="bb-score-bars">${[0,1,2,3].map(team=>`<div class="bb-score-row ${team>1?'bb-unused-team':''}" aria-label="${['Rojo','Azul','Amarillo','Verde'][team]}"><span class="bb-score-fill" data-team-fill="${team}" style="background:${BB_COLORS[team]}"></span><span class="bb-team-points" data-team-points="${team}">${team<2?'0':''}</span></div>`).join('')}</div></aside><footer class="bb-hud"><div class="bb-own"><img data-own-head alt="Tu avatar"></div><span class="bb-effect" data-effect></span><div class="bb-hud-controls"><span class="bb-power-blank" aria-hidden="true"></span><button class="bb-power" data-power title="Usar potenciador · Espacio" aria-label="Usar potenciador"><img src="${icon('bb2_button_pwrup_0')}" alt=""></button><button class="bb-audio" data-music aria-label="Silenciar música" aria-pressed="false" title="Música"><img src="${icon('bb2_musicon')}" alt=""></button><button class="bb-audio" data-sound aria-label="Silenciar efectos" aria-pressed="false" title="Efectos de sonido"><img src="${icon('bb2_soundon')}" alt=""></button></div></footer>`,'game');
  const canvas=shell.querySelector('canvas');renderer=new BattleRenderer(canvas,assets,avatar);renderer.accept(state);renderer.resize();renderer.draw();
  canvas.oncontextmenu=e=>e.preventDefault();canvas.onpointermove=e=>renderer.hover=renderer.tile(e.clientX,e.clientY);canvas.onpointerleave=()=>renderer.hover=null;
  canvas.onpointerdown=e=>{if(e.button!==0&&e.button!==2)return;e.preventDefault();canvas.focus();const tile=renderer.tile(e.clientX,e.clientY);if(tile)act('move',tile);};
  shell.querySelector('[data-leave]').onclick=confirmExit;shell.querySelector('[data-power]').onclick=()=>act('power');
  shell.querySelector('[data-music]').onclick=()=>{musicOn=!musicOn;syncMusic(true);updateAudio();};shell.querySelector('[data-sound]').onclick=()=>{soundOn=!soundOn;updateAudio();};updateAudio();canvas.focus();
 }
 function updateAudio(){for(const [selector,on,kind,name] of [['[data-music]',musicOn,'music','música'],['[data-sound]',soundOn,'sound','efectos']]){
  const button=shell?.querySelector(selector);if(!button)continue;button.setAttribute('aria-pressed',String(!on));button.setAttribute('aria-label',(on?'Silenciar ':'Activar ')+name);button.querySelector('img').src=icon(`bb2_${kind}${on?'on':'off'}`);
 }}
 function queueSlots(){
  const node=shell.querySelector('[data-queue-slots]');if(!node)return;const players=state.room.players,key=players.map(p=>p.id+':'+p.figure).join(',');
  if(node.dataset.key!==key){node.dataset.key=key;node.innerHTML=Array.from({length:Math.max(8,players.length)},(_,i)=>{
   const p=players[i];return `<div class="bb-slot" title="${p?esc(p.name):'Esperando jugador'}">${p?`<img data-head="${esc(p.figure)}" alt="${esc(p.name)}">`:loader()}</div>`;
  }).join('');}
  paintPortraits();
 }
 function paintPortraits(){for(const img of shell.querySelectorAll('[data-head]')){const image=avatar(img.dataset.head,2,'std','head');if(image?.src&&img.getAttribute('src')!==image.src)img.src=image.src;}
  for(const img of shell.querySelectorAll('[data-avatar]')){const image=avatar(img.dataset.avatar,2,'std','portrait');if(image?.src&&img.getAttribute('src')!==image.src)img.src=image.src;}
 }
 function showLobby(){
  stage='lobby:';frame(`<div class="bb-intro">${logo()}<h1 class="bb-outline">¡Dale color al tablero!</h1><p>Salta sobre las casillas, captura zonas y consigue<br>potenciadores para llevar a tu equipo a la victoria.</p><nav><button class="bb-link" data-ranking>Clasificación</button></nav></div><footer class="bb-bottom"><div class="bb-actions"><button class="bb-play" data-join>¡Jugar ahora!</button><button class="bb-play" data-bots>Jugar con bots</button></div></footer>`);
  shell.querySelector('[data-join]').onclick=()=>act('join');shell.querySelector('[data-bots]').onclick=()=>act('practice');shell.querySelector('[data-ranking]').onclick=showRanking;
 }
 function scores(players){return `<table><thead><tr><th>Habbo</th><th>Puntos</th><th>Victorias</th><th>Partidas</th></tr></thead><tbody>${players.slice().sort((a,b)=>b.score-a.score).map(p=>`<tr><td>${esc(p.name)}</td><td>${p.score}</td><td>${p.wins}</td><td>${p.games}</td></tr>`).join('')}</tbody></table>`;}
 function showRanking(){stage='ranking';frame(`<div class="bb-ranking">${logo()}<h2>Clasificación</h2><div data-ranking></div><p>Las partidas con bots no cuentan en la clasificación.</p><button class="bb-link" data-back>‹ Volver</button></div>`);shell.querySelector('[data-back]').onclick=showLobby;paintRanking();act('state');}
 function paintRanking(){const node=shell?.querySelector('[data-ranking]');if(node)node.innerHTML=state?.leaders?.length?scores(state.leaders):'<p>Todavía no hay partidas multijugador terminadas.</p>';}
 function showResults(){
  const r=state.room,players=battlePlaces(r.players).slice(0,3),best=players[0];
  frame(`<div class="bb-results"><h1 class="bb-best-title"><img src="${ROOT}hud/best-player-title.svg" alt="MEJOR JUGADOR"></h1><div class="bb-best-medallion"><img class="bb-winner-decor" src="${ROOT}winner-decoration.png" alt=""><div class="bb-best-avatars"><img data-avatar="${esc(best.figure)}" alt="${esc(best.name)}"></div><img class="bb-winner-front" src="${ROOT}winner-decoration.png" alt=""></div><div class="bb-best-chip"><b>${esc(best.name)}</b><i>${best.score} Puntos</i></div><div class="bb-placements">${players.map((p,i)=>`<div class="bb-place-card"><div class="bb-place-ball"><img class="bb-award" src="${ROOT}award-${['gold','silver','bronze'][i]}.png" alt="${['Oro','Plata','Bronce'][i]}"></div><div class="bb-place-info"><b>${esc(p.name)}</b><i>${p.score} Puntos</i></div></div>`).join('')}</div><p class="bb-results-note">${r.practice?'Práctica · no cuenta en la clasificación':r.ranked?'Puntuación guardada en la clasificación':'Partida sin clasificación'}</p></div><footer class="bb-bottom"><div class="bb-actions"><button class="bb-play" data-rematch>Revancha</button><button class="bb-link" data-leave>‹ Volver al inicio</button></div></footer>`,'summary','Resumen');
  shell.querySelector('[data-rematch]').onclick=()=>act('rematch',{practice:r.practice});shell.querySelector('[data-leave]').onclick=()=>act('leave');paintPortraits();sound('win');
 }
 function update(){
  if(!shell)return;if(stage==='ranking')paintRanking();const r=renderer?.scene?.()||state?.room;if(!r)return;const now=clock(),me=r.players.find(p=>String(p.id)===String(state.me));
  if(r.status==='waiting'||r.status==='preparing'){
   queueSlots();if(r.status==='preparing'){const left=Math.max(0,Math.ceil(r.deadline-now));shell.querySelector('[data-clock]').textContent=`¡${left} segundos para comenzar!`;}return;
  }
  if(r.status==='ended'){paintPortraits();return;}
  if(!renderer)return;
  const maxScore=Math.max(1,(r.tiles?.length||0)*(r.mapId===5?32:30),...r.score),seconds=r.status==='countdown'?120:Math.max(0,Math.ceil(r.ends-now));shell.querySelector('time').textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
  for(const team of [0,1]){shell.querySelector(`[data-team-fill="${team}"]`).style.width=(r.score[team]/maxScore*100)+'%';shell.querySelector(`[data-team-points="${team}"]`).textContent=String(r.score[team]);}
  shell.querySelector('[data-countdown]').textContent=r.status==='countdown'?Math.max(1,Math.ceil(r.starts-now)):'';
  const button=shell.querySelector('[data-power]'),power=me?.power||0,file=icon(`bb2_button_pwrup_${power}`);button.disabled=!power||r.status!=='playing';button.title=POWERS[power]+' · Espacio';button.setAttribute('aria-label',POWERS[power]);if(button.querySelector('img').getAttribute('src')!==file)button.querySelector('img').src=file;
  const head=avatar(me?.figure,2,'std','head'),portrait=shell.querySelector('[data-own-head]');if(head?.src&&portrait.getAttribute('src')!==head.src)portrait.src=head.src;
  if(me?.power&&!lastPresentedPower)sound('poweruppickup');lastPresentedPower=me?.power||0;
  const effect={stun:'Aturdido',broken:'Pelota rota',spring:'Muelle',drill:'Taladro',harlequin:'Coloreando para el rival',flying:'¡Cañón!'}[me?.effect];shell.querySelector('[data-effect]').textContent=effect?effect+' · '+Math.max(0,Math.ceil(me.until-now))+' s':'';
 }
 function confirmExit(){if(shell.querySelector('.bb-confirm'))return;const dialog=document.createElement('div');dialog.className='bb-confirm';dialog.innerHTML='<div role="alertdialog" aria-modal="true"><h2>¿Dejar la partida?</h2><p>Tu equipo seguirá jugando.</p><button data-yes>Dejar partida</button><button data-no>Seguir jugando</button></div>';shell.append(dialog);dialog.querySelector('[data-yes]').onclick=()=>{dialog.remove();act('leave');};dialog.querySelector('[data-no]').onclick=()=>dialog.remove();dialog.querySelector('[data-no]').focus();}
 function draw(){if(!shell)return;raf=requestAnimationFrame(draw);try{const time=performance.now();if(!touch.matches||time-lastDraw>=30){lastDraw=time;renderer?.draw();}paintRoulette();if(time-lastUi>150){lastUi=time;update();}}catch(e){error('No se pudo dibujar Battle Ball. '+e.message);}}
 async function close(){if(!shell)return;generation++;const closing=generation;clearTimeout(timer);timer=0;polls=0;for(const [id,p] of pending)if(p.action==='state')post({type:'hitty:battleball-cancel',id});cancelAnimationFrame(raf);renderer=null;syncMusic(false);queued=null;busy=false;endPresentation?.();endPresentation=null;shell.remove();shell=null;state=null;document.documentElement.classList.remove('hitty-battleball-mode');opener.disabled=true;document.querySelector('.rpg-auxiliary [data-icon=home]')?.focus();try{await request('leave');}catch(e){}finally{if(generation===closing)opener.disabled=false;}}
 async function loadGame(token){
  frame('<div class="bb-loading">Cargando Battle Ball…</div>');
  try{const loaded=assets||await loadBattleAssets();if(shell&&token===generation){assets=loaded;showLobby();await transact('state');}}
  catch(e){if(shell&&token===generation){frame('<div class="bb-loading"><p>No se pudo completar la carga.</p><button class="bb-play" data-retry>Reintentar</button></div>');error(e.message);shell.querySelector('[data-retry]').onclick=()=>loadGame(token);}}
 }
 opener.onclick=async()=>{
  if(shell)return;generation++;const token=generation;state=null;stage='lobby:';shell=document.createElement('div');shell.className='bb-shell';document.body.append(shell);document.documentElement.classList.add('hitty-battleball-mode');
  endPresentation=presentMobileGame(shell);
  for(const type of ['pointerdown','pointerup','pointermove','mousedown','mouseup','mousemove','click','dblclick','wheel','contextmenu'])shell.addEventListener(type,e=>e.stopPropagation());
  draw();await loadGame(token);
 };
 document.addEventListener('hitty:open-battleball',()=>{if(!opener.disabled)opener.onclick();});
 window.addEventListener('pagehide',close);
 window.addEventListener('keydown',e=>{
  if(!shell)return;e.stopImmediatePropagation();
  if(e.key==='Escape'){e.preventDefault();const confirm=shell.querySelector('.bb-confirm');if(confirm)confirm.remove();else if(['playing','countdown'].includes(state?.room?.status))confirmExit();else if(state?.room)close();else if(stage==='ranking')showLobby();else close();return;}
  if((e.code==='Space'||e.key===' ')&&renderer&&e.target.tagName!=='BUTTON'){e.preventDefault();if(!e.repeat)act('power');}
  if(e.key==='Tab'){const controls=[...shell.querySelectorAll('button:not(:disabled),canvas[tabindex]')].filter(n=>n.offsetParent),first=controls[0],last=controls.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}
 },true);
 window.addEventListener('keyup',e=>{if(shell)e.stopImmediatePropagation();},true);
}

/* Hitty build: hitty-battle-ball-2026.12.12 */
