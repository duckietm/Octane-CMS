/** Preserve the current client session when native room entry will be denied for combat. */
export function bindCombatNavigation(manager,outdoor,engaged,notify,currentRoom=()=>manager.activeRoomId){
 const original=manager.createSession;
 function createSession(room,...args){if(outdoor()&&engaged()&&room!==currentRoom()){notify('No puedes cambiar de sala mientras un enemigo te persigue. Termina el combate.');return false;}return original.call(this,room,...args);}
 manager.createSession=createSession;
 return ()=>{if(manager.createSession===createSession)manager.createSession=original;};
}
