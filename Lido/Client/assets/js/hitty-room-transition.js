import {waitingNearPlayer} from './world-entry-readiness.js?v=3';

export function watchRoomTransitions(client) {
    const overlay = document.createElement('section');
    overlay.className = 'hitty-room-transition';
    overlay.hidden = true;
    overlay.setAttribute('aria-label', 'Cargando sala');
    overlay.innerHTML = '<div class="hitty-transition-panel"><strong>Hitty</strong><progress max="100" value="0" aria-label="Carga de la sala"></progress><p role="status"></p><button type="button" hidden>Volver a conectar</button></div>';
    document.body.append(overlay);
    const progress = overlay.querySelector('progress');
    const status = overlay.querySelector('p');
    const reconnect = overlay.querySelector('button');
    reconnect.addEventListener('click', () => location.reload());

    let previous = null;
    let events;
    let pending = null;
    let revealTimer;
    const setProgress = (value, label) => {
        if (progress.value !== value) progress.value = value;
        if (status.textContent !== label) status.textContent = label;
    };

    function begin(id) {
        if (!id || id === pending?.id) return;
        clearTimeout(revealTimer);
        pending = {id, started: performance.now(), painted: null, stable: 0, checksum: ''};
        reconnect.hidden = true;
        overlay.hidden = false;
        document.documentElement.classList.add('hitty-room-loading');
        setProgress(15, 'Abriendo la sala…');
    }

    function created(event) {
        if (previous) begin(event.session?.roomId);
    }
    function showScene() {
        overlay.hidden = true;
        document.documentElement.classList.remove('hitty-room-loading');
    }
    function finish(id) {
        previous = id;
        pending = null;
        setProgress(100, 'Sala lista');
        revealTimer = setTimeout(showScene, 125);
    }
    function ended(event) {
        if (!pending || event.session?.roomId !== pending.id) return;
        pending = null;
        showScene();
    }

    const timer = setInterval(() => {
        const nitro = client();
        const engine = nitro?.roomEngine;
        const nextEvents = nitro?.roomSessionManager?.events;
        if (nextEvents !== events) {
            events?.removeEventListener('RSE_CREATED', created);
            events?.removeEventListener('RSE_ENDED', ended);
            events = nextEvents;
            events?.addEventListener('RSE_CREATED', created);
            events?.addEventListener('RSE_ENDED', ended);
        }
        if (document.hidden) return;
        const id = engine?.activeRoomId;
        const model = id && engine.getRoomInstanceModelName(id);
        const session = id && nitro.roomSessionManager?.getSession(id);
        const player = session && engine.getRoomObject(id, session.ownRoomIndex, 100);
        if (!pending) {
            if (previous && id > 0 && id !== previous) begin(id);
            else if (id && model && player) previous = id;
            return;
        }
        const time = performance.now();
        if (time - pending.started > 45000) {
            status.textContent = 'La sala está tardando en cargar.';
            reconnect.hidden = false;
        }
        if (id !== pending.id || !model || !player) return;
        const canvas = engine.getRoomInstanceRenderingCanvas(id, 1);
        const display = canvas?.display;
        const canRender = display?.children?.length && engine.getRoomOwnObject(id)?.model?.getValue('room_map_data');
        if (canRender) pending.painted ??= time;
        else pending.painted = null;
        const data = engine.getRoomInstanceData(id);
        const floor = engine.getRoomObjects(id, 10) || [];
        if (canRender && model.startsWith('hitty_stream_') && time - pending.painted >= 1800 &&
            !waitingNearPlayer(data, floor, player, canvas)) {
            finish(id);
            return;
        }
        const furniture = [...floor, ...(engine.getRoomObjects(id, 20) || [])];
        const waiting = Boolean(data?._floorStack?.size || data?._wallStack?.size || furniture.some(item => !item.isReady));
        if (!canRender || waiting) {
            pending.stable = 0;
            if (reconnect.hidden) setProgress(65, 'Cargando la sala y sus muebles…');
            return;
        }
        const checksum = `${display.children.length}:${furniture.length}`;
        if (!pending.stable || pending.checksum !== checksum) {
            pending.stable = time;
            pending.checksum = checksum;
            setProgress(90, 'Terminando de preparar la sala…');
            return;
        }
        if (time - pending.stable < 350) return;
        finish(id);
    }, 80);
    addEventListener('pagehide', () => {
        clearInterval(timer);
        clearTimeout(revealTimer);
        events?.removeEventListener('RSE_CREATED', created);
        events?.removeEventListener('RSE_ENDED', ended);
    }, {once: true});
}
