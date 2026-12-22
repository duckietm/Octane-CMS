import {N as Nitro} from '../nitro-renderer.edf40803.js';
import {onVoltWiredVisual} from './volt-connection.js';

export function mountVoltWiredVisuals() {
    const states = new Map();
    const spriteStates = new WeakMap();
    const layer = document.createElement('div');
    layer.className = 'volt-wired-visual-layer';
    document.body.append(layer);
    let animation = 0;
    let clickPolicy;
    const installers=new WeakSet();

    function clicks(data) {
        clickPolicy=data;
        const engine=Nitro.instance?.roomEngine;
        const router=engine?._roomObjectEventHandler;
        if (!router||installers.has(router)) return;
        installers.add(router);
        for (const method of ['handleRoomObjectMouseClickEvent','handleRoomObjectMouseDoubleClickEvent']) {
            const original=router[method];
            if (typeof original!=='function') continue;
            router[method]=function(event,room) {
                const operation=this.getSelectedRoomObjectData(room)?.operation;
                if (!event||room!==clickPolicy?.room||engine.activeRoomId!==room||engine.isPlayingGame()||
                    (operation&&operation!=='OBJECT_UNDEFINED')||event.shiftKey||event.ctrlKey||event.altKey) return original.call(this,event,room);
                const category=engine.getRoomObjectCategoryForType(event.objectType);
                if (category===100&&clickPolicy.avatar===2||category===10&&clickPolicy.furniture===1) return;
                if (category===100&&clickPolicy.avatar===1&&method==='handleRoomObjectMouseClickEvent') {
                    const pass=new Proxy(event,{get(target,key){return key==='eventId'?null:Reflect.get(target,key,target);}});
                    return original.call(this,pass,room);
                }
                return original.call(this,event,room);
            };
        }
    }

    function leaderboard(data) {
        if (Nitro.instance?.roomEngine?.activeRoomId!==data.room) return;
        const panel=document.createElement('dialog');
        panel.className='volt-wired-calendar';
        const title=document.createElement('header');
        title.className='volt-window-title';
        title.textContent=data.caption||'Clasificación WIRED';
        const close=document.createElement('button');
        close.className='volt-window-close'; close.textContent='×'; close.ariaLabel='Cerrar';
        close.onclick=()=>panel.close();
        title.append(close);
        const rows=document.createElement('ol');
        for (const row of data.rows ?? []) {
            const line=document.createElement('li');
            line.textContent=row.name+' · '+row.value;
            rows.append(line);
        }
        if (!rows.childElementCount) {
            const empty=document.createElement('p');
            empty.textContent='Todavía no hay puntuaciones.';
            rows.append(empty);
        }
        panel.addEventListener('close',()=>panel.remove(),{once:true});
        panel.append(title,rows);
        document.body.append(panel);
        panel.show();
    }

    function receive(data) {
        if (data.kind==='clicks') return clicks(data);
        if (data.kind==='leaderboard') return leaderboard(data);
        const key = [data.room, data.kind, data.id, Number(data.user)].join(':');
        states.get(key)?.element?.remove();
        const direct = data.kind === 'opacity' || data.kind === 'highlight'||data.kind==='motion';
        let element;
        if (!direct) {
            element = document.createElement('div');
            element.className = 'volt-wired-visual volt-wired-visual-' + data.kind;
            const caption = document.createElement('span');
            caption.textContent = data.caption ?? '';
            const display = document.createElement('strong');
            if (data.kind !== 'label') display.textContent = data.display ?? data.value;
            if (['boss', 'health', 'progress'].includes(data.kind)) {
                const meter = document.createElement('progress');
                meter.max = data.max;
                meter.value = Math.max(0, data.value);
                element.append(caption, meter, display);
            } else element.append(caption, display);
            layer.append(element);
        }
        const now = performance.now();
        const deadline = direct || data.fixed ? Infinity : now + (data.kind === 'label' ? 6000 : 4800);
        states.set(key, {data, element, deadline, received:now});
        if (!animation) animation = requestAnimationFrame(update);
    }

    function update(time) {
        animation = 0;
        const engine = Nitro.instance?.roomEngine;
        const room = engine?.activeRoomId;
        const objects = new Map();
        for (const [key, state] of states) {
            const {data, element} = state;
            if (time > state.deadline || (room !== data.room && time - state.received > 3500)) {
                element?.remove();
                states.delete(key);
                continue;
            }
            if (room !== data.room) {
                if (element) element.hidden = true;
                continue;
            }
            const category = data.user ? 100 : 10;
            if (data.kind==='motion') {
                const object=engine.getRoomObject(room,data.id,category);
                const ratio=Math.max(0,Math.min(1,(time-state.received)/data.duration));
                if (object?.getLocation()) {
                    const progress=data.curve===1?ratio*ratio:data.curve===2?1-(1-ratio)**2:ratio;
                    const height=data.curve===3 ? 4*ratio*(1-ratio)*data.strength/100 : 0;
                    const vector=object.getLocation().constructor;
                    object.setLocation(new vector(data.oldX+(data.x-data.oldX)*progress,
                        data.oldY+(data.y-data.oldY)*progress,data.oldZ+(data.z-data.oldZ)*progress+height));
                }
                if (ratio>=1) states.delete(key);
                continue;
            }
            if (element) {
                const bounds = engine.getRoomObjectBoundingRectangle(room, data.id, category, 1);
                element.hidden = !bounds || bounds.width < 1;
                if (!element.hidden) element.style.transform = `translate(${Math.round(bounds.x + bounds.width / 2)}px,${Math.round(bounds.y - 8)}px)`;
                continue;
            }
            const object = engine.getRoomObject(room, data.id, category);
            if (!object?.visualization) continue;
            const policy = objects.get(object) ?? {};
            policy[data.kind] = data;
            objects.set(object, policy);
        }
        for (const [object, policy] of objects) {
            const visualization = object.visualization;
            for (let index = 0; index < visualization.spriteCount; index++) {
                const sprite = visualization.getSprite(index);
                if (!sprite) continue;
                const previous = spriteStates.get(sprite) ?? {};
                if (policy.opacity) {
                    const alpha = sprite.alpha === previous.modifiedAlpha ? previous.alpha : sprite.alpha;
                    previous.alpha = alpha;
                    previous.modifiedAlpha = Math.round(alpha * policy.opacity.value / 100);
                    if (sprite.alpha !== previous.modifiedAlpha) sprite.alpha = previous.modifiedAlpha;
                }
                if (policy.highlight) {
                    const color = sprite.color === previous.modifiedColor ? previous.color : sprite.color;
                    const intensity = policy.highlight.value / 100;
                    const tint = policy.highlight.color;
                    previous.color = color;
                    previous.modifiedColor = [0,8,16].reduce((value,shift) =>
                        value | (Math.round(((color >> shift) & 255) * (1-intensity) + ((tint >> shift) & 255) * intensity) << shift), 0);
                    if (sprite.color !== previous.modifiedColor) sprite.color = previous.modifiedColor;
                }
                spriteStates.set(sprite, previous);
            }
        }
        if (states.size) animation = requestAnimationFrame(update);
    }
    onVoltWiredVisual(receive);
}
