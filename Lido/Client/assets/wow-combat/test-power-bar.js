import {bindPowerBar,validPowerOrder} from '../js/world-power-bar.js?v=3';
export function testPowerBar(){
 const check=(value,message)=>{if(!value)throw Error(message);},memory=new Map(),storage={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)},casts=[],saves=[];
 let host=null,bar=null,buttons=null;
 function make(){host=document.createElement('div');host.className='rpg-abilities';Object.assign(host.style,{position:'fixed',top:'120px',left:'16px',width:'540px',height:'54px',zIndex:'20000'});document.body.append(host);buttons=new Map();
  for(let i=1;i<=9;i++){const b=document.createElement('button');b.className='rpg-slot';b.title='Power ('+i+')';b.innerHTML='<img src="/assets/images/habbo-rpg-exact/icon-water.png?v=2" alt=""><kbd>'+i+'</kbd>';b.onclick=()=>casts.push(i);b.disabled=i===9;b.classList.toggle('is-casting',i===9);host.append(b);buttons.set(i,b);}
  bar=bindPowerBar(host,buttons,{getAccount:()=>99999999,storage,onSave:order=>saves.push(order)});
 }
 const point=power=>{const r=host.querySelector('[data-power="'+power+'"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};};
 const event=(type,p,target=window)=>target.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:31,pointerType:'mouse',isPrimary:true,button:0,clientX:p.x,clientY:p.y}));
 const down=power=>event('pointerdown',point(power),host.querySelector('[data-power="'+power+'"]'));
 try{
  check(validPowerOrder([1,1,2]).join(',')==='1,2,3,4,5,6,7,8,9','Invalid stored order must recover');make();
  const source=buttons.get(9);down(9);event('pointermove',point(2));
  check(bar.isDragging()&&document.querySelector('.rpg-power-drag-ghost'),'Dragging must show an icon');
  check(host.querySelector('[data-power="2"]').classList.contains('rpg-power-drop'),'Destination must be highlighted');
  event('pointerup',point(2));check(bar.order().join(',')==='1,9,3,4,5,6,7,8,2','Drop must exchange exactly two powers');
  source.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));check(casts.length===0,'Release click must not cast');
  check(source.disabled&&source.classList.contains('is-casting'),'Active state must remain attached to the same power');
  check(bar.controlAt(2)===source&&source.querySelector('kbd').textContent==='2','Slot two must refer to power nine');
  down(3);event('pointermove',{x:760,y:10});event('pointerup',{x:760,y:10});check(bar.order()[2]===3,'Dropping outside must preserve order');
  down(4);event('pointermove',point(5));window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));check(!bar.isDragging()&&!document.querySelector('.rpg-power-drag-ghost'),'Escape must remove the drag');
  down(1);event('pointerup',point(1));buttons.get(1).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));check(casts.join(',')==='1','A normal click must still cast');
  bar.dispose();host.remove();make();check(bar.order()[1]===9&&bar.order()[8]===2,'Reload must restore the account order');
  buttons.get(2).click();check(casts.at(-1)===2,'The moved control must still invoke its original power');
  bar.reconcile({userId:99999999,powerOrder:null,powerOrderRevision:0});check(saves.at(-1)[1]===9,'Existing local layout must migrate to the account');
  const saved=bar.order();bar.reconcile({userId:99999999,powerOrder:saved,powerOrderRevision:1},true);
  bar.dispose();host.remove();memory.clear();make();bar.reconcile({userId:99999999,powerOrder:saved,powerOrderRevision:1});
  check(bar.order()[1]===9,'Server layout must recover after local storage is cleared');
  bar.reconcile({userId:99999999,powerOrder:[1,2,3,4,5,6,7,8,9],powerOrderRevision:0});check(bar.order()[1]===9,'Late atlas must not overwrite a newer order');
  down(1);event('pointermove',point(3));event('pointerup',point(3));const newest=bar.order();
  bar.reconcile({userId:99999999,powerOrder:saved,powerOrderRevision:1});check(bar.order().join(',')===newest.join(','),'An in-flight save must survive an old atlas');
  bar.reconcile({userId:99999999,powerOrder:newest,powerOrderRevision:2},true);
  return {passed:true,swap:true,ghost:true,disabledDrag:true,noAccidentalCast:true,cancel:true,slotMapping:true,persistence:true,serverRecovery:true,localMigration:true,staleProtection:true};
 }finally{bar?.dispose();host?.remove();}
}
