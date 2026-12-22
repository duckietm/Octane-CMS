// Mana, duration and new casts are authorized by the server, not the animation clock.
import {createPowerCooldowns} from './world-power-cooldowns.js?v=2';
export function createPowerBudget(post,parentOrigin,powers,onProfile=()=>{}){
 let pending=null,disposed=false,dirty=false,activation=false,lastServerTime=-Infinity,combatEngaged=false,lastPollAt=-Infinity;
 const desired=new Set(),cooldowns=createPowerCooldowns(),queue=[];let safePlaza=null;
 const offensive=key=>[1,2,3,7,10,11].includes(key);
 function protectedPoint(p){return p&&safePlaza&&p.x>=safePlaza[0]&&p.y>=safePlaza[1]&&p.x<safePlaza[2]&&p.y<safePlaza[3];}
 function release(key){cooldowns.finish(key);if([6,8,9].includes(key)&&!powers.activeKeys().includes(key))desired.delete(key);}
 function clear(){desired.clear();for(const cast of queue)release(cast.key);queue.length=0;activation=false;dirty=false;powers.synchronize([]);}
 function send(poll=false){
  if(disposed)return;
  if(pending){if(!poll)dirty=true;return;}
  const id=crypto.randomUUID(),sent=[...desired],next=queue.shift(),cast=next?.key??null,targetId=next?.targetId??null,aim=next?.aim??null;
  dirty=queue.length>0;if(cast!==null)cooldowns.begin(cast);
  // A delayed response never cancels an already authorized buff or replays its cast.
  pending={id,sent,cast,timer:setTimeout(()=>{cooldowns.finish(cast);pending=null;onProfile(null);if(dirty){dirty=false;send();}},4000)};
  post({type:'hitty:powers-request',id,active:sent,activate:activation,cast,targetId,aim,poll:poll&&!activation&&cast===null});activation=false;
 }
 function receive(e){
  if(e.source!==window.parent||e.origin!==parentOrigin||e.data?.type!=='hitty:powers-response'||e.data.id!==pending?.id)return;
  const cast=pending.cast;clearTimeout(pending.timer);pending=null;cooldowns.finish(cast);
  if(!e.data.ok){release(cast);const error=e.data.data;onProfile(null,['target_unavailable','out_of_range','sanctuary','mana_update_unavailable'].includes(error?.code)?undefined:error?.error||e.data.error||'No se pudo lanzar el poder.');if(dirty){dirty=false;send();}return;}
  const data=e.data.data,accepted=data.activePowers||[];safePlaza=data.safePlaza||safePlaza;
  cooldowns.sync(data);
  lastServerTime=Math.max(lastServerTime,data.serverTime);
  if(data.combat){combatEngaged=data.combat.engaged===true;powers.ingestCombat?.(data.combat);if(Number.isFinite(data.combat.health))data.health=data.combat.health;}
  if(data.events)powers.ingest(data.events,data.serverTime);
  if(data.cast)powers.ingest([data.cast],data.serverTime);
  if(!dirty){desired.clear();accepted.forEach(key=>desired.add(key));powers.synchronize(accepted,data);}
  else powers.synchronize(accepted.filter(key=>desired.has(key)),data);
  onProfile(data);
  if(dirty){dirty=false;send();}
 }
 function stop(){clear();powers.stopAll();send();}
 function visibility(){if(!document.hidden){if(pending){cooldowns.finish(pending.cast);clearTimeout(pending.timer);pending=null;}send();}}
 window.addEventListener('message',receive);document.addEventListener('visibilitychange',visibility);
 const timer=setInterval(()=>{const now=performance.now();if(powers.available()&&!document.hidden&&now-lastPollAt>=(combatEngaged?250:750)){lastPollAt=now;send(true);}},250);
 function reconcile(profile){if(profile?.safePlaza)safePlaza=profile.safePlaza;if(disposed||pending||dirty||!profile||profile.serverTime<lastServerTime)return;lastServerTime=profile.serverTime;cooldowns.sync(profile);desired.clear();(profile.activePowers||[]).forEach(key=>desired.add(key));powers.synchronize([...desired],profile);}
 return {toggle(key,target){
   const aim=target?.aim??powers.aim?.()??null;
   if(offensive(key)&&(protectedPoint(powers.position?.())||protectedPoint(aim&&{x:aim[0],y:aim[1]})))return;
   if(key===4){if(desired.has(key)){desired.delete(key);powers.synchronize(powers.activeKeys().filter(k=>k!==key));}else{desired.add(key);activation=true;}}
   else{if(cooldowns.state(key).blocked||([6,8,9].includes(key)&&powers.activeKeys().includes(key)))return;cooldowns.begin(key);if([6,8,9].includes(key))desired.add(key);queue.push({key,aim,targetId:target?.targetId??powers.target?.()??null});if([1,2,3,7,10,11].includes(key))powers.faceAttack?.(aim);}
   send();
  },cooldown:(key,time)=>cooldowns.state(key,time),stop,reconcile,dispose(){stop();disposed=true;clearInterval(timer);if(pending)clearTimeout(pending.timer);window.removeEventListener('message',receive);document.removeEventListener('visibilitychange',visibility);}};
}
