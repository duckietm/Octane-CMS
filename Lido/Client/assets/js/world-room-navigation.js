// Reuse native searches, room permissions and entry actions in the RPG navigator.
// Open-world room from world/nitro-world.json; it has its own entrance button.
import {LIDO_ROOM} from './lido-config.js?v=1';
const OPEN_WORLD_ROOM_ID=1498;
export const OFFICIAL_GAMES=[
 {...LIDO_ROOM,game:'lido',cardImage:'/assets/lido/thumbnail.png'},
 {roomName:'SnowStorm',game:'snowstorm',cardImage:'/assets/snowstorm/snowstorm_logo.png'},
 {roomName:'Battle Ball',game:'battleball',cardImage:'/assets/battleball/bb_lobby_logo.png'}
];
// Render this directory directly, outside the native list/grid preferences.
// Ordinary occupied-room groups still use their original component below it.
export function officialRoomCards(result,jsx,jsxs,onClose){
 return jsxs('div',{className:'hitty-official-games','aria-label':'Juegos del hotel',children:result.rooms.map(room=>
  jsxs('button',{type:'button',className:'hitty-official-game hitty-official-'+room.game,onClick:()=>{
   onClose();document.dispatchEvent(new Event('hitty:open-'+room.game));
  },children:[jsx('span',{className:'hitty-official-art',children:jsx('img',{src:room.cardImage,alt:''})}),jsx('span',{className:'hitty-official-name',children:room.roomName})]},room.game))},'official-games');
}
export function navigatorTabs(contexts,rpg){
 return rpg?['hotel_view','myworld_view'].flatMap(code=>contexts.filter(context=>context.code===code)):contexts;
}
export function navigatorLabel(context,rpg,localize){
 return rpg?(context.code==='hotel_view'?'Todas las salas':'Mi mundo'):localize('navigator.toplevelview.'+context.code);
}
export function navigatorResults(search,rpg){
 if(!rpg)return search.results;
 if(search.code!=='hotel_view')return search.results.filter(result=>result.code==='my');
 const officialOnly=search.data?.startsWith('official:');
 const term=(search.data||'').replace(/^(official|roomname|name):/,'').trim().toLocaleLowerCase();
 const native=search.results.flatMap(result=>result.rooms||[]).find(room=>room.roomId===LIDO_ROOM.roomId);
 const rooms=OFFICIAL_GAMES.map(room=>room.game==='lido'?{...room,...native}:room).filter(room=>!term||room.roomName.toLocaleLowerCase().includes(term));
 const official=rooms.length?[{code:'${Salas oficiales}',hittyOfficial:true,rooms,mode:1,closed:false,action:0}]:[];
 if(officialOnly)return official;
 // Public rooms remain discoverable while empty; ordinary rooms use the native occupied list.
 return [...official,...search.results.filter(result=>result.code==='popular'||Boolean(search.data))
  .map(result=>({...result,data:result.data||'Salas con usuarios',rooms:result.rooms.filter(room=>room.userCount>0&&room.roomId!==OPEN_WORLD_ROOM_ID)}))
  .map(result=>({...result,rooms:result.rooms.filter(room=>room.roomId!==LIDO_ROOM.roomId)}))
  .filter(result=>result.rooms.length>0)];
}
