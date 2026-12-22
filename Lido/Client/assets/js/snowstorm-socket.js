// comet-hotel/Comet-src/snowstorm/nitro/src/protocol.ts
var VERSION = 1;
var HEADER = { OPEN: 7100, JOIN: 7101, MOVE: 7102, THROW: 7103, MAKE: 7104, LEAVE: 7105, REMATCH: 7106, CLOSE: 7107, STATE: 7110, ERROR: 7111 };
function isNewerRevision(next, previous) {
  const delta = next - previous >>> 0;
  return delta > 0 && delta < 2147483648;
}
var Composer = class {
  constructor(values) {
    this.values = values;
  }
  getMessageArray() {
    return this.values;
  }
  dispose() {
  }
};
var base = (requestId) => [VERSION, requestId];
function sequence(p) {
  if (!Number.isInteger(p.seq) || p.seq < 1 || p.seq > 2147483647) throw Error("Secuencia no v\xE1lida");
  return p.seq;
}
function coordinate(n) {
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n >= 128) throw Error("Destino no v\xE1lido");
  return n;
}
function position(p) {
  const valid = Number.isFinite(p.px) && Number.isFinite(p.py);
  return valid ? [true, Math.round(p.px * 1e3), Math.round(p.py * 1e3)] : [false];
}
var SnowOpenComposer = class extends Composer {
  constructor(id) {
    super(base(id));
  }
};
var SnowJoinComposer = class extends Composer {
  constructor(id, practice, arena = "havana1") {
    if (!/^havana[1-7]$/.test(arena)) throw Error("Mapa no v\xE1lido");
    super([...base(id), practice, arena]);
  }
};
var SnowMoveComposer = class extends Composer {
  constructor(id, p) {
    super([...base(id), sequence(p), coordinate(p.x), coordinate(p.y)]);
  }
};
var SnowThrowComposer = class extends Composer {
  constructor(id, p) {
    const lob = p.lob ?? 0;
    if (!Number.isInteger(lob) || lob < 0 || lob > 2) throw Error("Lanzamiento no v\xE1lido");
    super([...base(id), sequence(p), coordinate(p.x), coordinate(p.y), lob, ...position(p)]);
  }
};
var SnowMakeComposer = class extends Composer {
  constructor(id, p) {
    super([...base(id), sequence(p), ...position(p)]);
  }
};
var SnowLeaveComposer = class extends Composer {
  constructor(id) {
    super(base(id));
  }
};
var SnowRematchComposer = class extends Composer {
  constructor(id) {
    super(base(id));
  }
};
var SnowCloseComposer = class extends Composer {
  constructor(id) {
    super(base(id));
  }
};
var SnowStateParser = class {
  requestId = "";
  revision = 0;
  state = null;
  flush() {
    this.requestId = "";
    this.revision = 0;
    this.state = null;
    return true;
  }
  parse(wrapper) {
    if (wrapper.readInt() !== VERSION) return false;
    this.revision = wrapper.readInt() >>> 0;
    this.requestId = wrapper.readString();
    const count = wrapper.readInt();
    if (count < 1 || count > 64) return false;
    let payload = "";
    for (let n = 0; n < count; n++) {
      const chunk = wrapper.readString();
      if (chunk.length > 8e3) return false;
      payload += chunk;
    }
    try {
      const state = JSON.parse(payload);
      if (!Number.isFinite(state.now) || !Number.isInteger(state.me) || !Array.isArray(state.leaders) || state.room !== null && (!state.room || !Array.isArray(state.room.players))) return false;
      this.state = { ...state, revision: this.revision };
      return true;
    } catch {
      return false;
    }
  }
};
var SnowErrorParser = class {
  requestId = "";
  code = "";
  message = "";
  flush() {
    this.requestId = "";
    this.code = "";
    this.message = "";
    return true;
  }
  parse(wrapper) {
    if (wrapper.readInt() !== VERSION) return false;
    this.requestId = wrapper.readString();
    this.code = wrapper.readString();
    this.message = wrapper.readString();
    return true;
  }
};
var SnowEvent = class {
  constructor(callBack, parserClass) {
    this.callBack = callBack;
    this.parserClass = parserClass;
  }
  parser;
  connection;
  dispose() {
  }
};
var SnowStateEvent = class extends SnowEvent {
  constructor(callback) {
    super(callback, SnowStateParser);
  }
  getParser() {
    return this.parser;
  }
};
var SnowErrorEvent = class extends SnowEvent {
  constructor(callback) {
    super(callback, SnowErrorParser);
  }
  getParser() {
    return this.parser;
  }
};
var SnowMessageConfiguration = class {
  events = /* @__PURE__ */ new Map([[HEADER.STATE, SnowStateEvent], [HEADER.ERROR, SnowErrorEvent]]);
  composers = /* @__PURE__ */ new Map([[HEADER.OPEN, SnowOpenComposer], [HEADER.JOIN, SnowJoinComposer], [HEADER.MOVE, SnowMoveComposer], [HEADER.THROW, SnowThrowComposer], [HEADER.MAKE, SnowMakeComposer], [HEADER.LEAVE, SnowLeaveComposer], [HEADER.REMATCH, SnowRematchComposer], [HEADER.CLOSE, SnowCloseComposer]]);
};

// comet-hotel/Comet-src/snowstorm/nitro/src/SnowStormClient.ts
var SnowStormClient = class {
  constructor(connection) {
    this.connection = connection;
    connection.registerMessages(new SnowMessageConfiguration());
    this.stateEvent = new SnowStateEvent((event) => {
      const parser = event.getParser();
      if (!parser.state) return;
      const state = parser.state;
      if (state.room && !state.room.map && this.latest?.room?.arena === state.room.arena) state.room.map = this.latest.room.map;
      const fresh = !this.latest || isNewerRevision(parser.revision, this.latest.revision);
      if (fresh) this.latest = state;
      const pending = this.pending.get(parser.requestId);
      if (pending) {
        clearTimeout(pending.timer);
        this.pending.delete(parser.requestId);
        pending.resolve(this.latest);
      }
      if (!pending && fresh) for (const listener of this.listeners) listener(state);
    });
    this.errorEvent = new SnowErrorEvent((event) => {
      const parser = event.getParser(), pending = this.pending.get(parser.requestId);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(parser.requestId);
      pending.reject(Object.assign(Error(parser.message), { code: parser.code }));
    });
    connection.registerMessages({ events: /* @__PURE__ */ new Map([
      [HEADER.STATE, this.stateEvent],
      [HEADER.ERROR, this.errorEvent]
    ]), composers: /* @__PURE__ */ new Map() });
    connection.addMessageEvent(this.stateEvent);
    connection.addMessageEvent(this.errorEvent);
  }
  pending = /* @__PURE__ */ new Map();
  listeners = /* @__PURE__ */ new Set();
  stateEvent;
  errorEvent;
  latest = null;
  disposed = false;
  serial = 0;
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  request(action, params = {}) {
    if (this.disposed) return Promise.reject(Error("SnowStorm est\xE1 cerrado."));
    if (action === "state") this.latest = null;
    const id = `snow-${++this.serial}-${Date.now().toString(36)}`;
    let composer;
    try {
      switch (action) {
        case "state":
          composer = new SnowOpenComposer(id);
          break;
        case "join":
        case "practice":
          composer = new SnowJoinComposer(id, action === "practice", params.arena);
          break;
        case "move":
          composer = new SnowMoveComposer(id, params);
          break;
        case "throw":
          composer = new SnowThrowComposer(id, params);
          break;
        case "make":
          composer = new SnowMakeComposer(id, params);
          break;
        case "leave":
          composer = new SnowLeaveComposer(id);
          break;
        case "close":
          composer = new SnowCloseComposer(id);
          break;
        case "rematch":
          composer = new SnowRematchComposer(id);
          break;
        default:
          return Promise.reject(Error("Acci\xF3n no v\xE1lida."));
      }
    } catch (error) {
      return Promise.reject(error);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(Error("SnowStorm no respondi\xF3. Comprueba la conexi\xF3n."));
      }, 9e3);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.connection.send(composer);
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(error);
      }
    });
  }
  dispose() {
    if (this.disposed) return;
    try {
      this.connection.send(new SnowCloseComposer(`dispose-${Date.now().toString(36)}`));
    } catch {
    }
    this.disposed = true;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(Error("SnowStorm est\xE1 cerrado."));
    }
    this.pending.clear();
    this.listeners.clear();
    this.connection.removeMessageEvent(this.stateEvent);
    this.connection.removeMessageEvent(this.errorEvent);
  }
};
export {
  SnowStormClient
};
