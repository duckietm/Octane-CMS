/** Door interaction runs before MMO attacks; admission is validated by the emulator. */
export function installDungeonDoors(nitro){
 let cachedRoom=null,doors=[],checked=0,lastId=null,lastAt=0,lastSent=0;
 function hit(event){
  const n=nitro(),e=n?.roomEngine,r=e?.activeRoomId,model=e?.getRoomInstanceModelName(r)||'',view=n?.application?.renderer?.view;
  if(event.target!==view||event.button!==0||!/^hitty_(stream|dungeon)_/.test(model))return null;
  if(r!==cachedRoom||performance.now()-checked>1000){
   cachedRoom=r;checked=performance.now();doors=(e.getRoomObjects(r,10)||[]).filter(o=>{
    const p=o.getLocation();return o.type==='habbox_fantasy_c22_arch_door'&&(model.startsWith('hitty_dungeon_')?p.x===39&&p.y===73:p.x===1551&&p.y===338);
   });
  }
  const rect=view.getBoundingClientRect(),screen=n.application.renderer.screen,x=(event.clientX-rect.left)*screen.width/rect.width,y=(event.clientY-rect.top)*screen.height/rect.height;
  for(const door of doors){const b=e.getRoomObjectBoundingRectangle(r,door.id,10,1);if(b&&x>=b.x&&x<=b.x+b.width&&y>=b.y&&y<=b.y+b.height)return {e,r,id:door.id};}
  return null;
 }
 function use(door){const now=performance.now();if(now-lastSent<750)return;lastSent=now;door.e._roomObjectEventHandler.changeRoomObjectState(door.r,door.id,10,0,false);}
 function input(event){
  const door=hit(event);if(!door)return;
  event.preventDefault();event.stopImmediatePropagation();
  if(event.type==='pointerdown'){
   const now=performance.now();if(lastId===door.id&&now-lastAt<500){use(door);lastId=null;}else{lastId=door.id;lastAt=now;}
  }else if(event.type==='dblclick')use(door);
 }
 const events=['pointerdown','mousedown','mouseup','click','dblclick'];for(const event of events)window.addEventListener(event,input,true);
 window.addEventListener('pagehide',()=>{for(const event of events)window.removeEventListener(event,input,true);},{once:true});
}
