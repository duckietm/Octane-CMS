// Shared timing and geometry for rendering and encounter regression tests.
export const IMPACT_MS=950;
export function spellEnd(event,started,travelMs,offset){
 const end=event.ends*1000+offset;
 return event.combat&&[1,10].includes(event.power)?Math.max(end,started+travelMs+IMPACT_MS):end;
}
export function bossHitScale(target){return target?.kind==='demonmonkey'?3.5:1;}
export function bossChest(point,geometry,target){return {...point,y:point.y-geometry.scale*.55*(target?.scale||1)};}
export function castPhase(cast,serverTime){return serverTime<cast.launches?'warning':serverTime<cast.hits?'flight':serverTime<cast.ends?'impact':null;}
export function hitsBody(target,x,y,radius){return Math.max(Math.abs(target.x-x)-(target.radius||0),Math.abs(target.y-y)-(target.radius||0))<=radius;}
export function orderEnemyEffects(world,attached,add){
 const after=new Map();
 for(const s of attached){if(!after.has(s.afterEnemyId))after.set(s.afterEnemyId,[]);after.get(s.afterEnemyId).push(s);}
 return s=>{add(s);for(const effect of after.get(s.enemy?.id)||[])add(effect);};
}
