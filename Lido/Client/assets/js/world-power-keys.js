const editing=target=>target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox]');
export function powerSlot(event){
 if(event.ctrlKey||event.metaKey||event.altKey||event.repeat||event.isComposing||editing(event.target))return null;
 return /^[1-9]$/.test(event.key)?Number(event.key):null;
}
export function bindPowerKeys(host,{bar,available,parent,origin}){
 function cast(slot){
  if(!available()||bar.isDragging())return false;
  const control=bar.controlAt(slot);if(!control||control.disabled)return false;
  control.click();return true;
 }
 function keydown(event){const slot=powerSlot(event);if(slot!==null&&cast(slot)){event.preventDefault();event.stopImmediatePropagation();}}
 function message(event){
  if(event.source!==parent||event.origin!==origin||event.data?.type!=='hitty:power-key')return;
  const slot=event.data.slot;if(Number.isInteger(slot)&&slot>=1&&slot<=9)cast(slot);
 }
 host.addEventListener('keydown',keydown,true);host.addEventListener('message',message);
 return ()=>{host.removeEventListener('keydown',keydown,true);host.removeEventListener('message',message);};
}
