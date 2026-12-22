import {onVoltReaction, roomAvatarBounds, voltRequest} from './volt-connection.js';
import {N as Nitro} from '../nitro-renderer.edf40803.js';

const media = '/assets/images/volt-port/habbicons/';
const groupNames = {duck:'Duckicons', duck2:'Duckicons 2', frank:'Frankicons', toast:'Toasticons', zombie:'Zombieicons'};
const owned = icon => icon.state === 2 || icon.state === 3;
const assetData = fetch(media + 'habbicons.json').then(response => {
    if (!response.ok) throw new Error('No se pudieron cargar los recursos de Emoticonos.');
    return response.json();
});
assetData.catch(() => {});
const sheetImages = new Map();
function loadSheet(url) {
    if (!sheetImages.has(url)) {
        const image = new Image();
        image.src = url;
        sheetImages.set(url, image.decode().then(() => image.naturalHeight).catch(error => {
            sheetImages.delete(url);
            throw error;
        }));
    }
    return sheetImages.get(url);
}

function element(type, className, text) {
    const node = document.createElement(type);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
}

function control(text, action, className) {
    const node = element('button', className, text);
    node.type = 'button';
    node.onclick = action;
    return node;
}

function glyph(item, collection = false, size = 42, animated = false) {
    const node=element('span','volt-icon-glyph');
    if (!item) return node;
    node.style.width = node.style.height = size + 'px';
    const image=element('span');
    const sourceSize=collection ? 18 : 42;
    const position=(frame, height) => {
        const y=height-frame.y-(frame.height||sourceSize);
        return -frame.x+'px '+(-(y>=0?y:frame.y))+'px';
    };
    function paint(url, frame, height) {
        const width=frame.width||sourceSize, frameHeight=frame.height||sourceSize;
        image.style.width=width+'px';
        image.style.height=frameHeight+'px';
        image.style.transform='scale('+(size/Math.max(width,frameHeight))+')';
        image.style.backgroundImage='url('+url+')';
        image.style.backgroundPosition=position(frame,height);
    }
    node.append(image);
    const cover=media+(collection?'collection_icons_spritesheet.png':'habbicons_spritesheet.png');
    loadSheet(cover).then(height=>paint(cover,item,height)).then(async ()=>{
        if (!animated || !item.animation?.steps?.length || !item.frameData?.length ||
            matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const animationUrl=media+'animation/'+item.id+'.png';
        const height=await loadSheet(animationUrl);
        const frames=new Map(item.frameData.map(frame=>[frame.id,frame]));
        const steps=item.animation.steps.filter(step=>step.enabled!==false&&frames.has(step.sourceFrame));
        const speed=Math.max(0.01,item.animation.playbackSpeed||1);
        const duration=steps.reduce((sum,step)=>sum+Math.max(1,Math.trunc(step.durationMs/speed)),0);
        if (!duration) return;
        let time=0;
        const animation=steps.map(step=>{
            const keyframe={offset:time/duration,backgroundPosition:position(frames.get(step.sourceFrame),height),easing:'steps(1, end)'};
            time+=Math.max(1,Math.trunc(step.durationMs/speed));
            return keyframe;
        });
        paint(animationUrl,frames.get(steps[0].sourceFrame),height);
        image.animate(animation,{duration,iterations:item.loop?Infinity:1,fill:'both'});
    }).catch(()=>{});
    return node;
}

export function privateEmoticonToken(id) {
    return `[[hitty-emoticon:${id}]]`;
}

export function renderPrivateEmoticon(node, id) {
    if (!node) return;
    assetData.then(assets => {
        const item = assets.habbicons.find(entry => entry.id === id);
        if (node.isConnected && item) node.replaceChildren(glyph(item, false, 64, true));
    }).catch(() => {});
}

export function openPrivateEmoticons(opener, select) {
    document.dispatchEvent(new CustomEvent('hitty:private-emoticons', {detail:{opener, select}}));
}

export function mountVoltIcons() {
    let atlas, collections, state, opener, privateSelect, lastSent;
    const picker=element('section','volt-icon-picker habbicon-selector-window');
    picker.hidden=true;
    picker.id='hitty-volt-emoticons';
    picker.setAttribute('aria-label','Emoticonos');
    const tools=element('div','habbicon-selector-controls');
    const searchable=element('label','habbicon-selector-search');
    const search=element('input');
    search.type='search';
    search.maxLength=24;
    search.placeholder='Buscar';
    search.setAttribute('aria-label','Buscar emoticonos');
    searchable.append(search);
    const list=element('div','habbicon-selector-sections');
    const feedback=element('p','volt-icon-status');
    feedback.setAttribute('role','status');
    const openCollection=control('Abrir menú',async ()=>{
        closePicker();
        try {
            const [{openVoltPanel}, snapshot] = await Promise.all([
                import('/assets/volt-panels/panels.js?v=9'), voltRequest('icons','')
            ]);
            state = snapshot;
            await openVoltPanel('icons',{
                snapshot:state, opener,
                onIconUpdate(snapshot) { state=snapshot;drawPicker();paintChatTrigger(); }
            });
        } catch (error) {
            picker.hidden=false;
            opener?.setAttribute('aria-expanded','true');
            feedback.textContent=error.message;
            position();
        }
    },'habbicon-selector-book-button');
    tools.append(searchable,openCollection);
    picker.append(tools,list,feedback);
    document.body.append(picker);

    function closePicker(focus=false) {
        picker.hidden=true;
        privateSelect=null;
        opener?.setAttribute('aria-expanded','false');
        if (focus) opener?.focus({preventScroll:true});
    }

    async function request(action,key) {
        feedback.textContent='';
        try {
            const [assets,snapshot]=await Promise.all([assetData,voltRequest(action,key)]);
            state=snapshot;
            atlas=new Map(assets.habbicons.map(item=>[item.id,item]));
            collections=new Map(assets.collectionIcons.map(item=>[item.id,item]));
            if (action==='use_icon') lastSent=Number(key);
            paintChatTrigger();
            drawPicker();
            if (action==='use_icon') closePicker();
        } catch (error) {
            feedback.textContent=error.message;
        }
    }

    function drawPicker() {
        list.replaceChildren();
        if (!state) return;
        const term=search.value.trim().toLocaleLowerCase();
        const available=state.icons.filter(owned);
        const byId=new Map(available.map(item=>[item.id,item]));
        const rows=term ? [['Resultados',available.filter(item=>label(item).toLocaleLowerCase().includes(term)||String(item.id).includes(term))]] : [
            ['Favoritos',available.filter(item=>item.state===3)],
            ['Usados recientemente',state.recent.map(id=>byId.get(id)).filter(Boolean)],
            ...state.sets.map(set=>[groupNames[set.name]||set.name,available.filter(item=>item.collection_id===set.id)])
        ];
        for (const [heading,items] of rows) {
            if (!items.length) continue;
            const section=element('section','habbicon-selector-section');
            const grid=element('div','habbicon-selector-grid');
            for (const item of items) {
                const button=control('',()=>{
                    if (!privateSelect) return request('use_icon',item.id);
                    privateSelect(item.id);
                    closePicker(true);
                },'habbicon-selector-item filled');
                button.title=label(item);
                button.setAttribute('aria-label',label(item));
                button.append(glyph(atlas.get(item.id),false,privateSelect?32:40));
                grid.append(button);
            }
            if (privateSelect) for (let slot=items.length;slot%5;slot++) {
                const empty=element('span','habbicon-selector-item empty');
                empty.setAttribute('aria-hidden','true');
                grid.append(empty);
            }
            section.append(element('h3','habbicon-selector-section-title',heading),grid);
            list.append(section);
        }
        if (!list.childElementCount) list.append(element('p','volt-icon-status','No hay resultados.'));
    }

    function label(item) {
        return item.name.replaceAll('_',' ').replace(/^\p{L}/u,letter=>letter.toLocaleUpperCase('es'));
    }
    function position() {
        if (picker.hidden) return;
        if (!opener?.isConnected) return closePicker();
        const rect=opener.getBoundingClientRect();
        if (privateSelect) {
            const width=picker.offsetWidth;
            picker.style.left=Math.max(5,Math.min(rect.left,innerWidth-width-5))+'px';
            picker.style.bottom=Math.max(5,innerHeight-rect.top+9)+'px';
            list.style.maxHeight=Math.max(42,Math.min(190,rect.top-62))+'px';
            return;
        }
        picker.style.left=Math.max(5,Math.min(rect.right-picker.offsetWidth,innerWidth-picker.offsetWidth-5))+'px';
        picker.style.bottom=Math.max(5,innerHeight-rect.top+12)+'px';
        list.style.maxHeight=Math.max(44,Math.min(244,rect.top-70))+'px';
    }

    function openPicker(trigger, select=null) {
        if (!picker.hidden) {
            const sameOpener=opener===trigger;
            closePicker();
            if (sameOpener) return;
        }
        opener=trigger;
        privateSelect=select;
        picker.classList.toggle('hitty-private-picker',Boolean(select));
        opener.setAttribute('aria-expanded','true');
        opener.setAttribute('aria-controls',picker.id);
        picker.hidden=false;
        search.value='';
        drawPicker();
        position();
        request('icons');
        if (!matchMedia('(pointer: coarse)').matches) search.focus({preventScroll:true});
    }
    document.addEventListener('hitty:private-emoticons',event=>{
        openPicker(event.detail.opener,event.detail.select);
    });
    document.addEventListener('click',event=>{
        const trigger=event.target.closest?.('.nitro-chat-input-container .icon-emoji');
        if (!trigger) {
            if (!picker.hidden && !picker.contains(event.target) && !event.target.closest?.('.hitty-private-emoticons')) closePicker();
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        openPicker(trigger);
    },true);
    function paintChatTrigger() {
        const trigger=document.querySelector('.nitro-chat-input-container .icon-emoji');
        if (!trigger) return;
        trigger.classList.add('volt-icon-trigger');
        trigger.setAttribute('aria-label','Emoticonos');
        trigger.title='Emoticonos';
        const item=atlas?.get(lastSent || state?.recent?.[0]);
        if (trigger.dataset.lastIcon===String(item?.id ?? '') && trigger.querySelector('.volt-chat-trigger-glyph')) return;
        trigger.querySelector('.volt-chat-trigger-glyph')?.remove();
        trigger.dataset.lastIcon=String(item?.id ?? '');
        if (!item) return;
        const collection=collections?.get(state?.icons.find(icon=>icon.id===item.id)?.collection_id);
        if (!collection) return;
        const art=glyph(collection,true,18);
        art.classList.add('volt-chat-trigger-glyph');
        art.setAttribute('aria-hidden','true');
        trigger.append(art);
    }
    const banner=new MutationObserver(()=>{
        const trigger=document.querySelector('.nitro-chat-input-container .icon-emoji');
        if (trigger && !trigger.classList.contains('volt-icon-trigger')) paintChatTrigger();
    });
    banner.observe(document.body,{childList:true,subtree:true});
    paintChatTrigger();
    const initialState=setInterval(()=>{
        if (!Nitro.instance?.communication?.connection?.isAuthenticated) return;
        clearInterval(initialState);
        if (!state) request('icons');
    },400);
    addEventListener('pagehide',()=>{clearInterval(initialState);banner.disconnect();},{once:true});
    document.addEventListener('keydown',event=>{
        if (event.key==='Escape' && !picker.hidden) { event.stopPropagation(); closePicker(true); }
    },true);
    document.addEventListener('hitty:chat-closed',()=>closePicker());
    search.oninput=drawPicker;
    addEventListener('resize',position);
    visualViewport?.addEventListener('resize',position);

    const roomEffects=new Map();
    const filters=element('div');
    filters.setAttribute('aria-hidden','true');
    filters.innerHTML=`<svg width="0" height="0" style="position:absolute"><filter id="volt-reaction-outline" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius="2" result="edge"/>
        <feFlood flood-color="white" result="white"/><feComposite in="white" in2="edge" operator="in" result="stroke"/>
        <feDropShadow in="stroke" dx="1.5" dy="2" stdDeviation="3" flood-color="black" flood-opacity=".55"/>
    </filter></svg>`;
    document.body.append(filters);
    onVoltReaction(async ({room,unit,icon})=>{
        const assets=await assetData.catch(()=>null);
        const item=assets?.habbicons.find(entry=>entry.id===icon);
        if (!item || !roomAvatarBounds(room,unit)) return;
        const slot=room+':'+unit;
        roomEffects.get(slot)?.remove();
        const effect=element('div','volt-room-emoticon');
        effect.dataset.iconId=icon;
        const visual=Nitro.instance.roomEngine.getRoomObject(room,unit,100)?.visualization;
        const angle=visual?._avatarImage?.getDirection();
        const facing=angle>=0&&angle<=2?1:angle>=4&&angle<=6?-1:0;
        if (facing && item.dir && facing!==Math.sign(item.dir)) effect.classList.add('volt-reaction-mirrored');
        const content=element('span','volt-room-emoticon-motion');
        const outline=element('span','volt-room-emoticon-outline');
        outline.append(glyph(item,false,42,true));
        content.append(outline,glyph(item,false,42,true));
        effect.append(content);
        document.body.append(effect);
        roomEffects.set(slot,effect);
        // Volt Renderer HabbiconBubbleAddition, GPL-3.0: separate sprite and outline lifetimes.
        const deadline=performance.now()+3350;
        function tick(time) {
            if (!effect.isConnected) return;
            const bounds=roomAvatarBounds(room,unit);
            if (time>=deadline || !bounds) {
                effect.remove();
                if (roomEffects.get(slot)===effect) roomEffects.delete(slot);
                return;
            }
            const x=Math.round(bounds.x+bounds.width/2)-21, y=Math.round(bounds.y)-50;
            effect.style.transform=`translate(${x}px,${y}px)`;
            requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
    });
}

/* Hitty build: hitty-emoticons-2026.12.12 */
