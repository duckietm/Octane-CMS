// Deliver batched movement packets one native step at a time. The original
// Habbo logic still owns interpolation, posture, directions and collision paths.
export function installStepCadence(prototype,isOutdoor,clock=()=>performance.now()){
 if(Object.hasOwn(prototype,'_hittyStepCadence'))return prototype._hittyStepCadence;
 const actors=new WeakSet(),eligible=new WeakMap(),latest=new WeakMap(),states=new WeakMap(),process=prototype.processUpdateMessage,update=prototype.update;
 function apply(logic,message,now,state){process.call(logic,message);logic._changeTime=now;state.due=now+(logic._locationDelta?.length>0?logic._updateInterval:0);}
 prototype.processUpdateMessage=function(message){
  if(!actors.has(this)||!eligible.get(this)?.()){states.delete(this);return process.call(this,message);}
  if(!message?.targetLocation||!message?.location)return process.call(this,message);
  let state=states.get(this);if(!state){state={queue:[],due:0,visual:this.time,real:clock(),debt:0};states.set(this,state);}
  const p=this.object?.getLocation(),origin=message.location;
  // Explicit relocation must remain immediate (portals, admission, recovery).
  if(!p||Math.max(Math.abs(p.x-origin.x),Math.abs(p.y-origin.y))>3||state.queue.length>6){state.queue.length=0;apply(this,message,this.time,state);return;}
  // Local prediction already presents this client's movement smoothly. An
  // accepted redirect replaces its buffered old path; remote actors retain
  // chronological steps and the normal interpolation clock.
  if(latest.get(this)?.()){state.queue.length=0;apply(this,message,this.time,state);return;}
  if(state.queue.length||this.time<state.due-1){state.queue.push(message);return;}
  apply(this,message,this.time,state);
 };
 prototype.update=function(time){
  const state=states.get(this);
  if(!state||!eligible.get(this)?.()){states.delete(this);return update.call(this,time);}
  // Nitro's accumulated ticker time may catch up after a stalled frame. Use
  // monotonic elapsed time for native outdoor steps, capped at one short frame.
  // This prevents a burst of velocity while retaining the native 500 ms step.
  const real=clock(),dt=Math.max(0,real-state.real),base=Math.min(40,dt);
  // Retain elapsed time lost to a slow frame and repay it gradually. Discarding
  // it permanently makes continuous walking fall seconds behind the server.
  state.debt+=dt-base;
  const catchup=Math.min(state.debt,dt*.15,40-base);state.debt-=catchup;
  state.visual+=base+catchup;state.real=real;
  update.call(this,state.visual);
  if(state.queue.length&&this.time>=state.due){
   // Start at the exact end of the previous step, not at the next render frame.
   // Otherwise each tile adds another frame of lag during a long route.
   apply(this,state.queue.shift(),state.due,state);update.call(this,state.visual);
  }
  if(!state.queue.length&&!this._locationDelta?.length)states.delete(this);
 };
 return prototype._hittyStepCadence={add:(logic,speed=1,active=isOutdoor)=>{actors.add(logic);eligible.set(logic,active);logic._updateInterval=500/speed;},latest:(logic,active)=>latest.set(logic,active)};
}
export function setLatestStepMode(logic,active){
 for(let proto=Object.getPrototypeOf(logic);proto;proto=Object.getPrototypeOf(proto))if(Object.hasOwn(proto,'_hittyStepCadence')){proto._hittyStepCadence.latest(logic,active);return;}
}
export function bindStepCadence(engine,room,mounts=[]){
 const outdoor=()=>engine.getRoomInstanceModelName(engine.activeRoomId)?.startsWith('hitty_stream_');
 const objects=engine.getRoomObjects(room,100)||[],byId=new Map(objects.map(o=>[o.id,o]));
 const speeds=new Map();for(const m of mounts)if(m.roomId===room){
  const rider=byId.get(m.unit),pet=byId.get(m.petUnit),a=rider?.logic?._location||rider?.getLocation?.(),b=pet?.logic?._location||pet?.getLocation?.();
  if(!rider||!pet||!a||!b||a.z-b.z<.75)continue;
  speeds.set(m.unit,m.speed);speeds.set(m.petUnit,m.speed);
 }
 for(const object of objects){
  const logic=object.logic;if(!logic)continue;let proto=Object.getPrototypeOf(logic);
  // Avatar/Pet logic sets head direction AFTER calling MovingObjectLogic.
  // Queue the complete concrete update, so head and body belong to the same
  // step. Wrapping only the movement superclass lets the new head escape.
  while(proto&&!(Object.hasOwn(proto,'processUpdateMessage')&&typeof proto.processMoveMessage==='function'))proto=Object.getPrototypeOf(proto);
  if(proto)installStepCadence(proto,outdoor).add(logic,speeds.get(object.id)||1,()=>outdoor()||speeds.has(object.id));
 }
}
