const gap = 42;
const margin = 22;
const glyph = '/assets/images/hitty-godot/icons/icon-lightning.png';
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

export function radialPositions(center, bounds, amount) {
    const fits = ({x, y}) => x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
    const filled = [];
    const limit = Math.hypot(bounds.right - bounds.left, bounds.bottom - bounds.top);
    for (let radius = 64; filled.length < amount && radius <= limit + gap; radius += gap + 4) {
        const count = Math.floor(Math.PI / Math.asin(gap / (2 * radius)));
        let best = [];
        for (let offset = 0; offset < 4; offset++) {
            const options = Array.from({length: count}, (_, index) => {
                const angle = -Math.PI / 2 + (index + offset / 4) * Math.PI * 2 / count;
                return {x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius};
            }).filter(fits);
            if (options.length > best.length) best = options;
        }
        filled.push(...best.slice(0, amount - filled.length));
    }
    return filled;
}

export function mountTouchPowers(root, sources, toolbar, getAccount) {
    const layer = document.createElement('div');
    layer.className = 'hitty-touch-powers';
    const wheel = document.createElement('div');
    wheel.id = 'hitty-power-wheel';
    wheel.hidden = true;
    wheel.setAttribute('role', 'group');
    wheel.setAttribute('aria-label', 'Elegir poder');
    const quick = document.createElement('div');
    quick.className = 'hitty-quick-powers';
    quick.setAttribute('role', 'group');
    quick.setAttribute('aria-label', 'Cuatro poderes rápidos');
    const main = document.createElement('button');
    main.type = 'button';
    main.className = 'hitty-power-orb';
    main.setAttribute('aria-controls', wheel.id);
    const image = document.createElement('img');
    image.alt = '';
    main.append(image);
    layer.append(quick, wheel, main);
    root.append(layer);

    let account, selected = null, anchor = null, center, gesture;
    const key = () => 'hitty:touch-powers:v1:' + account;
    function save() {
        if (!account) return;
        try { localStorage.setItem(key(), JSON.stringify({selected, anchor})); } catch {}
    }
    function syncAccount() {
        const next = Number(getAccount());
        if (!Number.isSafeInteger(next) || next <= 0 || account === next) return;
        account = next;
        try {
            const value = JSON.parse(localStorage.getItem(key()));
            selected = sources.has(value?.selected) ? value.selected : null;
            anchor = Number.isFinite(value?.anchor?.x) && Number.isFinite(value?.anchor?.y) ? value.anchor : null;
        } catch {}
    }
    function bounds() {
        const view = window.visualViewport;
        const x = view?.offsetLeft || 0, y = view?.offsetTop || 0;
        return {left: x + margin, top: y + margin, right: x + (view?.width || innerWidth) - margin,
            bottom: y + Math.min(view?.height || innerHeight, innerHeight - y - 68) - margin};
    }
    function place(control, point) {
        control.style.left = point.x + 'px';
        control.style.top = point.y + 'px';
    }
    function layout() {
        const box = bounds();
        const gapX = box.right - box.left, gapY = box.bottom - box.top;
        center = {x: clamp(box.left + gapX * (anchor?.x ?? 1) - (anchor ? 0 : 10), box.left + 6, box.right - 6),
            y: clamp(box.top + gapY * (anchor?.y ?? 1) - (anchor ? 0 : 8), box.top + 6, box.bottom - 6)};
        place(main, center);
        if (!wheel.hidden) {
            const positions = radialPositions(center, box, wheel.children.length);
            [...wheel.children].forEach((button, index) => {
                button.hidden = !positions[index];
                if (positions[index]) place(button, positions[index]);
            });
        }
        const left = [50, 92, 134, 176].map(dx => ({x: center.x - dx, y: center.y}));
        const right = [50, 92, 134, 176].map(dx => ({x: center.x + dx, y: center.y}));
        const fitted = [...left, ...right].filter(point => point.x >= box.left && point.x <= box.right);
        const positions = fitted.length >= 4 ? fitted : radialPositions(center, box, 4);
        [...quick.children].forEach((button, index) => { if (positions[index]) place(button, positions[index]); });
    }
    function cast(power) {
        const source = sources.get(power);
        if (source && !source.disabled) source.click();
    }
    function update() {
        syncAccount();
        const source = sources.get(selected);
        const src = source?.querySelector('img')?.getAttribute('src') || glyph;
        if (image.getAttribute('src') !== src) image.src = src;
        main.setAttribute('aria-label', source ? source.getAttribute('aria-label') + ' · Mantén pulsado para elegir' : 'Poderes');
        main.classList.toggle('is-unavailable', Boolean(source?.disabled));
        main.classList.toggle('is-aimed', Boolean(source?.classList.contains('is-aimed')));
        for (const group of [quick, wheel]) for (const control of group.children) {
            const native = sources.get(Number(control.dataset.power));
            control.classList.toggle('is-aimed', native.classList.contains('is-aimed'));
            control.classList.toggle('is-active', native.getAttribute('aria-pressed') === 'true');
            control.classList.toggle('is-unavailable', native.disabled);
            if (group === quick) control.disabled = native.disabled;
            else control.setAttribute('aria-pressed', String(Number(control.dataset.power) === selected));
        }
    }
    function show(open) {
        wheel.hidden = !open;
        quick.hidden = open;
        main.setAttribute('aria-expanded', String(open));
        update();
        layout();
    }
    const host = toolbar.querySelector('.rpg-abilities');
    function rebuild() {
        const order = [...host.children].map(slot => Number(slot.dataset.power));
        for (const [group, values] of [[quick, order.slice(0, 4)], [wheel, order]]) {
            group.replaceChildren(...values.map(power => {
                const source = sources.get(power);
                const control = document.createElement('button');
                control.type = 'button';
                control.className = 'hitty-power-pearl';
                control.dataset.power = String(power);
                control.setAttribute('aria-label', source.getAttribute('aria-label'));
                const icon = source.querySelector('img').cloneNode();
                icon.draggable = false;
                control.append(icon);
                control.onclick = () => {
                    if (group === quick) cast(power);
                    else { selected = power; save(); show(false); }
                };
                return control;
            }));
        }
        update();
        layout();
    }
    const observer = new MutationObserver(records => {
        if (records.some(record => record.type === 'childList' && record.target === host)) rebuild();
        else update();
    });
    observer.observe(host, {childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-pressed', 'class']});

    function activate() {
        syncAccount();
        if (!wheel.hidden) show(false);
        else if (selected) cast(selected);
        else show(true);
    }
    main.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0 || gesture) return;
        event.preventDefault();
        layout();
        gesture = {id: event.pointerId, x: event.clientX, y: event.clientY,
            from: {...center}, moved: false, held: false,
            timer: setTimeout(() => { if (gesture) { gesture.held = true; show(true); } }, 360)};
        main.setPointerCapture(event.pointerId);
    });
    main.addEventListener('pointermove', event => {
        if (gesture?.id !== event.pointerId) return;
        const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
        if (!gesture.moved && Math.hypot(dx, dy) < 7) return;
        gesture.moved = true;
        clearTimeout(gesture.timer);
        const box = bounds();
        anchor = {x: clamp((gesture.from.x + dx - box.left) / Math.max(1, box.right - box.left), 0, 1),
            y: clamp((gesture.from.y + dy - box.top) / Math.max(1, box.bottom - box.top), 0, 1)};
        layout();
    });
    function finish(event) {
        if (gesture?.id !== event.pointerId) return;
        const {moved, held, timer} = gesture;
        gesture = null;
        clearTimeout(timer);
        if (moved) save();
        else if (!held && event.type === 'pointerup') activate();
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) main.addEventListener(type, finish);
    main.addEventListener('click', event => { if (event.detail === 0 && !event.pointerType) activate(); });
    const events = new AbortController();
    const options = {signal: events.signal};
    window.addEventListener('resize', layout, options);
    window.visualViewport?.addEventListener('resize', layout, options);
    window.visualViewport?.addEventListener('scroll', layout, options);
    window.addEventListener('pointerdown', event => {
        if (!wheel.hidden && !layer.contains(event.target)) show(false);
    }, {...options, capture: true});
    layer.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !wheel.hidden) { show(false); main.focus(); }
    });
    window.addEventListener('pagehide', () => {
        clearTimeout(gesture?.timer);
        observer.disconnect();
        events.abort();
    }, {once: true});
    rebuild();
    show(false);
    return {close: () => show(false)};
}
