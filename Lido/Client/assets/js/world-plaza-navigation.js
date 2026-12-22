export function installPlazaNavigation(native,parentOrigin,post){
 let timer=null;
 window.addEventListener('message',event=>{
  const data=event.data;
  if(event.source!==window.parent||event.origin!==parentOrigin)return;
  if(data?.type==='hitty:request-plaza'){post({type:'hitty:plaza'});return;}
  if(data?.type!=='hitty:enter-plaza')return;
  if(!Number.isInteger(data.roomId)||data.roomId<=0||!Number.isInteger(data.x)||!Number.isInteger(data.y)||typeof data.request!=='string')return;
  clearInterval(timer);
  const reply=type=>post({type,request:data.request});
  try{
   const n=native();
   // createSession replaces an existing session, including a return from the world itself.
   if(!n?.roomSessionManager?.createSession(data.roomId)){reply('hitty:plaza-failed');return;}
   n.createLinkEvent('navigator/hide');
   const deadline=Date.now()+55000;let arrivedAt=0;
   timer=setInterval(()=>{
    const engine=n.roomEngine,session=n.roomSessionManager.getSession(data.roomId);
    const p=engine.activeRoomId===data.roomId&&session&&engine.getRoomObject(data.roomId,session.ownRoomIndex,100)?.getLocation();
    if(p&&Math.abs(p.x-data.x)<.1&&Math.abs(p.y-data.y)<.1){
     if(!arrivedAt)arrivedAt=Date.now();
     if(Date.now()-arrivedAt>=1000){clearInterval(timer);reply('hitty:plaza-ready');}
    }else arrivedAt=0;
    if(Date.now()>deadline){clearInterval(timer);reply('hitty:plaza-failed');}
   },100);
  }catch(error){clearInterval(timer);reply('hitty:plaza-failed');}
 });
 window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
