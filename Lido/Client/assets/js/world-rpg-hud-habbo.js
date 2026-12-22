import {N as Nitro} from '../nitro-renderer.edf40803.js';
import {bindStepCadence} from './world-step-cadence.js?v=8';
import {bindMountedActors,prepareMountedEffect} from './world-mounted.js?v=6';
import {WorldCartography,drawHeading} from './world-cartography.js?v=13';
import {createWorldPowers,WORLD_POWERS} from './world-powers.js?v=71';
import {createPowerBudget} from './world-power-budget.js?v=20';
import {predictedMana} from './world-vitals.js?v=2';
import {bindBasicAttackInput} from './world-basic-attack-input.js?v=11';
import {createPointerNavigation} from './world-pointer-navigation.js?v=13';
import {createLocalMovement,nativeMovementLocation} from './world-local-movement.js?v=16';
import {mountEquipment} from './world-equipment.js?v=25';
import {mountWorldPokemon} from './world-pokemon.js?v=6';
import {mountWorldFps} from './world-fps.js?v=1';
import {bindCombatNavigation} from './world-combat-navigation.js?v=1';
import {createWorldLighting} from './world-lighting.js?v=3';
import {bindPowerBar} from './world-power-bar.js?v=3';
import {bindPowerKeys} from './world-power-keys.js?v=1';
import {mountRoomBuilder} from './world-room-builder.js?v=4';
import {createHudAction,hudIcon} from './hitty-hud-icons.js?v=3';
import {mountWorldDock} from './hitty-world-dock.js?v=9';
import {mountTouchPowers} from './hitty-touch-powers.js?v=2';

// Habbo pixel components over the original web client. No second WebGL.
export function mountRpgHud(post,parentOrigin){
 const html=document.documentElement,web=!html.classList.contains('hitty-mobile-app'),touch=matchMedia('(pointer: coarse)');
 const startup=web?new Promise(resolve=>window.addEventListener('hitty:client-ready',resolve,{once:true})):undefined;
 let worldDock,radial,armedPower=null,touchTarget=null,inWorld=false,lastMinimapDraw=0;
 const assets='/assets/images/habbo-rpg-exact/',art='/assets/images/hitty-godot/icons/',names={park:'Jardines de la plaza',forest:'Bosque Verde',woodland:'Bosque Antiguo',snow:'Cumbres Nevadas',desert:'Desierto Dorado',ruins:'Ruinas del Este',meadow:'Praderas del Sur',kingdom:'Tierras de la Corona',highlands:'Altos del Centinela',volcanic:'Páramo de Ceniza',swamp:'Marismas del Sauce',farmland:'Vega de los Molinos',autumn:'Bosque de Ámbar',graveyard:'Necrópolis del Ocaso',coast:'Costa de las Velas'};
 const root=document.createElement('div');root.className='rpg-overlay';
 root.innerHTML=`<section class="rpg-identity" aria-label="Tu personaje"><button class="rpg-portrait" title="Cambiar mi ropa" aria-label="Cambiar mi ropa"><img alt="Tu avatar"><span class="rpg-level">1</span></button><div class="rpg-identity-details"><strong class="rpg-player-name">Conectando…</strong><div class="rpg-status-bar rpg-health" aria-label="Vida"><span></span><b>— / —</b></div><div class="rpg-status-bar rpg-mana" aria-label="Maná"><span></span><b>— / —</b></div><small class="rpg-location">Hitty World</small></div><button class="rpg-character-menu" aria-label="Acciones de tu avatar" title="Acciones de tu avatar"><img src="/assets/images/hitty-godot/icons/icon-menu.png" alt=""></button></section>
 <section class="rpg-minimap" aria-label="Minimapa"><time class="rpg-world-clock" aria-label="Hora global del mundo">--:--</time><header><strong>Hitty World</strong></header><button class="rpg-daylight" aria-label="Hora del mundo"><img src="/assets/images/hitty-godot/icons/icon-sun.png" alt=""></button><div class="rpg-compass-ring"><button class="rpg-minimap-open" aria-label="Ver mapa completo"><canvas width="256" height="256" role="img" aria-label="Carta del terreno cercano"></canvas></button><button class="rpg-zoom-in" aria-label="Acercar minimapa"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14 M12 5v14"/></svg></button><button class="rpg-zoom-out" aria-label="Alejar minimapa"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/></svg></button><button class="rpg-mini-help" aria-label="Ayuda"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 8a3 3 0 1 1 4 3c-1 1-1 1-1 3 M12 18h.01"/></svg></button></div></section>
 <section class="rpg-dock" aria-label="Barra RPG"><div class="rpg-buffs" aria-label="Pasivas activas"></div><div class="rpg-abilities" role="toolbar" aria-label="Habilidades y acceso rápido"></div><div class="rpg-navigation" role="toolbar" aria-label="Navegación"></div></section>
 <nav class="rpg-auxiliary" aria-label="Viajes y comunidad"></nav>
 <section class="rpg-actions-menu" hidden aria-label="Acciones"><header>Acciones de tu avatar</header><div></div></section><div class="rpg-crest" aria-hidden="true">H</div>`;
 const buffStyle=document.createElement('style');buffStyle.textContent=`.rpg-buffs{position:absolute;left:10%;bottom:calc(100% + 7px);display:flex;gap:5px}.rpg-buff{position:relative;width:32px;height:32px;border:2px solid #cca95b;background:#13212d;box-shadow:inset 0 0 0 1px #000,0 2px 3px #0008;image-rendering:pixelated}.rpg-buff img{width:100%;height:100%;display:block;object-fit:fill!important;object-position:center;pointer-events:none}.rpg-buff::after{content:'';position:absolute;inset:0;background:conic-gradient(from 0deg,#060913bb calc((1 - var(--remaining))*1turn),transparent 0)}.rpg-buff b{position:absolute;z-index:1;bottom:-4px;right:1px;color:#fff;font:bold 10px/1.2 Arial;text-shadow:1px 1px #000,-1px -1px #000}.rpg-buffs:empty{display:none}`;document.head.append(buffStyle);
 document.body.append(root);
 const q=s=>root.querySelector(s),native=()=>Nitro.instance,engine=()=>native()?.roomEngine,session=()=>{const e=engine();return e&&native().roomSessionManager.getSession(e.activeRoomId);};
 const lighting=createWorldLighting(native,web?{updateInterval:touch.matches?66:32,maskResolution:touch.matches ? .35 : .5}:undefined);window.__hittyDayNight=lighting;
 const pokemon=mountWorldPokemon(post,parentOrigin),equipment=mountEquipment(post,parentOrigin,pokemon),disposeFps=mountWorldFps(native);
 const inventory=()=>equipment.outdoor()?equipment.openInventory():document.querySelector('.nitro-toolbar .icon-inventory')?.click(),friends=()=>document.querySelector('.nitro-toolbar .icon-friendall')?.click(),catalog=()=>native()?.createLinkEvent('catalog/toggle'),settings=()=>native()?.createLinkEvent('user-settings/toggle'),help=()=>native()?.createLinkEvent('help/show'),achievements=()=>native()?.createLinkEvent('achievements/toggle'),map=()=>post({type:'hitty:map'}),plaza=()=>post({type:'hitty:plaza'}),home=()=>post({type:'hitty:home'}),own=()=>native()?.createLinkEvent('navigator/search/hotel_view');
 let dance=false,sit=false,atlas=null,zoom=1,figure='',lastPortrait=0,lastMeta=0,lastLayer=0,raf=0,layerRoom=null,anchor=null,layerPoint=null,vitals=null,vitalsAt=0,wasLanding=false;
 const canvas=q('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 function button(parent,label,icon,action,key,disabled=false){const b=document.createElement('button');b.type='button';b.className='rpg-slot';b.dataset.icon=icon;b.title=label+(key?" (Alt+"+key+")":"");b.setAttribute('aria-label',label);const supported=['water','nature','fire','arcane','heal','lightning','frost','earth','shield','backpack','star','horse','home','party','settings','trophy','map'];const src=hudIcon(icon)||(supported.includes(icon)&&icon!=='star'&&icon!=='map'?art+'icon-'+icon+'.png':supported.includes(icon)?assets+'icon-'+icon+'.png?v=2':'/assets/images/habbo-rpg/icon-'+icon+'.svg?v=3');b.innerHTML=`<img src="${src}" alt="">${key?`<kbd>${key}</kbd>`:''}`;b.disabled=disabled;b.onclick=action;parent.append(b);return b;}
 const actionsMenu=()=>{q('.rpg-actions-menu').hidden=!q('.rpg-actions-menu').hidden;};
 for(const [label,icon,action] of [['Saludar','water',()=>session()?.sendExpressionMessage(1)],['Bailar','nature',()=>{dance=!dance;session()?.sendDanceMessage(dance?1:0);}],['Sentarse / levantarse','heal',()=>{sit=!sit;session()?.sendPostureMessage(sit?'sit':'std');}],['Cámara','tools',()=>document.querySelector('.nitro-toolbar .icon-camera')?.click()],['Tienda','catalog',catalog]])button(q('.rpg-actions-menu div'),label,icon,action);
 const powers=[['Fireball azul','water'],['Naturaleza','nature'],['Fuego','fire'],['Arcano','arcane'],['Curación','heal'],['Relámpago','lightning'],['Escarcha','frost'],['Tierra','earth'],['Escudo','shield']];
 const powerButtons=new Map();
 const worldPowers=createWorldPowers(native,(key,state)=>{
  const control=powerButtons.get(key);if(!control)return;
  if(control.dataset.ready!==String(state.ready))control.dataset.ready=String(state.ready);
  const disabled=!state.ready||budget.cooldown(key).blocked;if(control.disabled!==disabled)control.disabled=disabled;
  if(control.classList.contains('is-casting')!==Boolean(state.active))control.classList.toggle('is-casting',Boolean(state.active));
  const phase=state.phase||(!state.active?'':control.dataset.phase);if(control.dataset.phase!==phase)control.dataset.phase=phase;
  if(WORLD_POWERS[key].persistent&&control.getAttribute('aria-pressed')!==String(state.active))control.setAttribute('aria-pressed',String(state.active));
 },{startup,compact:web&&touch.matches});
 const budget=createPowerBudget(post,parentOrigin,worldPowers,data=>{if(data){vitals=data;vitalsAt=performance.now();lastMeta=0;}});
 let navigationManager=null,unbindCombatNavigation=null;
 const localMovement=createLocalMovement(native);window.__hittyLocalMovement=localMovement;
 const attackKey=()=>atlas?.identity?.class==='mage'?10:11;
 const basicAttack=target=>{const key=attackKey();if(worldPowers.isReady(key))budget.toggle(key,target);};
 const aimedOnTouch=new Set([1,2,3,7]);
 function clearAim(){powerButtons.get(armedPower)?.classList.remove('is-aimed');armedPower=null;worldDock?.aiming();}
 function usePower(key,event){
  touchTarget=null;
  if(!worldPowers.isReady(key))return;
  if(!worldDock||!(event?.pointerType==='touch'||touch.matches)||!aimedOnTouch.has(key)){budget.toggle(key);return;}
  const cancel=armedPower===key;clearAim();if(cancel)return;
  armedPower=key;powerButtons.get(key)?.classList.add('is-aimed');worldDock.aiming(key>9?'Ataque':WORLD_POWERS[key].name);
 }
 function castTouch(){
  touchTarget=null;
  if(armedPower!==null){const key=armedPower;clearAim();budget.toggle(key);return true;}
  if(!radial)return false;
  const aim=worldPowers.aim(),targetId=worldPowers.target();
  if(targetId===null||!aim)return false;
  touchTarget={targetId,room:engine()?.activeRoomId,deadline:performance.now()+6500,lastStep:null};
  updateTouchTarget(performance.now());
  return true;
 }
 function updateTouchTarget(time){
  const pending=touchTarget;
  if(!pending)return;
  const e=engine(),room=e?.activeRoomId,own=session();
  const enemy=worldPowers.enemyPosition(pending.targetId);
  const pos=own&&nativeMovementLocation(e.getRoomObject(room,own.ownRoomIndex,100));
  if(room!==pending.room||time>pending.deadline||!enemy||enemy.health<=0||!pos){touchTarget=null;return;}
  const x=Math.round(pos.x),y=Math.round(pos.y),radius=enemy.radius||0;
  const target=[Math.max(enemy.x-radius,Math.min(enemy.x+radius,x)),Math.max(enemy.y-radius,Math.min(enemy.y+radius,y))];
  const distance=Math.max(Math.abs(x-target[0]),Math.abs(y-target[1]));
  const reach=attackKey()===11?1:12;
  if(distance>0&&distance<=reach){
   const cooldown=budget.cooldown(attackKey());
   if(cooldown.blocked||!worldPowers.isReady(attackKey()))return;
   touchTarget=null;basicAttack({aim:target,targetId:pending.targetId});return;
  }
  const geometry=e.getLegacyWallGeometry(room);
  const dx=Math.sign(x-target[0])||(!distance?1:0),dy=Math.sign(y-target[1]);
  const step=[target[0]+dx,target[1]+dy],id=step.join(',');
  if(id===pending.lastStep||!geometry?.isRoomTile(...step))return;
  pending.lastStep=id;
  localMovement.offer({x:step[0],y:step[1]});
  e._roomObjectEventHandler.sendWalkUpdate(...step);
 }
 powers.forEach(([label,icon],i)=>{const key=i+1,config=WORLD_POWERS[key];
  const control=button(q('.rpg-abilities'),config?config.name:label+' · poder bloqueado',icon,config?event=>usePower(key,event):null,String(key),true);
  if(config){control.insertAdjacentHTML('beforeend','<span class="rpg-active-glow" aria-hidden="true"><i class="hlt hlt-white"></i><i class="hlt hlt-yellow"></i><i class="spk-wrap">'+Array.from({length:8},(_,j)=>`<i class="spk" style="--spoke:${j}"></i>`).join('')+'</i></span>');}
  control.insertAdjacentHTML('beforeend','<span class="rpg-cooldown" aria-hidden="true"></span>');
  if(config){control.title=config.name+' ('+key+')'+(config.timed?' · duración: '+config.duration/1000+' segundos · 10 de maná':config.persistent?' · activar / desactivar · 1,3 maná/s':' · 10 de maná'+([1,2,3,7].includes(key)?' · apunta con el mouse · alcance: 12 casillas':''));if(config.persistent)control.setAttribute('aria-pressed','false');}
  powerButtons.set(key,control);
 });
 const powerBar=bindPowerBar(q('.rpg-abilities'),powerButtons,{getAccount:()=>native()?.sessionDataManager?.userId||atlas?.identity?.userId,onSave:order=>post({type:'hitty:power-order-save',order})});
 window.addEventListener('message',event=>{if(event.source===window.parent&&event.origin===parentOrigin&&event.data?.type==='hitty:power-order-saved')powerBar.reconcile(event.data.identity,true);});
 for(let i=0;i<powers.length;i++){const slot=document.createElement('span');slot.className='rpg-empty-slot';slot.setAttribute('aria-hidden','true');q('.rpg-navigation').append(slot);}
 for(const [label,icon,action] of [['Todas las salas','home',own],['Amigos','party',friends],['Logros','trophy',achievements],['Ajustes','settings',settings]]){
  q('.rpg-auxiliary').append(createHudAction(label,icon,action));
 }
 const builderButton=button(q('.rpg-actions-menu div'),'Constructor de salas','builder',()=>{});builderButton.querySelector('img').src='/assets/img/builderstool.png';
 const disposeBuilder=mountRoomBuilder(native,builderButton,post,parentOrigin);window.addEventListener('pagehide',disposeBuilder,{once:true});
 const bag=button(q('.rpg-dock'),'Inventario','backpack',inventory);bag.classList.add('rpg-dock-lead','rpg-dock-inventory');
 const horse=button(q('.rpg-dock'),'Mi caballo','horse',()=>post({type:'hitty:mount'}));horse.classList.add('rpg-dock-horse');
 const logout=document.createElement('button');logout.type='button';logout.className='rpg-mini-logout';logout.setAttribute('aria-label','Cerrar sesión');logout.title='Cerrar sesión';logout.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H5v16h5 M9 12h11m-4-4 4 4-4 4"/></svg>';logout.onclick=()=>post({type:'hitty:logout'});q('.rpg-compass-ring').append(logout);
 q('.rpg-character-menu').onclick=actionsMenu;
 q('.rpg-portrait').ondblclick=inventory;q('.rpg-portrait').onclick=event=>{if(event.detail===0)inventory();};q('.rpg-portrait').title='Mi equipo (doble clic)';q('.rpg-portrait').setAttribute('aria-label','Mi equipo');q('.rpg-minimap-open').onclick=map;q('.rpg-mini-help').onclick=help;q('.rpg-daylight').disabled=true;
 if(web&&html.classList.contains('hitty-touch-web'))radial=mountTouchPowers(root,powerButtons,q('.rpg-dock'),()=>native()?.sessionDataManager?.userId);
 if(web)worldDock=mountWorldDock(root,()=>{touchTarget=null;clearAim();},()=>radial?.close());
 const unbindBasicAttack=bindBasicAttackInput(()=>native()?.application?.renderer?.view,()=>worldPowers.available(),basicAttack,createPointerNavigation(native,localMovement),castTouch);
 const equipmentStyle=document.createElement('link');equipmentStyle.rel='stylesheet';equipmentStyle.href='/assets/css/world-equipment.css?v=17';document.head.append(equipmentStyle);
 document.addEventListener('click',event=>{if(!equipment.outdoor())return;const control=event.target.closest('.nitro-toolbar .icon-inventory,.nitro-toolbar .icon-catalog');if(!control)return;event.preventDefault();event.stopImmediatePropagation();control.classList.contains('icon-catalog')?equipment.openCatalog():equipment.openInventory();},true);
 q('.rpg-zoom-in').onclick=()=>{zoom=Math.min(2.5,zoom+.25);lastLayer=0;};q('.rpg-zoom-out').onclick=()=>{zoom=Math.max(.5,zoom-.25);lastLayer=0;};
 const unbindPowerKeys=bindPowerKeys(window,{bar:powerBar,available:()=>worldPowers.available(),parent:window.parent,origin:parentOrigin});
 window.addEventListener('keydown',e=>{if(document.documentElement.classList.contains('hitty-room-mode'))return;if(e.key.toLowerCase()==='m'&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.closest('input,textarea,select,[contenteditable=true]')){e.preventDefault();e.stopImmediatePropagation();map();}},true);
 window.addEventListener('message',e=>{if(e.source===window.parent&&e.origin===parentOrigin&&e.data?.type==='hitty:atlas'){atlas=e.data.atlas;lighting.ingest(atlas.clock);worldPowers.ingestCombat(atlas.combat);if(Number.isFinite(atlas.combat?.health))atlas.profile.health=atlas.combat.health;worldPowers.ingest(atlas.powerEvents,atlas.profile.serverTime);budget.reconcile(atlas.profile);if(!vitals||atlas.profile.serverTime>=vitals.serverTime){vitals=atlas.profile;vitalsAt=performance.now();}chart?.update(atlas.cells);lastMeta=0;horse.setAttribute('aria-pressed',String(!!atlas.identity?.horse?.mounted));horse.title=atlas.identity?.horse?.mounted?'Bajar de '+atlas.identity.horse.name:'Mi caballo';}});
 function portrait(n,time){const current=n.sessionDataManager.figure;if(!current||current===figure||time-lastPortrait<3000)return;lastPortrait=time;const avatar=n.avatar.createAvatarImage(current,'h');if(!avatar)return;avatar.setDirection('head',4);const crop=avatar.getCroppedImage('head');if(crop?.src&&!avatar.isPlaceholder()){const show=()=>{const c=document.createElement('canvas');c.width=crop.width;c.height=crop.height;const g=c.getContext('2d');g.drawImage(crop,0,0);const data=g.getImageData(0,0,c.width,c.height).data;let l=c.width,t=c.height,r=0,b=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(data[(y*c.width+x)*4+3]){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}if(r<l)return;const face=document.createElement('canvas');face.width=r-l+5;face.height=b-t+5;face.getContext('2d').drawImage(crop,l,t,r-l+1,b-t+1,2,2,r-l+1,b-t+1);const faceUrl=face.toDataURL();q('.rpg-portrait img').src=faceUrl;};crop.onload=show;if(crop.complete)show();figure=current;}avatar.dispose();}
 function metadata(n,outdoor,p,time){
  powerBar.refreshAccount();
  if(time-lastMeta>=500&&atlas?.identity)powerBar.reconcile(atlas.identity);
  if(time-lastMeta<500)return;lastMeta=time;const x=outdoor?p.x:Number(atlas?.position?.world_x??640),y=outdoor?p.y:Number(atlas?.position?.world_y??400),cell=atlas?.cells?.find(c=>c.cx===Math.floor(x/32)&&c.cy===Math.floor(y/32)),name=outdoor?(names[cell?.biome]||'Hitty World'):n.roomEngine.getRoomInstanceModelName(n.roomEngine.activeRoomId)?.startsWith('hitty_dungeon_')?'Cripta del Mono diabólico':'Interior';
  const mapLabel=q('.rpg-minimap header strong');if(mapLabel.textContent!==name||!mapLabel.style.fontSize){mapLabel.textContent=name;mapLabel.style.fontSize='7.9cqw';const size=parseFloat(getComputedStyle(mapLabel).fontSize);mapLabel.style.fontSize=Math.min(size,size*mapLabel.clientWidth/Math.max(mapLabel.clientWidth,mapLabel.scrollWidth))+'px';}q('.rpg-location').textContent=name;q('.rpg-player-name').textContent=n.sessionDataManager.userName||'Conectando…';
  const stats=atlas?.profile;if(stats){q('.rpg-level').textContent=stats.level;const v=vitals||stats,elapsed=Math.min(3,(time-vitalsAt)/1000),mana=predictedMana(v,elapsed);for(const [kind,val,max] of [['health',v.health,v.max_health],['mana',mana,v.max_mana]]){q(`.rpg-${kind} b`).textContent=`${val.toLocaleString('es-PE',{maximumFractionDigits:kind==='mana'?1:0})} / ${max.toLocaleString('es-PE')}`;q(`.rpg-${kind} span`).style.width=Math.max(0,Math.min(100,val/max*100))+'%';}}
  const sky=lighting.sample(time),clock=q('.rpg-world-clock');clock.textContent=sky.label;clock.dateTime=sky.ready?sky.label:'';clock.title='Hora global · '+sky.phase+' · un día completo dura 60 minutos';q('.rpg-daylight img').src=art+'icon-'+(sky.hour>=7&&sky.hour<19.5?'sun':'moon')+'.png';q('.rpg-daylight').setAttribute('aria-label',sky.phase);q('.rpg-zoom-in').disabled=zoom>=2.5;q('.rpg-zoom-out').disabled=zoom<=.5;portrait(n,time);
 }
 let chart,heading=0,previous=null,lastDraw=0,lastBind=0,lastHeading=null,lastMinimap=null;
 function initChart(){
  chart=new WorldCartography('/assets/images/rpg/continent-plan-v5.json?v=8',{maxScale:web&&touch.matches ? .75 : 2});
  chart.ready.then(()=>{chart.update(atlas?.cells);lastMinimap=null;});
 }
 if(startup)startup.then(initChart);else initChart();
 function drawMinimap(room,p){
  if(!chart)return;
  const portals=atlas?.portals||[],key=[room,p.x,p.y,zoom,heading,chart.key,portals.map(v=>[v.x,v.y,v.unlocked].join(',')).join(';')].join('|');
  if(key===lastMinimap)return;lastMinimap=key;const span=96/zoom;
  chart.draw(ctx,p.x-span/2,p.y-span/2,span,span);
  for(const portal of portals){const x=128+(portal.x-p.x)*256/span,y=128+(portal.y-p.y)*256/span;ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle=portal.unlocked?'#70dcf8':'#756b58';ctx.fill();ctx.strokeStyle='#3a2b19';ctx.stroke();}
  drawHeading(ctx,128,128,heading,10);
 }
 let lastBuff=0,powersApplication=null;
 const renderPowers=()=>worldPowers.render(performance.now());
 function attachPowerRendering(){const app=native()?.application;if(!app?.ticker||app===powersApplication)return;powersApplication?.ticker.remove(renderPowers);powersApplication=app;app.ticker.add(renderPowers,null,-10);}
 function drawCooldowns(time){for(const [key,control] of powerButtons){const state=budget.cooldown(key,time),disabled=control.dataset.ready!=='true'||state.blocked;if(control.disabled!==disabled)control.disabled=disabled;if(control.classList.contains('is-cooldown')!==state.blocked)control.classList.toggle('is-cooldown',state.blocked);if(state.blocked){const angle=(state.ratio*360).toFixed(1)+'deg';if(control.style.getPropertyValue('--cooldown-angle')!==angle)control.style.setProperty('--cooldown-angle',angle);}}}
 function drawBuffs(time){if(time-lastBuff<100)return;lastBuff=time;const buffs=worldPowers.buffs(time),host=q('.rpg-buffs'),active=new Set(buffs.map(b=>String(b.power)));for(const node of host.children)if(!active.has(node.dataset.power))node.remove();for(const b of buffs){let node=host.querySelector(`[data-power="${b.power}"]`);if(!node){node=document.createElement('div');node.className='rpg-buff';node.dataset.power=String(b.power);node.innerHTML=`<img src="${assets}icon-${powers[b.power-1][1]}.png?v=2" alt=""><b></b>`;host.append(node);}node.style.setProperty('--remaining',String(b.remaining/b.duration));node.title=WORLD_POWERS[b.power].name+' · '+Math.ceil(b.remaining/1000)+' s';node.querySelector('b').textContent=Math.ceil(b.remaining/1000);}}
 function draw(time){
  raf=requestAnimationFrame(draw);if(document.hidden||time-lastDraw<33)return;lastDraw=time;
  const landing=!!document.querySelector('.nitro-hotel-view');document.documentElement.classList.toggle('hitty-landing',landing);if(landing&&!wasLanding){touchTarget=null;budget.stop();clearAim();worldDock?.leave();}wasLanding=landing;
  attachPowerRendering();drawBuffs(time);drawCooldowns(time);const n=native(),e=engine(),s=session(),room=e?.activeRoomId,own=s&&e.getRoomObject(room,s.ownRoomIndex,100),p=own?.getLocation();prepareMountedEffect(n?.avatar);if(!p)return;updateTouchTarget(time);
  if(n.roomSessionManager!==navigationManager){unbindCombatNavigation?.();navigationManager=n.roomSessionManager;unbindCombatNavigation=bindCombatNavigation(navigationManager,()=>worldPowers.available()&&!engine()?.getRoomInstanceModelName(engine()?.activeRoomId)?.startsWith('hitty_dungeon_'),()=>worldPowers.engaged(),()=>{},()=>engine()?.activeRoomId);}
  const outdoor=e.getRoomInstanceModelName(room)?.startsWith('hitty_stream_');const dungeon=e.getRoomInstanceModelName(room)?.startsWith('hitty_dungeon_');const showingWorld=outdoor||dungeon;if(showingWorld!==inWorld){inWorld=showingWorld;html.classList.toggle('hitty-outdoor-hud',showingWorld);if(showingWorld)worldDock?.enter();else{clearAim();worldDock?.leave();}}html.classList.toggle('hitty-room-mode',!showingWorld);metadata(n,outdoor,p,time);if(time-lastBind>250){lastBind=time;bindStepCadence(e,room,atlas?.mounts||[]);bindMountedActors(e,room,atlas?.mounts||[]);localMovement.refresh(atlas?.mounts||[]);}
  if(outdoor){if(previous?.room===room){const dx=p.x-previous.x,dy=p.y-previous.y;if(Math.hypot(dx,dy)>.001&&Math.hypot(dx,dy)<2)heading=Math.atan2(dx,-dy);}previous={x:p.x,y:p.y,room};if(time-lastMinimapDraw>(touch.matches?125:65)){lastMinimapDraw=time;drawMinimap(room,p);}if(lastHeading===null||Math.abs(heading-lastHeading)>.02){post({type:'hitty:heading',heading});lastHeading=heading;}}
  else if(dungeon){const boss=worldPowers.boss();const key='crypt:'+Math.round(p.x)+':'+Math.round(p.y)+':'+boss?.x+':'+boss?.y+':'+boss?.health;if(lastMinimap!==key){lastMinimap=key;ctx.fillStyle='#121c25';ctx.fillRect(0,0,256,256);ctx.fillStyle='#79736a';ctx.fillRect(8*3.2,8*3.2,64*3.2,62*3.2);ctx.fillRect(36*3.2,69*3.2,8*3.2,7*3.2);ctx.fillStyle='#ac8041';ctx.fillRect(34*3.2,26*3.2,14*3.2,14*3.2);ctx.fillStyle='#e24434';ctx.beginPath();ctx.arc((boss?.x??40)*3.2,(boss?.y??32)*3.2,boss?.health<=0?0:8,0,Math.PI*2);ctx.fill();ctx.fillStyle='#65dce4';ctx.fillRect(39*3.2,73*3.2,3*3.2,3);ctx.fillStyle='#fff4b0';ctx.strokeStyle='#21180f';ctx.beginPath();ctx.arc(p.x*3.2,p.y*3.2,4,0,Math.PI*2);ctx.fill();ctx.stroke();}}
  else if(lastMinimap!=='interior'){lastMinimap='interior';ctx.fillStyle='#d6c396';ctx.fillRect(0,0,256,256);ctx.fillStyle='#6e5031';ctx.font='17px Georgia';ctx.textAlign='center';ctx.fillText('Interior',128,128);}
 }
 // Native React popovers live outside the chat. Anchor their wrapper to the
 // actual chat frame, above the dock, without reparenting React-owned nodes.
 const pickerSelector='.hub-emoji-picker.chat-input-picker,.nitro-chat-style-selector-container';
 function placePickers(){const popups=document.querySelectorAll(pickerSelector);if(web||!popups.length)return;const chat=document.querySelector('#toolbar-chat-input-container');if(!chat)return;const r=chat.getBoundingClientRect();for(const popup of popups){const parent=popup.parentElement;if(!parent)continue;const wrapper=parent===document.body||parent===document.documentElement?popup:parent;wrapper.classList.add('rpg-chat-popover');wrapper.style.left=Math.max(8,r.left+36)+'px';wrapper.style.bottom=(innerHeight-r.top+8)+'px';popup.style.maxHeight=Math.max(160,r.top-30)+'px';}}
 const pickerObserver=new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches(pickerSelector)||n.querySelector(pickerSelector)))))placePickers();});pickerObserver.observe(document.body,{childList:true,subtree:true});window.addEventListener('resize',()=>{q('.rpg-minimap header strong').style.fontSize='';lastMeta=0;placePickers();});placePickers();
 raf=requestAnimationFrame(draw);window.addEventListener('pagehide',()=>{cancelAnimationFrame(raf);powersApplication?.ticker.remove(renderPowers);disposeFps();unbindPowerKeys();powerBar.dispose();lighting.dispose();delete window.__hittyDayNight;unbindBasicAttack();localMovement.dispose();delete window.__hittyLocalMovement;unbindCombatNavigation?.();budget.dispose();worldPowers.dispose();pickerObserver.disconnect();root.remove();},{once:true});
}
