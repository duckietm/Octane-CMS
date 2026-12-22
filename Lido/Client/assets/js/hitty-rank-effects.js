import {N as Nitro} from '../nitro-renderer.edf40803.js';

// Rank badges are decorative enables, independent of class/combat effects.
export function installRankEffectFilter(engine,rankEffects=new Set([102])){
 if(!engine||engine.updateRoomObjectUserEffect?.__hittyRankFilter)return false;
 const update=engine.updateRoomObjectUserEffect;if(typeof update!=='function')return false;
 function filtered(room,unit,effect,delay=0){return update.call(this,room,unit,rankEffects.has(effect)?0:effect,rankEffects.has(effect)?0:delay);}
 filtered.__hittyRankFilter=true;engine.updateRoomObjectUserEffect=filtered;
 for(const object of engine.getRoomObjects(engine.activeRoomId,100)||[]){
  if(rankEffects.has(object.model?.getValue('figure_effect')))filtered.call(engine,engine.activeRoomId,object.id,0);
 }
 return true;
}

const timer=setInterval(()=>{if(installRankEffectFilter(Nitro.instance?.roomEngine))clearInterval(timer);},100);
window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
