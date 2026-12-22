export const SNOW_ARENAS=['Puentes nevados','Lago helado','Fortaleza de hielo','Bosque nevado','Laberinto','Bastión','Islas de nieve'];

export function snowRoulette(roulette,now){
 const target=roulette.turns*SNOW_ARENAS.length+roulette.winner-1;
 const duration=roulette.stops-roulette.started;
 const progress=duration>0?Math.max(0,Math.min(1,(now-roulette.started)/duration)):1;
 return {position:target*(1-Math.pow(1-progress,3)),done:progress===1,target};
}

const arrowPath='M10 2H8V4H6V6H4V8H2V12H4V14H6V16H8V18H10V14H22V6H10Z';
export function snowCarousel(roulette,thumbnails){
 const count=roulette.turns*SNOW_ARENAS.length+roulette.winner+SNOW_ARENAS.length+1;
 const arrow=direction=>`<button class="snow-arrow snow-arrow-${direction}" data-preview-${direction==='left'?'prev':'next'} aria-label="Ver mapa ${direction==='left'?'anterior':'siguiente'}"><svg viewBox="0 0 24 20" aria-hidden="true"><path d="${arrowPath}"${direction==='right'?' transform="translate(24 0) scale(-1 1)"':''}/></svg></button>`;
 return `<div class="snow-carousel" aria-label="Sorteo automático del mapa"><div class="snow-carousel-track" data-carousel-track>${Array.from({length:count},(_,i)=>`<figure class="snow-map-card" data-map-card="havana${i%SNOW_ARENAS.length+1}"><img src="${thumbnails[i%SNOW_ARENAS.length]}" alt="${SNOW_ARENAS[i%SNOW_ARENAS.length]}"></figure>`).join('')}</div>${arrow('left')}${arrow('right')}</div><div class="snow-map-label" data-map-name>${SNOW_ARENAS[0]}</div>`;
}

// Render the same seven layouts used by the server once, then reuse data URLs.
// AIR arena previews 8–12 describe different maps and must not be substituted.
export async function loadSnowThumbnails(assets,SnowRenderer){
 const maps=await Promise.all(SNOW_ARENAS.map(async(_,i)=>{
  const response=await fetch(`/assets/snowstorm/maps/havana${i+1}.json?v=1`);
  if(!response.ok)throw Error('No se pudieron cargar las vistas de los mapas.');
  return response.json();
 }));
 return maps.map(map=>{
  const canvas=document.createElement('canvas');canvas.width=500;canvas.height=250;
  const renderer=new SnowRenderer(canvas,assets,()=>null);
  renderer.width=500;renderer.height=250;renderer.dpr=1;
  renderer.accept({now:0,me:null,room:{id:'preview',arena:map.id,map,players:[],balls:[],machines:{},objectHits:{}}});
  renderer.buildFloor(map);const b=renderer.bounds;
  renderer.zoom=Math.min(480/(b.maxX-b.minX),230/(b.maxY-b.minY));
  renderer.camera={x:(b.minX+b.maxX)/2,y:(b.minY+b.maxY)/2};
  renderer.draw();return canvas.toDataURL();
 });
}
