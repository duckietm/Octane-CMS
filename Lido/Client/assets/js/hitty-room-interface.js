import {N as Nitro} from '../nitro-renderer.edf40803.js';
import {createHudAction} from './hitty-hud-icons.js?v=3';

const roomActions = [
    ['Todas las salas', 'home', 'navigator/search/hotel_view'],
    ['Tienda', 'catalog', 'catalog/toggle'],
    ['Amigos', 'party', 'friends/toggle'],
    ['Ruta de recompensas', 'trophy', 'hitty:reward-track'],
    ['Ajustes', 'settings', 'user-settings/toggle']
];
const windows = '.nitro-card, .equipment-panel, .snowstorm-window, .battleball-window, .lido-window';
const voltWindows = '.nitro-wired, .nitro-friends, .nitro-friends-messenger, .user-profile:not(.small-profile), .hitty-furni-card, .hitty-volt-unit-info';
const chatSelector = '.nitro-chat-input-container input.chat-input';
const textControl = 'input, textarea, select, [contenteditable], [role="textbox"]';
const landscape = model => model?.startsWith('hitty_stream_') || model?.startsWith('hitty_dungeon_');

function button(label, className, clicked) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = className;
    control.title = label;
    control.setAttribute('aria-label', label);
    control.addEventListener('click', clicked);
    return control;
}

export function buildWallet() {
    const balances = document.createElement('div');
    balances.className = 'hitty-catalog-balances';
    balances.setAttribute('aria-label', 'Saldo disponible');
    for (const [name, label] of [['credits', 'Créditos'], ['diamond', 'Diamantes']]) {
        const group = document.createElement('span');
        const value = document.createElement('b');
        const currency = document.createElement('img');
        currency.src = '/assets/images/volt-ui/' + name + '.png?v=purse';
        currency.alt = label;
        group.append(currency, value);
        balances.append(group);
    }
    return balances;
}

export function refreshWallets() {
    const purse = document.querySelectorAll('.nitro-purse-container > .nitro-purse-button');
    const values = [0,1].map(index => {
        const balance = purse[index];
        return balance?.querySelector('.text-end')?.textContent.trim() ||
            balance?.textContent.match(/[\d.,\s]+\d|\d/)?.[0].trim() || '—';
    });
    for (const display of document.querySelectorAll('.hitty-catalog-balances')) {
        [...display.querySelectorAll('b')].forEach((target, index) => {
            if (target.textContent !== values[index]) target.textContent = values[index];
        });
    }
}

function updateFriends(card) {
    const native = card.querySelector('.nitro-friends-footer');
    if (!native) return;
    card.classList.add('hitty-volt-friends');
    if (!card.querySelector('.hitty-friends-base')) {
        const base=document.createElement('span');
        base.className='hitty-friends-base';
        base.setAttribute('aria-hidden','true');
        card.append(base);
    }
    const searchHeader=()=>card.querySelector('.accordion-dark-grey .nitro-card-accordion-set-header');
    if (!card.querySelector('.hitty-friends-category')) {
        const category=document.createElement('details');
        category.className='hitty-friends-category';
        const title=document.createElement('summary');
        title.textContent='Amigos';
        category.append(title);
        for (const [name,selector] of [['En línea','.accordion-blue'],['Desconectados','.accordion-grey'],['Solicitudes','.accordion-orange'],['Buscar','.accordion-dark-grey']]) {
            const control=button(name,'hitty-friends-category-option',()=>{
                const section=card.querySelector(selector);
                if (section && !section.classList.contains('active')) section.querySelector('.nitro-card-accordion-set-header')?.click();
                category.open=false;
            });
            category.append(control);
        }
        card.querySelector('.nitro-card-header')?.after(category);
    }
    const phone = card.querySelector('.hitty-friends-footer');
    if (!phone) {
        const bar = document.createElement('div');
        bar.className = 'hitty-friends-footer';
        const selectedAction = name => card.querySelector('.nitro-card-accordion-set-content .bg-primary .icon-'+name);
        const actions = [
            ['invite', 'Invitar a una sala', () => native.querySelector('.btn')?.click()],
            ['home', 'Abrir el perfil del amigo seleccionado', () => selectedAction('eye')?.click()],
            ['search', 'Buscar amigos', () => {
                if (!searchHeader()?.parentElement.classList.contains('active')) searchHeader()?.click();
                requestAnimationFrame(()=>card.querySelector('.accordion-dark-grey input')?.focus());
            }],
            ['delete', 'Eliminar amigos seleccionados', () => native.querySelectorAll('.btn')[1]?.click()]
        ];
        for (const [name, label, run] of actions) {
            const control = button(label, 'hitty-friends-control', run);
            control.dataset.action = name;
            const glyph = document.createElement('img');
            const art={invite:'room_invite',home:'open_homepage',search:'search',delete:'remove_friend_bin'};
            glyph.src = '/assets/volt-panels/media/images/friends/swf/' + art[name] + '.png';
            glyph.alt = '';
            control.append(glyph);
            bar.append(control);
        }
        native.after(bar);
    }
    const row = card.querySelector('.hitty-friends-footer');
    const selected = card.querySelectorAll('.nitro-card-accordion-set-content .bg-primary.text-white');
    row.querySelector('[data-action="home"]').disabled = selected.length!==1 || !selected[0].querySelector('.icon-eye');
    row.querySelector('[data-action="invite"]').disabled = !native.querySelector('.btn');
    row.querySelector('[data-action="delete"]').disabled = !native.querySelectorAll('.btn')[1];
    for (const glyph of card.querySelectorAll('.nitro-friends-spritesheet:is(.icon-chat,.icon-follow)[title]:not([role])')) {
        glyph.tabIndex = 0;
        glyph.setAttribute('role', 'button');
        glyph.setAttribute('aria-label', glyph.title);
        glyph.addEventListener('keydown', event => {
            if (event.key !== ' ' && event.key !== 'Enter') return;
            event.preventDefault();
            glyph.click();
        });
    }
}

function dismissPayday() {
    for (const alert of document.querySelectorAll('.nitro-alert')) {
        if (alert.classList.contains('hitty-payday-dismissed')) continue;
        const message = alert.textContent.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
        if (!/(?:jour de paie hc|payday.{0,24}\bhc\b|\bhc\b.{0,24}payday|dia de pago.{0,24}\bhc\b|\bhc\b.{0,24}dia de pago)/.test(message)) continue;
        const close = alert.querySelector('.nitro-card-header .nitro-card-header-close') ||
            [...alert.querySelectorAll('button')].find(control => /^(?:cerrar|close|fermer|ok)$/i.test(control.textContent.trim()));
        if (!close) continue;
        alert.classList.add('hitty-payday-dismissed');
        close.click();
    }
}

function startChat(event, roomVisible) {
    if (!roomVisible || event.defaultPrevented || event.isComposing || event.repeat ||
        event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1 ||
        event.target.closest?.(textControl) || !/[^\s]/.test(event.key) ||
        document.querySelector('.lido-room,.snow-shell,.bb-shell,[aria-modal="true"]:not([hidden])')) return;
    const input = document.querySelector(chatSelector);
    if (!input || input.disabled || !input.getClientRects().length || document.activeElement === input) return;
    event.preventDefault();
    event.stopPropagation();
    input.focus({preventScroll: true});
    const value = (input.value + event.key).slice(0, input.maxLength > 0 ? input.maxLength : undefined);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.setSelectionRange(value.length, value.length);
    input.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: event.key}));
}

function drawPortrait(cropped, avatar) {
    const draw = () => {
        if (!cropped.width || !cropped.height) return;
        const canvas = document.createElement('canvas');
        canvas.width = cropped.width;
        canvas.height = cropped.height;
        const context = canvas.getContext('2d');
        context.drawImage(cropped, 0, 0);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let left = canvas.width, right = 0, top = canvas.height, bottom = 0;
        for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
            if (!pixels[(y * canvas.width + x) * 4 + 3]) continue;
            left = Math.min(left, x); right = Math.max(right, x);
            top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
        if (left > right || top > bottom) return;
        const head = document.createElement('canvas');
        head.width = right - left + 1;
        head.height = bottom - top + 1;
        head.getContext('2d').drawImage(canvas, left, top, head.width, head.height, 0, 0, head.width, head.height);
        avatar.src = head.toDataURL();
        avatar.hidden = false;
    };
    if (cropped.complete) draw();
    else cropped.addEventListener('load', draw, {once:true});
}

export function mountRoomInterface() {
    const html = document.documentElement;
    const client = () => Nitro.instance;
    const open = action => client()?.createLinkEvent(action);
    const dock = document.createElement('section');
    dock.className = 'hitty-room-dock';
    dock.hidden = true;
    dock.setAttribute('aria-label', 'Controles de sala');
    const actions = document.createElement('nav');
    actions.className = 'hitty-room-actions';
    actions.id = 'hitty-room-actions';
    actions.setAttribute('aria-label', 'Accesos de sala');
    for (const [label, art, action] of roomActions) {
        const control = createHudAction(label, art, () => {
            if (action === 'hitty:reward-track') document.dispatchEvent(new Event(action));
            else open(action);
        });
        actions.append(control);
    }
    function expand(visible) {
        actions.hidden = !visible;
        toggle.setAttribute('aria-expanded', String(visible));
        toggle.setAttribute('aria-label', visible ? 'Ocultar accesos de sala' : 'Mostrar accesos de sala');
    }
    const toggle = button('Ocultar accesos de sala', 'hitty-room-toggle', () => expand(actions.hidden));
    toggle.setAttribute('aria-controls', actions.id);
    expand(true);
    const portrait = button('Abrir baúl', 'hitty-room-portrait', () => open('inventory/toggle'));
    const avatar = document.createElement('img');
    avatar.hidden = true;
    avatar.alt = '';
    portrait.append(avatar);
    dock.append(actions, toggle, portrait);
    document.body.append(dock);
    dock.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || actions.hidden) return;
        expand(false);
        toggle.focus();
    });

    let signature = '';
    let roomVisible = false;
    let lastRoom = null;
    let dockRoom = null;
    const compactRoom = matchMedia('(pointer: coarse) and (max-width: 640px)');
    function update() {
        if (document.hidden) return;
        const nitro = client();
        const engine = nitro?.roomEngine;
        const id = engine?.activeRoomId;
        const model = id && engine.getRoomInstanceModelName(id);
        const session = id && nitro.roomSessionManager?.getSession(id);
        const own = session && engine.getRoomObject(id, session.ownRoomIndex, 100);
        const visible = Boolean(model && own && !landscape(model) && !document.querySelector('.nitro-hotel-view'));
        if (id !== lastRoom && visible && engine.getRoomInstanceRenderingCanvas(id, 1)) {
            if (compactRoom.matches) engine.setRoomInstanceRenderingCanvasScale(id, 1, .75, null, null, true);
            lastRoom = id;
        } else if (!visible) lastRoom = null;
        if (roomVisible !== visible) {
            roomVisible = visible;
            dock.hidden = !visible;
            html.classList.toggle('hitty-classic-room-hud', visible);
        }
        if (visible && dockRoom !== id) expand(true);
        dockRoom = visible ? id : null;
        const figure = visible && nitro.sessionDataManager?.figure;
        if (figure && figure !== signature) {
            const image = nitro.avatar?.createAvatarImage(figure, 'h');
            if (image) {
                image.setDirection('head', 4);
                const cropped = image.getCroppedImage('head');
                if (cropped?.src && !image.isPlaceholder()) {
                    drawPortrait(cropped, avatar);
                    signature = figure;
                }
                image.dispose();
            }
        }
    }
    const keydown = event => {
        const world = html.classList.contains('hitty-outdoor-hud');
        startChat(event, roomVisible && !world);
    };
    document.addEventListener('keydown', keydown, true);

    function placeStyles() {
        const popup = document.querySelector('.nitro-chat-style-selector-container');
        const chat = document.querySelector('#toolbar-chat-input-container');
        if (!popup || !chat?.getClientRects().length) return;
        const wrapper = popup.parentElement;
        const bounds = chat.getBoundingClientRect();
        wrapper.classList.add('rpg-chat-popover', 'hitty-chat-styles-popover');
        wrapper.style.setProperty('left', Math.max(5, bounds.left)+'px', 'important');
        wrapper.style.setProperty('bottom', Math.max(5, innerHeight-bounds.top+4)+'px', 'important');
        popup.style.maxHeight = Math.max(74, Math.min(305, bounds.top - (window.visualViewport?.offsetTop || 0) - 8)) + 'px';
    }
    window.addEventListener('resize', placeStyles);
    window.visualViewport?.addEventListener('resize', placeStyles);
    window.visualViewport?.addEventListener('scroll', placeStyles);

    function updateWindows() {
        for (const card of document.querySelectorAll(windows)) {
            card.classList.toggle('hitty-window-frame', !card.matches(voltWindows));
        }
        for (const navigation of document.querySelectorAll('.nitro-catalog .catalog-navigation')) {
            if (!navigation.querySelector('.hitty-catalog-balances')) navigation.prepend(buildWallet());
        }
        refreshWallets();
        placeStyles();
        for (const friends of document.querySelectorAll('.nitro-friends')) updateFriends(friends);
        for (const header of document.querySelectorAll('.nitro-navigator .nitro-card-header')) {
            if (header.querySelector('.hitty-navigator-help,[aria-label="Ayuda"]')) continue;
            const help = button('Ayuda del navegador', 'hitty-navigator-help', () => open('help/show'));
            help.textContent = '?';
            header.append(help);
        }
        dismissPayday();
    }
    let pending = 0;
    const relevant = '.nitro-purse-container, .nitro-catalog, .nitro-alert, .nitro-chat-style-selector-container, ' + windows;
    const observer = new MutationObserver(records => {
        if (pending || !records.some(record => {
            const target = record.target.nodeType === Node.TEXT_NODE ? record.target.parentElement : record.target;
            if (target?.closest?.('.hitty-catalog-balances')) return false;
            return target?.closest?.('.nitro-purse-container, .nitro-alert, .nitro-friends') || [...record.addedNodes].some(node =>
                node.nodeType === Node.ELEMENT_NODE && (node.matches(relevant) || node.querySelector(relevant)));
        })) return;
        pending = requestAnimationFrame(() => { pending = 0; updateWindows(); });
    });
    observer.observe(document.body, {subtree: true, childList: true, characterData: true});
    const timer = setInterval(update, 250);
    updateWindows();
    update();
    addEventListener('pagehide', () => {
        observer.disconnect();
        cancelAnimationFrame(pending);
        clearInterval(timer);
        document.removeEventListener('keydown', keydown, true);
        window.removeEventListener('resize', placeStyles);
        window.visualViewport?.removeEventListener('resize', placeStyles);
        window.visualViewport?.removeEventListener('scroll', placeStyles);
    }, {once: true});
}

/* Hitty build: hitty-rooms-2026.12.12 */
