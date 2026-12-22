const quality={common:'#fff',uncommon:'#24ee10',rare:'#0070dd',epic:'#ad23ed',legendary:'#fa7c18'};
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function previewStats(key){
 let seed=2166136261;for(const c of String(key))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
 return {quality:['common','uncommon','rare','epic'][seed%4],armor:24+seed%73,stats:[{name:'Fuerza',value:4+seed%21},{name:'Aguante',value:4+(seed>>>5)%21},{name:'Espíritu',value:4+(seed>>>10)%21}],durability:30+seed%61,flavour:'Una pequeña pieza de tu próxima aventura.',cosmetic:true};
}
export function mountItemTooltip(panel,resolve){
 const tip=document.createElement('aside');tip.className='hitty-item-tooltip';tip.id='hitty-item-tooltip';tip.setAttribute('role','tooltip');tip.hidden=true;document.body.append(tip);
 let target=null;
 function hide(){target?.removeAttribute('aria-describedby');target=null;tip.hidden=true;}
 function position(x,y){const w=tip.offsetWidth,h=tip.offsetHeight;let left=x+18,top=y-24;if(left+w>innerWidth-8)left=x-w-16;tip.style.left=Math.max(8,Math.min(innerWidth-w-8,left))+'px';tip.style.top=Math.max(8,Math.min(innerHeight-h-8,top))+'px';}
 function show(button,x,y){
  if(button===target){position(x,y);return;}
  hide();const item=resolve(button);if(!item)return;target=button;
  const s=item.displayStats||previewStats(item.key||item.id),category={casual:'Ropa casual',light:'Armadura ligera',heavy:'Armadura pesada'}[item.category]||'Accesorio';
  tip.dataset.quality=s.quality;
  tip.innerHTML=`<header><p class="item-title" style="color:${quality[s.quality]||'#fff'}">${escape(item.name)}</p><p>Se liga al equiparlo</p></header><section class="item-type"><span>${escape(item.slotName)}</span><span>${category}</span></section><section><p>${s.armor} de armadura</p>${s.stats.map(stat=>`<p>+${stat.value} ${escape(stat.name)}</p>`).join('')}</section><section class="item-info"><p>Durabilidad: ${s.durability} / ${s.durability}</p><p class="item-flavour">“${escape(s.flavour)}”</p><p class="item-demo">Estadísticas de muestra · sin efecto en combate</p></section>`;
  tip.hidden=false;button.setAttribute('aria-describedby',tip.id);position(x,y);
 }
 function over(e){const button=e.target.closest('[data-item],[data-product]');if(button&&panel.contains(button))show(button,e.clientX,e.clientY);else hide();}
 function move(e){if(target)position(e.clientX,e.clientY);}
 function out(e){if(target&&!target.contains(e.relatedTarget))hide();}
 function focus(e){const button=e.target.closest('[data-item],[data-product]');if(button){const r=button.getBoundingClientRect();show(button,r.right,r.top+20);}}
 panel.addEventListener('pointerover',over);panel.addEventListener('pointermove',move);panel.addEventListener('pointerout',out);panel.addEventListener('pointerdown',hide);panel.addEventListener('focusin',focus);panel.addEventListener('focusout',hide);
 return {hide,dispose(){hide();tip.remove();panel.removeEventListener('pointerover',over);panel.removeEventListener('pointermove',move);panel.removeEventListener('pointerout',out);panel.removeEventListener('pointerdown',hide);panel.removeEventListener('focusin',focus);panel.removeEventListener('focusout',hide);}};
}
