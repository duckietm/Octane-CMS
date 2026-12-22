const iconPath = '/assets/images/hitty-godot/icons/';
const icons = new Map([
    ['hola', ['party', 'Saludar']], ['corazon', ['heart', 'Corazón']],
    ['casa', ['home', 'Casa']], ['trofeo', ['trophy', 'Trofeo']],
    ['caballo', ['horse', 'Caballo']], ['fuego', ['fire', 'Fuego']],
    ['nieve', ['frost', 'Nieve']], ['naturaleza', ['nature', 'Naturaleza']]
]);
const marker = /:(?:hitty-([a-z]+)|hab-(\d{1,3})):/g;
const habbicons = new Map();
const sprite = new Image();
sprite.src = '/assets/images/volt-ui/habbicons-ducks.png';
const loadHabbicons = fetch('/assets/images/volt-ui/habbicons-ducks.json')
    .then(response => {
        if (!response.ok) throw Error('Habbicons unavailable');
        return response.json();
    })
    .then(items => {
        for (const item of items) habbicons.set(String(item.id), item);
    })
    .catch(() => {});

function createHabbicon(item, animate = false) {
    const glyph = document.createElement('span');
    glyph.className = 'hitty-habbicon';
    glyph.setAttribute('role', 'img');
    glyph.setAttribute('aria-label', item.name.replaceAll('_', ' '));
    glyph.style.setProperty('--hab-x', String(item.x / 42));
    glyph.style.setProperty('--hab-y', String(item.y / 42));
    if (animate && item.animated) glyph.dataset.reaction = item.id;
    return glyph;
}

function createIcon(key) {
    const item = icons.get(key);
    const image = document.createElement('img');
    image.className = 'hitty-chat-glyph';
    image.src = iconPath + 'icon-' + item[0] + '.png';
    image.alt = item[1];
    return image;
}

export function chatIcons(html) {
    if (!html.includes(':hitty-') && !html.includes(':hab-')) return html;
    // Expand only text in the already formatted message. A token in an href or
    // another attribute is not an icon and remains untouched.
    const content = document.createElement('template');
    content.innerHTML = html;
    const nodes = document.createTreeWalker(content.content, NodeFilter.SHOW_TEXT);
    const matches = [];
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
        if (/:(hitty|hab)-/.test(node.data) && !node.parentElement?.closest('a,script,style,textarea')) matches.push(node);
    }
    for (const node of matches) {
        const fragment = document.createDocumentFragment();
        let offset = 0;
        for (const match of node.data.matchAll(marker)) {
            const item = habbicons.get(match[2]);
            const glyph = item ? createHabbicon(item, true) : icons.has(match[1]) ? createIcon(match[1]) : null;
            if (!glyph) continue;
            fragment.append(node.data.slice(offset, match.index), glyph);
            offset = match.index + match[0].length;
        }
        if (offset) { fragment.append(node.data.slice(offset)); node.replaceWith(fragment); }
    }
    return content.innerHTML;
}

export function mountChatIconPicker() {
    const panel = document.createElement('section');
    panel.className = 'hitty-chat-icons hitty-window-frame';
    panel.id = 'hitty-chat-icons';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Emoticonos');
    const label = document.createElement('strong');
    label.textContent = 'Emoticonos';
    const toolbar = document.createElement('nav');
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Buscar';
    search.setAttribute('aria-label', 'Buscar emoticonos');
    const collection = document.createElement('button');
    collection.type = 'button';
    collection.textContent = 'Colección';
    collection.setAttribute('aria-pressed', 'false');
    toolbar.append(search, collection);
    const grid = document.createElement('div');
    grid.className = 'hitty-emoticon-sections';
    panel.append(label, toolbar, grid);
    const gallery = document.createElement('section');
    gallery.className = 'hitty-emoticon-gallery hitty-window-frame';
    gallery.hidden = true;
    gallery.setAttribute('aria-label', 'Colección de emoticonos');
    const galleryTitle = document.createElement('header');
    galleryTitle.textContent = 'Colección de emoticonos';
    const galleryClose = document.createElement('button');
    galleryClose.type = 'button';
    galleryClose.setAttribute('aria-label', 'Cerrar colección');
    galleryClose.textContent = '×';
    galleryTitle.append(galleryClose);
    gallery.append(galleryTitle);
    document.body.append(gallery);
    function readList(key) {
        try { const list = JSON.parse(localStorage.getItem(key)); return Array.isArray(list) ? list : []; }
        catch { return []; }
    }
    let favorites = readList('hitty-emoticon-favorites');
    let recent = readList('hitty-emoticon-recent');
    const persist = (key, list) => { try { localStorage.setItem(key, JSON.stringify(list)); } catch {} };
    let showingCollection = false;
    let opener = null;
    function close(restoreFocus = false) {
        panel.hidden = true;
        opener?.setAttribute('aria-expanded', 'false');
        if (restoreFocus) opener?.focus();
    }
    function addTile(token, name, icon, host, id = null) {
        const button = document.createElement('button');
        button.type = 'button';
        button.title = name;
        button.setAttribute('aria-label', name);
        button.append(icon);
        button.onclick = () => {
            if (id && showingCollection) {
                favorites = favorites.includes(id) ? favorites.filter(key => key !== id) : [...favorites, id];
                persist('hitty-emoticon-favorites', favorites);
                drawGallery();
                return;
            }
            const input = document.querySelector('.nitro-chat-input-container input.chat-input');
            if (!input) return;
            if (id) {
                recent = [id, ...recent.filter(key => key !== id)].slice(0, 10);
                persist('hitty-emoticon-recent', recent);
            }
            input.dispatchEvent(new CustomEvent('hitty:send-emoticon', {bubbles: true, detail: token}));
            close();
            input.focus({preventScroll: true});
        };
        host.append(button);
    }
    function draw() {
        grid.replaceChildren();
        const query = search.value.trim().toLowerCase();
        const entries = [...habbicons].filter(([, item]) => item.name.replaceAll('_', ' ').toLowerCase().includes(query));
        function section(title, items) {
            if (!items.length) return;
            const heading = document.createElement('h3');
            heading.textContent = title;
            const tiles = document.createElement('div');
            tiles.className = 'hitty-emoticon-tiles';
            for (const [id, item] of items) {
                addTile(`:hab-${id}:`, item.name.replaceAll('_', ' '), createHabbicon(item), tiles, id);
                if (showingCollection) tiles.lastElementChild.setAttribute('aria-pressed', String(favorites.includes(id)));
            }
            grid.append(heading, tiles);
        }
        if (!showingCollection && !query) {
            section('Favoritos', favorites.map(id => [id, habbicons.get(id)]).filter(([, item]) => item));
            section('Usados recientemente', recent.map(id => [id, habbicons.get(id)]).filter(([, item]) => item));
        }
        section(showingCollection ? 'Toca para marcar como favorito' : 'Patos', entries.filter(([, item]) => item.name.startsWith('duck_')));
        section('Otros emoticonos', entries.filter(([, item]) => !item.name.startsWith('duck_')));
    }
    function drawGallery() {
        gallery.replaceChildren(galleryTitle);
        const tabs = document.createElement('nav');
        const body = document.createElement('div');
        gallery.append(tabs, body);
        const groups = [
            ['Patos', item => item.name.startsWith('duck_')],
            ['Personajes', item => !item.name.startsWith('duck_')],
            ['Favoritos', (_, id) => favorites.includes(id)]
        ];
        groups.forEach(([name, filter], index) => {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.textContent = name;
            tabs.append(tab);
            tab.onclick = () => {
                gallery.dataset.group = index;
                for (const button of tabs.children) button.setAttribute('aria-pressed', String(button === tab));
                body.replaceChildren();
                const heading = document.createElement('p');
                heading.textContent = 'Toca un emoticono para añadirlo o quitarlo de favoritos.';
                const tiles = document.createElement('div');
                tiles.className = 'hitty-emoticon-tiles';
                body.append(heading, tiles);
                for (const [id, item] of habbicons) {
                    if (!filter(item, id)) continue;
                    addTile(`:hab-${id}:`, item.name.replaceAll('_', ' '), createHabbicon(item), tiles, id);
                    tiles.lastElementChild.setAttribute('aria-pressed', String(favorites.includes(id)));
                }
            };
        });
        tabs.children[Number(gallery.dataset.group || 0)].click();
    }
    galleryClose.onclick = () => {
        gallery.hidden = true;
        showingCollection = false;
        draw();
        opener?.focus();
    };
    collection.onclick = () => {
        close();
        showingCollection = true;
        gallery.hidden = false;
        drawGallery();
        galleryClose.focus();
    };
    search.addEventListener('input', draw);
    loadHabbicons.then(draw);
    document.body.append(panel);
    const events = new AbortController();
    const place = () => {
        if (panel.hidden) return;
        const rect = document.querySelector('#toolbar-chat-input-container')?.getBoundingClientRect();
        if (!rect?.height || !opener?.isConnected) return close();
        panel.style.left = Math.max(5, Math.min(rect.right - panel.offsetWidth, innerWidth - panel.offsetWidth - 5)) + 'px';
        panel.style.bottom = Math.max(5, innerHeight - rect.top + 4) + 'px';
        panel.style.maxHeight = Math.max(74, Math.min(305, rect.top - (visualViewport?.offsetTop || 0) - 8)) + 'px';
    };
    document.addEventListener('click', event => {
        const trigger = event.target.closest?.('.nitro-chat-input-container .icon-emoji');
        if (trigger) {
            event.preventDefault(); event.stopImmediatePropagation();
            if (!panel.hidden) return close();
            opener = trigger;
            opener.setAttribute('aria-expanded', 'true');
            panel.hidden = false;
            draw();
            place();
            if (!matchMedia('(pointer: coarse)').matches) search.focus({preventScroll: true});
        } else if (!panel.hidden && !panel.contains(event.target)) close();
    }, {capture: true, signal: events.signal});
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        if (!gallery.hidden) { event.stopPropagation(); galleryClose.click(); }
        else if (!panel.hidden) { event.stopPropagation(); close(true); }
    }, {capture: true, signal: events.signal});
    addEventListener('resize', place, {signal: events.signal});
    window.visualViewport?.addEventListener('resize', place, {signal: events.signal});
    document.addEventListener('hitty:chat-closed', () => close(), {signal: events.signal});
    addEventListener('pagehide', () => events.abort(), {once: true});
}
