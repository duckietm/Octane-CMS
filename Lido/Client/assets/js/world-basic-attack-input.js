// World controls only. Rooms keep native click, double click and decoration.
export function bindBasicAttackInput(view,available,attack,move=()=>{},castTouch=()=>false){
 let held=false,leftDown=false,pointerId=null,point=null,timer=null,captured=null,lastFollow=-Infinity,touch=false;
 const worldCanvas=e=>e.target===view()&&available();
 const consume=e=>{e.preventDefault();e.stopImmediatePropagation();};
 function stop(){const id=pointerId,canvas=captured;held=false;leftDown=false;touch=false;pointerId=null;point=null;captured=null;if(timer!==null)clearInterval(timer);timer=null;if(canvas?.hasPointerCapture?.(id))canvas.releasePointerCapture(id);}
 function pressLeft(){if(leftDown)return;leftDown=true;attack();}
 function follow(){if(!held||!available()||document.hidden){stop();return;}const now=performance.now();if(point&&now-lastFollow>=40){lastFollow=now;move(point);}}
 function pointer(e){
  if(!worldCanvas(e)||![0,2].includes(e.button))return;
  if(e.pointerType==='touch'&&!e.isPrimary)return;
  consume(e);
  if(e.pointerType==='touch'&&castTouch()){stop();return;}
  if(e.button===0&&e.pointerType!=='touch'){pressLeft();return;}
  stop();held=true;touch=e.pointerType==='touch';lastFollow=-Infinity;pointerId=e.pointerId;point={x:e.clientX,y:e.clientY};
  leftDown=!!(e.buttons&1);captured=view();try{captured?.setPointerCapture?.(pointerId);}catch{}
  follow();timer=setInterval(follow,40);
 }
 function motion(e){
  if(!held||e.pointerId!==pointerId)return;
  if(!(e.buttons&(touch?1:2))||!worldCanvas(e)||(document.elementFromPoint&&document.elementFromPoint(e.clientX,e.clientY)!==view())){stop();return;}
  // Chorded mouse presses/releases arrive as pointermove, not pointerdown/up.
  // Cancelling the first pointerdown can also suppress compatibility mouse
  // events, so the buttons bitmask is the primary source while steering.
  if(!touch&&e.buttons&1)pressLeft();else leftDown=false;
  point={x:e.clientX,y:e.clientY};follow();
 }
 function release(e){leftDown=!!(e.buttons&1);if(e.pointerId===pointerId&&(e.type==='pointercancel'||!(e.buttons&(touch?1:2))))stop();}
 function lostCapture(e){if(e.pointerId!==pointerId)return;captured=null;if(!(e.buttons&(touch?1:2)))stop();}
 function leave(e){if(held&&e.relatedTarget===null)stop();}
 function nativeMouse(e){
  if(e.type==='mouseup'&&e.button===0)leftDown=false;
  if(e.type==='mouseup'&&e.button===2&&held)stop();
  if(worldCanvas(e)&&[0,2].includes(e.button)){
   // Pointerdown fires only for the first mouse button. Allow an attack while
   // the right button remains held, and stop on its independent mouseup.
   if(e.type==='mousedown'&&e.button===0&&held)pressLeft();
   consume(e);
  }
 }
 function context(e){if(available()&&(e.target===view()||e.target?.closest?.('.rpg-overlay')))e.preventDefault();}
 function visibility(){if(document.hidden)stop();}
 const listeners={pointerdown:pointer,pointermove:motion,pointerup:release,pointercancel:release,lostpointercapture:lostCapture,pointerout:leave,mousedown:nativeMouse,mouseup:nativeMouse,click:nativeMouse,dblclick:nativeMouse,contextmenu:context,blur:stop};
 for(const [name,fn] of Object.entries(listeners))window.addEventListener(name,fn,true);
 document.addEventListener('visibilitychange',visibility);
 return ()=>{stop();for(const [name,fn] of Object.entries(listeners))window.removeEventListener(name,fn,true);document.removeEventListener('visibilitychange',visibility);};
}
