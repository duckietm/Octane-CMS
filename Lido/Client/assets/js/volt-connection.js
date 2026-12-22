import {N as Nitro} from '../nitro-renderer.edf40803.js';

const REQUEST = 7190, RESPONSE = 7191, REACTION = 7192, WIRED_EDITOR = 7193, WIRED_CLICK = 7194, WIRED_VISUAL = 7195;
let connection, revision = 0, lastRequest = -Infinity;
let requestQueue = Promise.resolve();
const pending = new Map(), reactionListeners = new Set(), editorListeners = new Set(), visualListeners = new Set();

class Request {
    constructor(id, action, key) { this.values = [id, action, String(key ?? '')]; }
    getMessageArray() { return this.values; }
    dispose() {}
}

class WiredClick {
    constructor(room,item,configure) { this.values=configure?[room,item,true]:[room,item]; }
    getMessageArray() { return this.values; }
    dispose() {}
}

class Reply {
    flush() { return true; }
    parse(reader) {
        this.id = reader.readInt();
        try { this.data = JSON.parse(reader.readString()); return true; }
        catch { return false; }
    }
}

class Reaction {
    flush() { return true; }
    parse(reader) {
        this.room = reader.readInt();
        this.unit = reader.readInt();
        this.icon = reader.readInt();
        return true;
    }
}

class EditorData {
    flush() { return true; }
    parse(reader) {
        try { this.data = JSON.parse(reader.readString()); return true; }
        catch { return false; }
    }
}

class VoltEvent {
    constructor(callback, Parser) { this.callBack = callback; this.parserClass = Parser; }
    getParser() { return this.parser; }
    dispose() {}
}
class ReplyEvent extends VoltEvent { constructor(callback) { super(callback, Reply); } }
class ReactionEvent extends VoltEvent { constructor(callback) { super(callback, Reaction); } }
class EditorEvent extends VoltEvent { constructor(callback) { super(callback, EditorData); } }
class VisualEvent extends VoltEvent { constructor(callback) { super(callback, EditorData); } }

function attach() {
    const current = Nitro.instance?.communication?.connection;
    if (!current?.isAuthenticated || current === connection) return;
    current.registerMessages({
        events: new Map([[RESPONSE, ReplyEvent], [REACTION, ReactionEvent], [WIRED_EDITOR, EditorEvent], [WIRED_VISUAL, VisualEvent]]),
        composers: new Map([[REQUEST, Request], [WIRED_CLICK,WiredClick]])
    });
    const reply = new ReplyEvent(event => {
        const {id, data} = event.getParser();
        const request = pending.get(id);
        if (!request) return;
        pending.delete(id);
        clearTimeout(request.timer);
        if (data.error) request.reject(new Error(data.error));
        else request.resolve(data);
    });
    const reaction = new ReactionEvent(event => {
        for (const listener of reactionListeners) listener(event.getParser());
    });
    const editor = new EditorEvent(event => {
        for (const listener of editorListeners) listener(event.getParser().data);
    });
    const visual = new VisualEvent(event => {
        for (const listener of visualListeners) listener(event.getParser().data);
    });
    current.registerMessages({events:new Map([[RESPONSE,reply],[REACTION,reaction],[WIRED_EDITOR,editor],[WIRED_VISUAL,visual]]),composers:new Map()});
    current.addMessageEvent(reply);
    current.addMessageEvent(reaction);
    current.addMessageEvent(editor);
    current.addMessageEvent(visual);
    connection = current;
}

export function onVoltReaction(listener) {
    reactionListeners.add(listener);
    attach();
    const timer = setInterval(attach, 750);
    window.addEventListener('pagehide', () => clearInterval(timer), {once:true});
}

export function onVoltWiredEditor(listener) {
    editorListeners.add(listener);
    attach();
}

export function onVoltWiredVisual(listener) {
    visualListeners.add(listener);
    attach();
}

export function sendWiredFurnitureClick(room,item,configure=false) {
    attach();
    if (connection?.isAuthenticated) connection.send(new WiredClick(room,item,configure));
}

export function useFurniture(engine, id, category) {
    const room = engine.activeRoomId;
    const object = engine.getRoomObject(room, id, category);
    if (category !== 10 || !/^(?:wf_|wired_)/i.test(object?.type ?? '')) {
        return engine.useRoomObject(id, category);
    }
    const use = () => {
        if (engine.activeRoomId === room && engine.getRoomObject(room, id, category) === object) {
            engine.useRoomObject(id, category);
        }
    };
    return voltRequest('wired_open', id).then(result => {
        if (!result.opened) use();
    }, use);
}

function sendRequest(action, key) {
    attach();
    if (!connection?.isAuthenticated) return Promise.reject(new Error('Conéctate a Hitty para continuar.'));
    return new Promise((resolve, reject) => {
        const id = ++revision;
        const timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error('El hotel no respondió. Inténtalo de nuevo.'));
        }, 5000);
        pending.set(id,{resolve,reject,timer});
        lastRequest = performance.now();
        connection.send(new Request(id, action, key));
    });
}

export function voltRequest(action, key) {
    const request = requestQueue.then(async () => {
        const wait = 460 - (performance.now() - lastRequest);
        if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
        return sendRequest(action, key);
    });
    requestQueue = request.catch(() => {});
    return request;
}

export function roomAvatarBounds(room, unit) {
    const engine = Nitro.instance?.roomEngine;
    if (engine?.activeRoomId !== room) return null;
    const bounds = engine.getRoomObjectBoundingRectangle(room, unit, 100, 1);
    return bounds?.height > 0 ? bounds : null;
}
