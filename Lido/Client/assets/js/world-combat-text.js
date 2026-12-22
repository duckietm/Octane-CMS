export class CombatNumbers {
 constructor(){this.seen=new Map();this.live=new Map();}
 ingest(data,now=performance.now()){
  if(!data||!Number.isFinite(data.serverTime))return;
  const lists=[['hit',data.hits,'damage','enemyId'],['attack',data.attacks,'damage','userId'],['heal',data.heals,'healing','userId']];
  for(const [kind,list,value,target] of lists)for(const event of list||[]){
   const id=kind+':'+event.id;if(this.seen.has(id))continue;this.seen.set(id,now);
   const age=(data.serverTime-event.started)*1000,amount=Number(event[value]);if(age< -100||age>2500||!Number.isFinite(amount)||amount<=0)continue;
   // Show a late server-confirmed hit for its full visible lifetime once.
   this.live.set(id,{id,kind,amount,[target]:event[target],started:now});
  }
  this.prune(now);
 }
 prune(now){for(const [id,e] of this.live)if(now-e.started>=1400)this.live.delete(id);for(const [id,t] of this.seen)if(now-t>10000)this.seen.delete(id);}
 clear(){this.live.clear();this.seen.clear();}
}
export function createCombatText(){
 const model=new CombatNumbers(),nodes=new Map(),host=document.createElement('div'),style=document.createElement('style');host.className='hitty-combat-numbers';
 style.textContent='.hitty-combat-numbers{position:fixed;inset:0;z-index:9;pointer-events:none;overflow:hidden}.hitty-combat-number{position:absolute;pointer-events:none;white-space:nowrap;font:bold 20px/1 Ubuntu,Arial,sans-serif;color:#ff4949;text-shadow:2px 2px 0 #300909,-1px -1px 0 #300909,1px -1px 0 #300909,-1px 1px 0 #300909;will-change:transform,opacity}.hitty-combat-number.is-heal{color:#66f789;text-shadow:2px 2px 0 #092915,-1px -1px 0 #092915,1px -1px 0 #092915,-1px 1px 0 #092915}';document.head.append(style);document.body.append(host);
 function render(time,position){
  model.prune(time);for(const [id,node] of nodes)if(!model.live.has(id)){node.remove();nodes.delete(id);}
  const stacks=new Map();for(const event of model.live.values()){
   let node=nodes.get(event.id);if(!node){node=document.createElement('span');node.className='hitty-combat-number'+(event.kind==='heal'?' is-heal':'');node.textContent=(event.kind==='heal'?'+':'−')+event.amount;host.append(node);nodes.set(event.id,node);}
   const p=position(event);node.hidden=!p;if(!p)continue;const age=(time-event.started)/1400,key=event.enemyId?'e'+event.enemyId:'u'+event.userId,stack=stacks.get(key)||0;stacks.set(key,stack+1);
   node.style.left='0';node.style.top='0';node.style.opacity=String(Math.min(1,(1-age)*3));node.style.transform='translate('+p.x+'px,'+(p.y-age*48-stack*17)+'px) translate(-50%,-100%) scale('+(1+Math.max(0,.14-age)*1.5)+')';
  }
 }
 function stop(){model.clear();for(const node of nodes.values())node.remove();nodes.clear();}
 return {ingest:(data)=>model.ingest(data),render,stop,dispose(){stop();host.remove();style.remove();}};
}
