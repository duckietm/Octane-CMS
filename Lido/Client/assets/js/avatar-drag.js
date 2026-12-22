export function clampAvatar(x, y, width, height, size = 76) {
    return {
        x: Math.max(8, Math.min(x, Math.max(8, width - size - 8))),
        y: Math.max(12, Math.min(y, Math.max(12, height - size - 80))),
    };
}

export function placeAvatarMenu(x, y, width, height, menuWidth, menuHeight, size = 76) {
    const edge = 8, top = 12, bottom = height - 80, gap = 0;
    const w = Math.min(menuWidth, width - edge * 2);
    let h = Math.min(menuHeight, bottom - top);
    const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
    let side, px, py;
    if (x - gap - w >= edge) {
        side = 'left'; px = x - gap - w;
    } else if (x + size + gap + w <= width - edge) {
        side = 'right'; px = x + size + gap;
    } else {
        const above = y - gap - top, below = bottom - y - size - gap;
        side = above >= h || above >= below ? 'top' : 'bottom';
        h = Math.max(1, Math.min(h, side === 'top' ? above : below));
        px = clamp(x + size / 2 - w / 2, edge, width - edge - w);
        py = side === 'top' ? y - gap - h : y + size + gap;
    }
    if (side === 'left' || side === 'right') py = clamp(y + size / 2 - h / 2, top, bottom - h);
    const horizontal = side === 'left' || side === 'right';
    // A broad, flush join masks the circle's arc and the panel border.
    // The panel itself remains outside the avatar, so no controls are covered.
    const neck = horizontal
        ? { x: side === 'left' ? px + w - x - 4 : size - 10, y: size / 2 - 24, w: 14, h: 48 }
        : { x: size / 2 - 24, y: side === 'top' ? py + h - y - 4 : size - 10, w: 48, h: 14 };
    return { side, x: px, y: py, width: w, height: h, neck };
}

// Draw the panel and avatar as one outline, not two bordered surfaces with a bridge.
export function avatarSurface(placement, x, y, size = 76) {
    const directions = { left: [1, 0], right: [-1, 0], top: [0, 1], bottom: [0, -1] };
    const [dx, dy] = directions[placement.side];
    const project = (px, py) => [px * dx + py * dy, -px * dy + py * dx];
    const corners = [[placement.x - x, placement.y - y],
        [placement.x - x + placement.width, placement.y - y + placement.height]].map(([px, py]) => project(px, py));
    const [cu, cv] = project(size / 2, size / 2);
    const radius = size / 2 - 1;
    const l = Math.min(...corners.map(p => p[0])) + 1;
    const t = Math.min(...corners.map(p => p[1])) + 1;
    const b = Math.max(...corners.map(p => p[1])) - 1;
    const edge = cu - radius + 14;
    const q = Math.sqrt(radius * radius - (edge - cu) ** 2);
    const round = Math.max(0, Math.min(14, cv - q - t, b - cv - q));
    const path = `M ${l + round} ${t} H ${edge - round} Q ${edge} ${t} ${edge} ${t + round}
        L ${edge} ${cv - q} A ${radius} ${radius} 0 1 1 ${edge} ${cv + q}
        L ${edge} ${b - round} Q ${edge} ${b} ${edge - round} ${b}
        H ${l + round} Q ${l} ${b} ${l} ${b - round}
        V ${t + round} Q ${l} ${t} ${l + round} ${t} Z`;
    return { path, transform: `matrix(${dx} ${dy} ${-dy} ${dx} 0 0)` };
}

function install(dock) {
    if (dock.dataset.draggable) return;
    dock.dataset.draggable = 'true';
    const button = dock.querySelector('.hitty-avatar-toggle');
    const menu = dock.querySelector('.hitty-avatar-menu');
    const surface = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    surface.classList.add('hitty-avatar-surface');
    surface.setAttribute('aria-hidden', 'true');
    const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    surface.appendChild(outline);
    dock.prepend(surface);
    let gesture = null, frame = 0, current = null, target = null, blockClickUntil = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function layout() {
        dock.style.left = `${current.x}px`;
        dock.style.top = `${current.y}px`;
        dock.style.right = 'auto';
        dock.style.bottom = 'auto';
        const width = window.visualViewport?.width || innerWidth;
        const height = window.visualViewport?.height || innerHeight;
        menu.style.maxHeight = '';
        const placement = placeAvatarMenu(current.x, current.y, width, height, menu.offsetWidth, menu.offsetHeight);
        dock.dataset.placement = placement.side;
        menu.style.left = `${placement.x - current.x}px`;
        menu.style.right = 'auto';
        menu.style.top = `${placement.y - current.y}px`;
        menu.style.bottom = 'auto';
        menu.style.maxHeight = `${placement.height}px`;
        menu.style.transformOrigin = `${current.x + 38 - placement.x}px ${current.y + 38 - placement.y}px`;
        const shape = avatarSurface(placement, current.x, current.y);
        outline.setAttribute('d', shape.path);
        outline.setAttribute('transform', shape.transform);
    }
    function animate() {
        const mix = reduced.matches ? 1 : .48;
        current.x += (target.x - current.x) * mix;
        current.y += (target.y - current.y) * mix;
        const moving = Math.abs(target.x - current.x) + Math.abs(target.y - current.y) > .2;
        if (!moving) current = { ...target };
        layout();
        frame = moving ? requestAnimationFrame(animate) : 0;
    }
    function move(x, y) {
        const viewport = window.visualViewport;
        target = clampAvatar(x, y, viewport?.width || innerWidth, viewport?.height || innerHeight);
        if (!frame) frame = requestAnimationFrame(animate);
    }
    button.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.stopPropagation();
        const rect = dock.getBoundingClientRect();
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        current = { x: rect.left, y: rect.top };
        gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: { ...current }, moved: false };
        button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointermove', event => {
        if (!gesture || event.pointerId !== gesture.id) return;
        const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
        if (!gesture.moved && Math.hypot(dx, dy) < 6) return;
        gesture.moved = true;
        event.preventDefault();
        event.stopPropagation();
        dock.classList.add('is-dragging');
        move(gesture.origin.x + dx, gesture.origin.y + dy);
    });
    function release(event) {
        if (!gesture || event.pointerId !== gesture.id) return;
        event.stopPropagation();
        if (gesture.moved) blockClickUntil = performance.now() + 400;
        gesture = null;
        dock.classList.remove('is-dragging');
        if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
    }
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('click', event => {
        if (performance.now() < blockClickUntil) {
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }
        const rect = dock.getBoundingClientRect();
        current = { x: rect.left, y: rect.top };
        layout();
    }, true);
    function resize() { if (current) move(current.x, current.y); }
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    const rect = dock.getBoundingClientRect();
    current = { x: rect.left, y: rect.top };
    layout();
}

function sync() {
    if (!document.documentElement.classList.contains('hitty-mobile-app')) return;
    document.querySelectorAll('.hitty-avatar-dock').forEach(install);
}
new MutationObserver(sync).observe(document.documentElement, { childList: true, subtree: true });
sync();
