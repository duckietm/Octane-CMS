import {LidoDiveMotion} from './lido-dive-motion.js?v=1';
import {lidoWindowBounds} from './lido-window.js?v=1';
import {LidoAvatarFrames} from './lido-avatar-frames.js?v=1';
import {N as Nitro} from '../nitro-renderer.edf40803.js';
import {loadLidoAssets,LidoRenderer} from './lido-renderer.js?v=13';
import {lidoRetarget,lidoReconcile} from './lido-motion.js?v=1';
import {presentMobileGame} from './mobile-game-presentation.js?v=1';
export function mountLido(post,parentOrigin){
 let shell=null,state=null,assets=null,renderer=null,generation=0,seq=0,offset=0,polling=false,commands=0,raf=0,lastDraw=0,pollTimer=0,lastClock=0,clockReady=false,pendingMove=null,suitIntent=null,lastSuitPrompt=0;
 const pending=new Map(),avatars=new LidoAvatarFrames(),loading=new Set(),hudLabels=new Map();
 const touch=matchMedia('(pointer: coarse)');
 const css=document.createElement('link');css.rel='stylesheet';css.href='/assets/css/lido.css?v=9';document.head.append(css);
 const diveMotion=new LidoDiveMotion(),heldKeys=new Set(),controls=[];let runRevision=0,pumping=false;
 let windowLayout='',endPresentation=null;
 function fitWindow(){
  if(!shell||endPresentation)return;const tower=diving()&&state.dive.view==='tower',layout=[innerWidth,innerHeight,!!tower].join(':');
  if(layout===windowLayout)return;windowLayout=layout;const size=lidoWindowBounds(innerWidth,innerHeight,!!tower);
  shell.style.width=size.width+'px';shell.style.height=size.height+'px';
 }
 const clock=()=>lastClock=Math.max(lastClock,performance.now()/1000+offset);
 const me=()=>state?.players.find(p=>p.id===state.me);
 const diving=()=>state?.dive&&String(state.dive.user)===String(state.me);
 function status(text){const node=shell?.querySelector('[data-status]');if(node)node.textContent=text;}
 function request(action,params={}){return new Promise((resolve,reject)=>{
  const id=crypto.randomUUID(),sent=performance.now(),timeout=setTimeout(()=>{pending.delete(id);reject(Error('La conexión con Lido tardó demasiado.'));},8500);
  pending.set(id,{resolve,reject,timeout,sent});post({type:'hitty:lido-request',id,action,params:{...params,seq:++seq}});
 });}
 window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.origin!==parentOrigin||event.data?.type!=='hitty:lido-response')return;
  const m=event.data,p=pending.get(m.id);if(!p)return;clearTimeout(p.timeout);pending.delete(m.id);
  if(m.ok){m.data.received=performance.now();m.data.rtt=(performance.now()-p.sent)/1000;p.resolve(m.data);}else p.reject(Object.assign(Error(m.data?.error||'No se pudo abrir el Lido.'),{status:m.status}));
 });
 function accept(data){
  if(!shell||state&&data.now<state.now)return;
  const own=me(),incoming=data.players.find(p=>p.id===data.me);
  seq=Math.max(seq,incoming?.seq||0);
  const measured=data.now+Math.min(.5,data.rtt/2)-data.received/1000;
  offset=clockReady?offset+(measured-offset)*.08:measured;clockReady=true;
  if(incoming){const index=data.players.indexOf(incoming);data.players[index]=lidoReconcile(own,incoming,clock());}
  state=data;diveMotion.receive(data.dive,data.tick??data.now,clock(),!!(data.dive&&String(data.dive.user)===String(data.me)));update();
 }
 async function act(action,params={}){
  const token=generation;if(!shell||commands>=3)return;commands++;
  try{const data=await request(action,params);if(token===generation){accept(data);status('');return data;}}
  catch(e){if(token===generation)status(e.message);}finally{if(token===generation){commands--;if(pendingMove){const tile=pendingMove;pendingMove=null;move(tile);}}}
 }
 async function poll(){
  if(!shell||polling||commands>=3)return;polling=true;const token=generation;
  try{const data=await request('state',diving()?{running:heldKeys.size>0,revision:runRevision}:{});if(token===generation){accept(data);status('');}}
  catch(e){if(token===generation)status(e.message);}
  finally{if(token===generation)polling=false;}
 }
 function avatar(figure,direction,part,action='std',frame=0){
  const key=avatars.key(figure,direction,part,action,frame),fallback=()=>avatars.get(key,figure,direction,part);if(avatars.has(key)||loading.has(key))return fallback();
  const manager=Nitro.instance?.avatar;if(!manager?.isReady)return fallback();loading.add(key);let imageObject;
  try{
   imageObject=manager.createAvatarImage(figure,'h',null,{disposed:false,resetFigure:()=>loading.delete(key),dispose(){}});
   if(!imageObject||imageObject.isPlaceholder()){loading.delete(key);return fallback();}
   imageObject.setDirection('full',direction);imageObject.setDirection('head',direction);imageObject.initActionAppends();imageObject.appendAction('posture',action);imageObject.endActionAppends();if(frame)imageObject.updateAnimationByFrames(frame);
   const image=imageObject.getCroppedImage(part);
   if(!image?.src){loading.delete(key);return fallback();}
   const ready=()=>{
    try{
     const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const g=c.getContext('2d');g.drawImage(image,0,0);
     const pixels=g.getImageData(0,0,c.width,c.height).data;let l=c.width,t=c.height,r=-1,b=-1;const colors=new Map();
     for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const i=(y*c.width+x)*4;if(!pixels[i+3])continue;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);const [rr,gg,bb]=pixels.slice(i,i+3);if(rr>110&&rr>gg&&gg>bb&&rr-bb>30){const k=[rr,gg,bb].map(v=>v.toString(16).padStart(2,'0')).join('');colors.set(k,(colors.get(k)||0)+1);}}
     if(r>=l){const crop=document.createElement('canvas');crop.width=r-l+1;crop.height=b-t+1;crop.getContext('2d').drawImage(c,l,t,crop.width,crop.height,0,0,crop.width,crop.height);avatars.put(key,figure,direction,part,{image:crop,crop:{x:l,y:t,canvasWidth:c.width,canvasHeight:c.height},skin:'#'+([...colors].sort((a,b)=>b[1]-a[1])[0]?.[0]||'efc994')});}
    }finally{loading.delete(key);}
   };
   image.onerror=()=>loading.delete(key);if(image.complete&&image.naturalWidth)ready();else image.onload=ready;
  }catch(error){loading.delete(key);}finally{imageObject?.dispose();}
  return fallback();
 }
 function update(){
  const p=me();if(!p||!shell)return;const ownDive=diving(),d=state.dive,queue=state.queue.indexOf(state.me);
  document.documentElement.classList.toggle('hitty-lido-diving',!!ownDive&&d.phase!=='splash');
  shell.querySelector('canvas').setAttribute('aria-label',ownDive&&d.view==='tower'?'Trampolín de Lido':p.area==='pool'?'Piscina de Habbo Lido':'Piscina de Lido Diving');
  const maneuvers=shell.querySelector('[data-maneuvers]');maneuvers.hidden=!ownDive||d.phase==='lift'||d.phase==='splash';
  const touchDive=shell.querySelector('.lido-touch-dive');if(touchDive)touchDive.hidden=!ownDive||!['run','lift'].includes(d.phase);
  if(!ownDive||!['run','lift'].includes(d.phase))stopHeld();
  if(p.suitPrompt&&p.suitPrompt!==lastSuitPrompt){lastSuitPrompt=p.suitPrompt;shell.querySelector('[data-suits]').hidden=false;}
  const last=state.lastDive,rating=shell.querySelector('[data-rating]');rating.hidden=!last||String(last.user)===String(state.me)||clock()>last.until||p.area!=='diving';
  if(!rating.hidden){rating.querySelector('strong').textContent='Puntúa el salto de '+last.name;for(const b of rating.querySelectorAll('[data-vote]'))b.classList.toggle('selected',Number(b.dataset.vote)===last.votes[String(state.me)]);}
 }
 function control(action,params){
  if(action==='run'){for(let i=controls.length-1;i>=0;i--)if(controls[i].action==='run')controls.splice(i,1);}
  controls.push({action,params});pumpControls();
 }
 async function pumpControls(){
  if(pumping||!shell||!controls.length)return;pumping=true;const token=generation;
  const command=controls.shift();try{await act(command.action,command.params);}finally{if(token===generation){pumping=false;pumpControls();}}
 }
 function key(key){if(!diving())return;diveMotion.input(key,null,clock());control('key',{key});}
 function setRunning(pressed){runRevision++;diveMotion.input('run',pressed,clock());control('run',{pressed,revision:runRevision});}
 function stopHeld(){if(heldKeys.size){heldKeys.clear();setRunning(false);}}

 async function open(){
  if(shell)return;generation++;const token=generation;state=null;seq=0;lastClock=0;clockReady=false;pendingMove=null;suitIntent=null;lastSuitPrompt=0;heldKeys.clear();controls.length=0;pumping=false;runRevision=0;diveMotion.receive(null,0,0,false);diveMotion.held=false;
  document.documentElement.classList.add('hitty-lido-mode');
  for(const [icon,label] of [['home','Salas']]){const b=document.querySelector(`.rpg-auxiliary [data-icon=${icon}]`);if(b){hudLabels.set(b,{title:b.title,label:b.getAttribute('aria-label')});b.title=label;b.setAttribute('aria-label',label);}}
  shell=document.createElement('section');shell.className='lido-room';shell.setAttribute('role','dialog');shell.setAttribute('aria-label','Lido Diving');
  shell.innerHTML=`<canvas tabindex="0" class="lido-canvas" aria-label="Piscina y trampolín de Lido Diving"></canvas><div class="lido-status" data-status role="status"></div><div class="lido-suits" data-suits hidden><strong>Elige tu bañador</strong><div>${['#de3d35','#48a9df','#e8cd36','#5cab49','#9c5ec4'].map((color,i)=>`<button data-suit="${color}" style="--suit:${color}" aria-label="Bañador ${['rojo','azul','amarillo','verde','violeta'][i]}"></button>`).join('')}</div><button data-remove-suit>Volver a mi ropa</button><button data-close-suit>Cerrar</button></div><div class="lido-maneuvers" data-maneuvers hidden>${[['w','Estrella'],['e','Guitarra'],['a','Músculos'],['s','Giro'],['d','Bomba'],['z','Puñetazo'],['x','Clavado']].map(([k,label])=>`<button data-key="${k}">${label}<kbd>${k.toUpperCase()}</kbd></button>`).join('')}</div><div class="lido-rating" data-rating hidden><strong></strong><div>${Array.from({length:10},(_,i)=>`<button data-vote="${i+1}">${i+1}</button>`).join('')}</div></div>`;
  shell.innerHTML='<header class="lido-window-header"><strong>Lido Diving</strong><button class="lido-window-close" data-close-lido aria-label="Cerrar Lido Diving">×</button></header><div class="lido-window-content">'+shell.innerHTML+'</div>';
  const touchControls=document.createElement('div');touchControls.className='lido-touch-dive';touchControls.hidden=true;
  touchControls.innerHTML='<button type="button">Correr</button><button type="button">Saltar</button>';
  const [run,jump]=touchControls.children;
  run.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();run.setPointerCapture(e.pointerId);if(!heldKeys.size)setRunning(true);heldKeys.add('touch-run');};
  const releaseRun=()=>{if(heldKeys.delete('touch-run')&&!heldKeys.size)setRunning(false);};
  run.onpointerup=run.onpointercancel=run.onlostpointercapture=releaseRun;
  jump.onclick=()=>key('space');
  if(!document.documentElement.classList.contains('hitty-mobile-app'))shell.querySelector('.lido-window-content').append(touchControls);
  document.body.append(shell);endPresentation=presentMobileGame(shell);windowLayout='';fitWindow();
  for(const type of ['pointerdown','pointerup','pointermove','mousedown','mouseup','mousemove','click','dblclick','wheel','contextmenu'])shell.addEventListener(type,e=>e.stopPropagation());
  shell.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.hasAttribute('data-close-lido')){close();return;}
   if(b.hasAttribute('data-close-suit')){shell.querySelector('[data-suits]').hidden=true;suitIntent=null;}
   else if(b.dataset.suit){
    const intent=suitIntent;suitIntent=null;shell.querySelector('[data-suits]').hidden=true;
    act('swimsuit',{suit:b.dataset.suit}).then(data=>{if(data&&intent&&me()?.area===intent.area&&me()?.swimsuit)move(intent.tile);});
   }else if(b.hasAttribute('data-remove-suit')){act('swimsuit',{remove:true});shell.querySelector('[data-suits]').hidden=true;suitIntent=null;}
   else if(b.dataset.key)key(b.dataset.key);
   else if(b.dataset.vote)act('rate',{value:Number(b.dataset.vote),diveId:state.lastDive.id});

  });
  const canvas=shell.querySelector('canvas');canvas.addEventListener('pointermove',e=>{if(renderer)renderer.hover=renderer.tile(e.clientX,e.clientY);});canvas.addEventListener('pointerleave',()=>{if(renderer)renderer.hover=null;});
  canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0||!renderer||diving())return;canvas.focus({preventScroll:true});const p=me(),tile=renderer.tile(e.clientX,e.clientY);if(!p||!tile)return;
   if(tile.z<7&&!p.swimsuit){if(e.pointerType==='touch'){suitIntent={area:p.area,tile};shell.querySelector('[data-suits]').hidden=false;}return;}
   move(tile);
  });
  canvas.addEventListener('dblclick',e=>{
   if(!renderer||diving())return;const p=me(),tile=renderer.tile(e.clientX,e.clientY);
   if(p&&tile&&tile.z<7&&!p.swimsuit){suitIntent={area:p.area,tile};shell.querySelector('[data-suits]').hidden=false;}
  });
  try{assets??=await loadLidoAssets();if(!shell||token!==generation)return;renderer=new LidoRenderer(canvas,assets,avatar);await poll();}
  catch(error){if(token===generation)status(error.message);}
  const draw=time=>{if(!shell||token!==generation)return;raf=requestAnimationFrame(draw);if(!document.hidden&&renderer&&state&&time-lastDraw>=(touch.matches?30:16)){lastDraw=time;fitWindow();const now=clock();renderer.draw({...state,dive:diveMotion.sample(now)??state.dive},now);}};raf=requestAnimationFrame(draw);pollTimer=setInterval(()=>{poll();update();},250);
 }
 function move(tile){
  if(commands>=3){pendingMove=tile;return;}
  const p=me();if(!p||diving())return;
  const prediction=lidoRetarget(assets.rooms[p.area],p,clock(),tile.x,tile.y);
  if(prediction)Object.assign(p,prediction,{seq:seq+1});
  act('move',{x:tile.x,y:tile.y});
 }
 function close(){
  endPresentation?.();endPresentation=null;
  if(!shell)return;post({type:'hitty:lido-request',id:crypto.randomUUID(),action:'leave',params:{seq:++seq}});generation++;heldKeys.clear();controls.length=0;pumping=false;diveMotion.receive(null,0,0,false);cancelAnimationFrame(raf);clearInterval(pollTimer);pollTimer=0;shell.remove();shell=null;renderer=null;state=null;polling=false;commands=0;pendingMove=null;
  for(const p of pending.values()){clearTimeout(p.timeout);p.reject(Error('Sala cerrada.'));}pending.clear();for(const [b,v] of hudLabels){b.title=v.title;b.setAttribute('aria-label',v.label);}hudLabels.clear();document.documentElement.classList.remove('hitty-lido-mode','hitty-lido-diving');
 }
 document.addEventListener('keydown',event=>{
  if(!shell)return;
  if(event.target.closest('.nitro-chat-input-container')){event.preventDefault();event.stopImmediatePropagation();return;}
  if(event.target.closest('input,textarea,select,[contenteditable="true"]'))return;
  if(diving()&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();stopHeld();act('cancel');return;}
  const value=event.code==='Space'?'space':event.key.toLowerCase();
  if(diving()&&['a','d','w','e','s','z','x','space'].includes(value)){
   event.preventDefault();event.stopImmediatePropagation();if(event.repeat)return;
   if(['a','d'].includes(value)&&['run','lift'].includes(diveMotion.sample(clock())?.phase||state.dive.phase)){
    const wasRunning=heldKeys.size>0;heldKeys.add(value);if(!wasRunning)setRunning(true);
   }else key(value);
  }else if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&(event.key.length===1||event.key==='Enter')){event.preventDefault();event.stopImmediatePropagation();}
 },true);
 document.addEventListener('keyup',event=>{const k=event.key.toLowerCase();if(heldKeys.delete(k)&&!heldKeys.size)setRunning(false);},true);
 window.addEventListener('blur',stopHeld);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopHeld();});
 document.addEventListener('hitty:open-lido',open);
 window.addEventListener('pagehide',close,{once:true});
}

/* Hitty build: hitty-lido-2026.12.12 */
