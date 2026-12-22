const chatInput = '#toolbar-chat-input-container input.chat-input';
const art = '/assets/images/hitty-godot/icons/';

function iconButton(label, image) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    const glyph = document.createElement('img');
    glyph.src = image;
    glyph.alt = '';
    button.append(glyph);
    return button;
}

export function mountWorldDock(root, cancelAim, closePowers) {
    const html = document.documentElement;
    const q = selector => root.querySelector(selector);
    const profile = q('.rpg-identity');
    const vitals = q('.rpg-identity-details');
    const menu = q('.rpg-character-menu');
    const portrait = q('.rpg-portrait');
    const actions = q('.rpg-auxiliary');
    const powers = q('.rpg-abilities');
    const toolbar = q('.rpg-dock');
    profile.classList.add('hitty-room-dock', 'hitty-world-profile');
    portrait.classList.add('hitty-room-portrait');
    actions.classList.add('hitty-room-actions');
    actions.id = 'hitty-world-actions';
    powers.id = 'hitty-world-power-actions';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'hitty-room-toggle';
    toggle.setAttribute('aria-controls', actions.id);
    const showActions = visible => {
        actions.hidden = !visible;
        toggle.setAttribute('aria-expanded', String(visible));
        toggle.setAttribute('aria-label', visible ? 'Ocultar accesos del mundo' : 'Mostrar accesos del mundo');
    };
    toggle.onclick = () => showActions(actions.hidden);
    showActions(true);
    const upper = document.createElement('div');
    upper.className = 'hitty-world-profile-upper';
    upper.append(toggle, actions);
    const lower = document.createElement('div');
    lower.className = 'hitty-world-profile-lower';
    lower.append(vitals, portrait);
    profile.append(upper, lower);
    menu.hidden = true;

    const chat = iconButton('Abrir chat', '/assets/images/habbo-rpg-v2/icon-chat.png');
    chat.className = 'hitty-world-chat-toggle';
    chat.setAttribute('aria-controls', 'toolbar-chat-input-container');
    chat.setAttribute('aria-expanded', 'false');
    let keyboardWasOpen = false;
    const setChat = open => {
        const wasOpen = html.classList.contains('hitty-world-chat-open');
        html.classList.toggle('hitty-world-chat-open', open);
        chat.setAttribute('aria-expanded', String(open));
        chat.setAttribute('aria-label', open ? 'Cerrar chat' : 'Abrir chat');
        if (!open && wasOpen) {
            keyboardWasOpen = false;
            document.dispatchEvent(new Event('hitty:discard-chat-draft'));
            document.querySelector(chatInput)?.blur();
            document.dispatchEvent(new Event('hitty:chat-closed'));
        }
    };
    chat.onclick = () => {
        const open = !html.classList.contains('hitty-world-chat-open');
        if (open) {
            cancelAim();
            closePowers();
        }
        setChat(open);
        const input = open && document.querySelector(chatInput);
        if (input) {
            input.enterKeyHint = 'send';
            input.setAttribute('aria-label', 'Mensaje');
            input.focus({preventScroll: true});
        }
    };
    const left = document.createElement('div');
    left.className = 'hitty-world-left';
    left.append(chat);
    if (html.classList.contains('hitty-touch-web')) {
        left.append(q('.rpg-dock-horse'));
        root.append(toolbar.querySelector('.rpg-buffs'));
    }
    root.append(left);
    const viewport = window.visualViewport;
    const fitKeyboard = () => {
        if (!viewport) return;
        const obscured = Math.max(0, innerHeight - viewport.height - viewport.offsetTop);
        html.style.setProperty('--hitty-keyboard-gap', obscured + 'px');
        if (!html.classList.contains('hitty-world-chat-open')) return;
        if (obscured > 95) keyboardWasOpen = true;
        else if (keyboardWasOpen && obscured < 24) setChat(false);
    };
    const outside = event => {
        if (html.classList.contains('hitty-world-chat-open') &&
            !event.target.closest?.('#toolbar-chat-input-container, .hitty-world-chat-toggle')) {
            setChat(false);
            if (event.target instanceof HTMLCanvasElement) {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        }
    };
    const blur = event => { if (event.target.matches?.(chatInput)) setChat(false); };
    const escape = event => {
        if (event.key === 'Escape' && html.classList.contains('hitty-world-chat-open')) setChat(false);
    };
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape, true);
    window.addEventListener('focusout', blur);
    viewport?.addEventListener('resize', fitKeyboard);
    viewport?.addEventListener('scroll', fitKeyboard);
    window.addEventListener('pagehide', () => {
        viewport?.removeEventListener('resize', fitKeyboard);
        viewport?.removeEventListener('scroll', fitKeyboard);
        window.removeEventListener('pointerdown', outside, true);
        window.removeEventListener('keydown', escape, true);
        window.removeEventListener('focusout', blur);
    }, {once: true});

    const hint = document.createElement('output');
    hint.className = 'hitty-power-aim';
    hint.setAttribute('aria-live', 'polite');
    hint.hidden = true;
    root.append(hint);

    const layout = document.createElement('div');
    layout.className = 'hitty-world-dock-layout';
    root.append(layout);
    layout.append(toolbar, profile);

    function aiming(name) {
        hint.hidden = !name;
        hint.textContent = name ? `${name} · Toca el terreno para lanzar` : '';
    }
    function leave() {
        closePowers();
        setChat(false);
        aiming('');
    }
    profile.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !actions.hidden) {
            event.stopPropagation();
            showActions(false);
            toggle.focus();
        }
    });
    return {aiming, enter: () => showActions(true), leave};
}
