const defaults=()=>[1,2,3,4,5,6,7,8,9];
export function validPowerOrder(value){
 return Array.isArray(value)&&value.length===9&&new Set(value).size===9&&value.every(v=>Number.isInteger(v)&&v>=1&&v<=9)?[...value]:defaults();
}

/** Rearrange existing controls: power identities and active states never change. */
export function bindPowerBar(host,buttons,{getAccount=()=>null,storage=null,onSave=()=>{}}={}){
 let order=defaults(),account=null,active=null,suppressUntil=0,disposed=false,dirty=false,serverReady=false,revision=-1,localOrder=false;
 const slots=new Map();
 if(!storage)try{storage=window.localStorage;}catch{}
 for(const [power,button] of buttons){
  const slot=document.createElement('span');slot.className='rpg-power-slot';slot.dataset.power=String(power);
  button.dataset.power=String(power);button.draggable=false;button.querySelector('img').draggable=false;
  slot.append(button);host.append(slot);slots.set(power,slot);
 }
 function apply(){order.forEach((power,index)=>{
  const slot=slots.get(power),button=buttons.get(power),key=String(index+1);
  slot.dataset.slot=key;button.querySelector('kbd').textContent=key;
  button.title=button.title.replace(/\(\d\)/,'('+key+')');button.setAttribute('aria-keyshortcuts',key);host.append(slot);
 });}
 function cache(){if(account)try{storage?.setItem('hitty:power-order:v1:'+account,JSON.stringify(order));}catch{}}
 function save(){cache();dirty=true;if(account)onSave([...order]);}
 function refreshAccount(){
  const next=Number(getAccount());if(!Number.isSafeInteger(next)||next<=0||String(next)===account)return;
  const early=account===null&&dirty?[...order]:null;
  cancel();account=String(next);dirty=false;serverReady=false;revision=-1;let stored;try{stored=JSON.parse(storage?.getItem('hitty:power-order:v1:'+account)||'null');}catch{}
  order=early||validPowerOrder(stored);localOrder=Array.isArray(stored)&&stored.join(',')===order.join(',');apply();if(early)save();
 }
 function reconcile(identity,acknowledged=false){
  refreshAccount();if(!account||Number(identity?.userId)!==Number(account)||active)return;
  const nextRevision=Number(identity.powerOrderRevision);if(!Number.isSafeInteger(nextRevision)||nextRevision<revision)return;
  const saved=identity.powerOrder,valid=Array.isArray(saved)&&saved.join(',')===validPowerOrder(saved).join(',');
  if(dirty){if(!acknowledged||!valid||saved.join(',')!==order.join(','))return;dirty=false;}
  if(!serverReady&&!valid&&localOrder){serverReady=true;revision=nextRevision;save();return;}
  serverReady=true;revision=nextRevision;
  if(valid&&saved.join(',')!==order.join(',')){order=[...saved];apply();cache();}
 }
 function dropTarget(x,y){const node=document.elementFromPoint(x,y)?.closest('.rpg-power-slot');return node&&node.parentElement===host?node:null;}
 function move(e){
  if(!active||e.pointerId!==active.pointer)return;
  const a=active;
  if(!a.ghost&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<6)return;
  e.preventDefault();e.stopPropagation();
  if(!a.ghost){
   a.ghost=buttons.get(a.power).querySelector('img').cloneNode();a.ghost.className='rpg-power-drag-ghost';a.ghost.setAttribute('aria-hidden','true');
   a.ghost.style.width=a.rect.width+'px';a.ghost.style.height=a.rect.height+'px';document.body.append(a.ghost);
   a.source.classList.add('rpg-power-dragging');try{host.setPointerCapture(a.pointer);}catch{}
  }
  a.ghost.style.left=(e.clientX-a.grabX)+'px';a.ghost.style.top=(e.clientY-a.grabY)+'px';
  const target=dropTarget(e.clientX,e.clientY);
  if(target!==a.target){a.target?.classList.remove('rpg-power-drop');a.target=target;target?.classList.add('rpg-power-drop');}
 }
 function cancel(){
  if(!active)return;const a=active;active=null;
  if(a.ghost){suppressUntil=performance.now()+600;a.ghost.remove();}
  a.source.classList.remove('rpg-power-dragging');a.target?.classList.remove('rpg-power-drop');
  if(host.hasPointerCapture(a.pointer))host.releasePointerCapture(a.pointer);
 }
 function finish(e){
  if(!active||e.pointerId!==active.pointer)return;
  if(active.ghost){
   e.preventDefault();e.stopPropagation();
   const target=e.type==='pointerup'?dropTarget(e.clientX,e.clientY):null;
   if(target&&target!==active.source){const from=order.indexOf(active.power),to=order.indexOf(Number(target.dataset.power));[order[from],order[to]]=[order[to],order[from]];apply();save();}
  }
  cancel();
 }
 function down(e){
  if(e.button!==0||active||disposed)return;refreshAccount();
  const source=e.target.closest('.rpg-power-slot');if(!source||source.parentElement!==host)return;
  suppressUntil=0;const rect=buttons.get(Number(source.dataset.power)).getBoundingClientRect();
  active={pointer:e.pointerId,power:Number(source.dataset.power),source,x:e.clientX,y:e.clientY,grabX:e.clientX-rect.left,grabY:e.clientY-rect.top,rect,ghost:null,target:null};
 }
 function click(e){if(e.detail&&performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}}
 function lost(e){if(active?.pointer===e.pointerId)cancel();}
 function escape(e){if(e.key==='Escape'&&active){e.preventDefault();e.stopPropagation();cancel();}}
 host.addEventListener('pointerdown',down,true);host.addEventListener('click',click,true);host.addEventListener('lostpointercapture',lost);
 window.addEventListener('pointermove',move,true);window.addEventListener('pointerup',finish,true);window.addEventListener('pointercancel',finish,true);window.addEventListener('blur',cancel);window.addEventListener('keydown',escape,true);
 apply();refreshAccount();
 return {refreshAccount,reconcile,controlAt(slot){return buttons.get(order[slot-1]);},isDragging:()=>!!active?.ghost,order:()=>[...order],
  dispose(){disposed=true;cancel();host.removeEventListener('pointerdown',down,true);host.removeEventListener('click',click,true);host.removeEventListener('lostpointercapture',lost);window.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',finish,true);window.removeEventListener('pointercancel',finish,true);window.removeEventListener('blur',cancel);window.removeEventListener('keydown',escape,true);}
 };
}
