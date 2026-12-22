import {N as Nitro} from '../nitro-renderer.edf40803.js';
import {voltRequest} from './volt-connection.js';

const clipboard = new Map();
let copyToOther = false;

async function showCreatorTools(anchor) {
    const roomEngine=Nitro.instance.roomEngine, roomId=roomEngine.activeRoomId;
    const {items}=await voltRequest('wired_editor_list');
    if (!anchor.isConnected || roomEngine.activeRoomId!==roomId) return;
    const tools=document.createElement('dialog');
    tools.className='hitty-wired-tools';
    tools.setAttribute('aria-label','Herramientas de creación WIRED');
    const title=document.createElement('strong'), close=document.createElement('button'), list=document.createElement('div');
    title.textContent='Herramientas de creación WIRED';
    close.textContent='Cerrar';
    close.onclick=()=>tools.close();
    const data=Nitro.instance.sessionDataManager;
    for (const {id,sprite} of items) {
        const button=document.createElement('button');
        button.textContent=(data?.getFloorItemData(sprite)?.name || 'WIRED')+' · '+id;
        button.onclick=()=>{ tools.close(); roomEngine.useRoomObject(id,10); };
        list.append(button);
    }
    if (!items.length) list.textContent='No hay muebles WIRED en esta sala.';
    tools.append(title,list,close);
    tools.addEventListener('close',()=>tools.remove(),{once:true});
    document.body.append(tools);
    tools.showModal();
}

export function applyWiredMenu(header, {form, key, save, close, clear, reset, report, readTargets, writeTargets}) {
    if (!header || header.querySelector('.hitty-wired-menu-toggle')) return;
    const controls=()=>[...form.querySelectorAll('input,select,textarea')];
    const snapshot=()=>({fields:controls().map(control=>({value:control.value,checked:control.checked})),targets:readTargets?.()});
    const initial=snapshot();
    const target=control=>control.hasAttribute('data-pick-furniture') || control.matches('[data-wired-area]');
    function restore({fields,targets}, preserve=false) {
        controls().forEach((control,index)=>{
            if (!fields[index] || (preserve&&target(control))) return;
            const previous=fields[index];
            if (['checkbox','radio'].includes(control.type)) {
                if (control.checked!==previous.checked) control.click();
                return;
            }
            const setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control),'value')?.set;
            if (setter) setter.call(control,previous.value);
            control.dispatchEvent(new Event('input',{bubbles:true}));
            control.dispatchEvent(new Event('change',{bubbles:true}));
        });
        if (!preserve && targets) writeTargets?.(targets);
    }
    function clearPicks() {
        for (const control of controls()) {
            if (!control.hasAttribute('data-pick-furniture')) continue;
            control.value='';
            control.dispatchEvent(new Event('change',{bubbles:true}));
        }
        clear?.();
    }
    const menu=document.createElement('div'), toggle=document.createElement('button');
    toggle.type='button';
    toggle.className='hitty-wired-menu-toggle';
    toggle.setAttribute('aria-label','Menú WIRED');
    toggle.setAttribute('aria-haspopup','menu');
    menu.hidden=true;
    menu.className='hitty-wired-menu';
    menu.setAttribute('role','menu');
    menu.setAttribute('popover','manual');
    const removal=new MutationObserver(()=>{if (!header.isConnected) hide();});
    function hide() {
        if (menu.matches(':popover-open')) menu.hidePopover();
        menu.hidden=true;
        toggle.setAttribute('aria-expanded','false');
        document.removeEventListener('pointerdown',outside,true);
        removal.disconnect();
    }
    const outside=event=>{ if (!menu.contains(event.target) && !toggle.contains(event.target)) hide(); };
    function item(text, run, disabled=false, checked=null) {
        const button=document.createElement('button');
        button.type='button';
        button.textContent=text;
        button.disabled=disabled;
        button.setAttribute('role', checked===null?'menuitem':'menuitemcheckbox');
        if (checked!==null) button.setAttribute('aria-checked',String(checked));
        button.onclick=async()=>{hide();try { await run(); } catch (error) { report?.(error.message); }};
        menu.append(button);
    }
    const divider=()=>menu.append(document.createElement('hr'));
    toggle.onclick=()=>{
        if (!menu.hidden) return hide();
        menu.replaceChildren();
        item('Copiar',()=>clipboard.set(key,snapshot()));
        item('Pegar',()=>restore(clipboard.get(key)),!clipboard.has(key));
        item('Copiar a otro WIRED',()=>{copyToOther=!copyToOther;if(copyToOther) clipboard.set(key,snapshot());},false,copyToOther);
        divider();
        item('Limpiar muebles seleccionados',clearPicks);
        item(reset?'Restaurar valores de fábrica':'Deshacer cambios',reset||(()=>restore(initial)));
        divider();
        item('Abrir herramientas WIRED',()=>showCreatorTools(header));
        divider();
        item('Guardar',save);
        item('Cerrar',close);
        menu.hidden=false;
        const anchor=toggle.getBoundingClientRect();
        menu.showPopover();
        menu.style.left=Math.max(4,Math.min(anchor.left,innerWidth-menu.offsetWidth-4))+'px';
        menu.style.top=Math.max(4,Math.min(anchor.bottom,innerHeight-menu.offsetHeight-4))+'px';
        toggle.setAttribute('aria-expanded','true');
        document.addEventListener('pointerdown',outside,true);
        removal.observe(document.body,{childList:true,subtree:true});
    };
    menu.onkeydown=event=>{
        if (event.key==='Escape') {
            event.preventDefault(); event.stopPropagation(); hide(); toggle.focus(); return;
        }
        const choices=[...menu.querySelectorAll('button:enabled')];
        const index=choices.indexOf(document.activeElement);
        const step=event.key==='ArrowDown'?1:event.key==='ArrowUp'?-1:0;
        if (!step) return;
        event.preventDefault();
        choices[(index+step+choices.length)%choices.length]?.focus();
    };
    toggle.onkeydown=event=>{
        if (event.key!=='ArrowDown') return;
        event.preventDefault();
        if (menu.hidden) toggle.click();
        menu.querySelector('button:enabled')?.focus();
    };
    toggle.setAttribute('aria-expanded','false');
    header.prepend(toggle);
    header.append(menu);
    if (copyToOther && clipboard.has(key)) {
        copyToOther=false;
        queueMicrotask(()=>restore(clipboard.get(key),true));
    }
    return hide;
}

export function makeWiredDraggable(dialog, header) {
    let drag;
    header.onpointerdown=event=>{
        if (event.button!==0 || event.target.closest('button,.hitty-wired-menu')) return;
        const bounds=dialog.getBoundingClientRect();
        drag={x:event.clientX-bounds.left,y:event.clientY-bounds.top};
        header.setPointerCapture(event.pointerId);
    };
    header.onpointermove=event=>{
        if (!drag) return;
        const bounds=dialog.getBoundingClientRect();
        const left=Math.max(2,Math.min(event.clientX-drag.x,innerWidth-bounds.width-2));
        const top=Math.max(2,Math.min(event.clientY-drag.y,innerHeight-34));
        Object.assign(dialog.style,{margin:'0',left:left+'px',top:top+'px',right:'auto',bottom:'auto'});
    };
    header.onpointerup=header.onlostpointercapture=()=>{drag=null;};
}

export function mountNativeWiredSkin() {
    const decorate=()=>{
        for(const card of document.querySelectorAll('.nitro-wired:not(.hitty-wired-native):not(.volt-wired-editor .nitro-wired)')) {
            const header=card.querySelector('.nitro-card-header'), form=card.querySelector('.nitro-card-content,.content-area');
            const original=form?.querySelector('.icon-wired-trigger,.icon-wired-action,.icon-wired-condition')?.parentElement;
            const key=original?.textContent.trim();
            if (!header || !key) continue;
            card.classList.add('hitty-wired-native');
            const summary=document.createElement('div'), category=document.createElement('b'), title=document.createElement('strong');
            const split=key.indexOf(':');
            summary.className='volt-wired-editor-name';
            category.textContent=split<0?'WIRED':key.slice(0,split);
            title.textContent=split<0?key:key.slice(split+1).trim();
            summary.append(category,title);
            header.append(summary);
            if (original.parentElement === form) original.classList.add('hitty-wired-native-original-title');
            else original.parentElement.classList.add('hitty-wired-native-original-title');
            const dispatch=(name,detail)=>card.dispatchEvent(new CustomEvent(name,{bubbles:true,detail}));
            const ready=()=>dispatch('hitty:save-native-wired');
            const close=()=>header.querySelector('.nitro-card-header-close')?.click();
            const selection=()=>dispatch('hitty:update-native-picks',{ids:[]});
            const status=document.createElement('div');
            status.className='hitty-wired-native-status';
            status.setAttribute('role','status');
            form.append(status);
            applyWiredMenu(header,{form,key,
                save:ready,close,clear:selection,
                reset:()=>voltRequest('wired_defaults',card.dataset.hittyWiredItem),
                report:message=>{status.textContent=message;},
                readTargets:()=>({ids:card.dataset.hittyWiredPicks?.split(',').filter(Boolean).map(Number)||[],delay:Number(card.dataset.hittyWiredDelay)}),
                writeTargets:targets=>dispatch('hitty:update-native-picks',targets)});
        }
    };
    const observer=new MutationObserver(decorate);
    observer.observe(document.body,{subtree:true,childList:true});
    decorate();
    addEventListener('pagehide',()=>observer.disconnect(),{once:true});
}
