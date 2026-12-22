// Server deadlines are converted once to the monotonic animation clock.
export const POWER_COOLDOWNS=Object.freeze({1:.5,2:.5,3:.5,5:1.867,6:61.9,7:.5,8:61.333,9:30,10:1,11:1});
export function createPowerCooldowns(now=()=>performance.now()){
 const confirmed=new Map(),pending=new Map();let lastServer=-Infinity;
 return {
  begin(key){const duration=(POWER_COOLDOWNS[key]||0)*1000;if(duration)pending.set(key,{until:now()+duration,duration});},
  finish(key){pending.delete(key);},
  sync(profile){
   if(!Number.isFinite(profile?.serverTime)||profile.serverTime<lastServer)return;
   lastServer=profile.serverTime;const time=now();
   for(const [key,seconds] of Object.entries(profile.powerCooldowns||{})){
    const duration=(profile.cooldownDurations?.[key]??POWER_COOLDOWNS[key]??0)*1000;
    // RAF timestamps can precede the network callback in the same frame. An
    // already expired deadline must stay expired, not become "now" for one frame.
    const remaining=seconds-profile.serverTime;
    confirmed.set(Number(key),{until:remaining>0?time+remaining*1000:0,duration});
   }
  },
  state(key,time=now()){
   const local=pending.get(key),server=confirmed.get(key),value=local&&(!server||local.until>server.until)?local:server;
   const remaining=Math.max(0,(value?.until??0)-time);
   // A request in flight stays locked even when its optimistic timer expires.
   return {blocked:pending.has(key)||remaining>0,remaining,duration:value?.duration??0,ratio:value?.duration?Math.min(1,remaining/value.duration):0};
  }
 };
}
