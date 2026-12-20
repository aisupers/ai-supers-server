// "cloudflare:workers" for Node: the pieces the app's worker imports (DurableObject, WorkerEntrypoint) plus the
// globals Cloudflare gives every worker that Node lacks (WebSocketPair, WebSocketRequestResponsePair, a Response
// that can carry status 101 + webSocket). oss-runtime/hooks.mjs points the import here; main.mjs imports it first.

export class DurableObject {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
}
export class WorkerEntrypoint {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
}
export class RpcTarget {}

// ---------- WebSocketPair ----------
// Two linked ends. The app keeps the "server" end (in a Durable Object); the "client" end goes back in the Response
// and main.mjs binds it to the real socket (bindSocket). Messages from the browser arrive on the server end.
const OPEN = 1, CLOSING = 2, CLOSED = 3;
export class CfWebSocket extends EventTarget {
  constructor() {
    super();
    this.readyState = OPEN; this._peer = null; this._conn = null; this._queue = []; this._att = undefined;
    this._hib = null;   // { state, onMessage, onClose } when a Durable Object took it with ctx.acceptWebSocket
  }
  accept() { this._accepted = true; }
  send(data) {
    if (this.readyState !== OPEN) throw new Error("WebSocket is not open");
    const p = this._peer;
    if (!p) return;
    if (p._conn) p._conn.send(data); else p._queue.push(data);
  }
  close(code = 1000, reason = "") {
    if (this.readyState >= CLOSING) return;
    this.readyState = CLOSING;
    const p = this._peer;
    if (p?._conn) p._conn.close(code, reason); else if (p) p._pendingClose = [code, reason];
  }
  serializeAttachment(v) { this._att = v === undefined ? undefined : structuredClone(v); }
  deserializeAttachment() { return this._att === undefined ? null : structuredClone(this._att); }
  /** main.mjs: this (client) end is now the real connection */
  bindSocket(conn) {
    this._conn = conn;
    for (const d of this._queue.splice(0)) conn.send(d);
    if (this._pendingClose) conn.close(...this._pendingClose);
  }
  /** a frame from the browser → the server end */
  _fromNetwork(data) {
    const s = this._peer;
    if (!s || s.readyState !== OPEN) return;
    if (s._hib) return s._hib.onMessage(s, data);
    s.dispatchEvent(Object.assign(new Event("message"), { data }));
  }
  _networkClosed(code, reason, wasClean) {
    this.readyState = CLOSED;
    const s = this._peer;
    if (!s || s.readyState === CLOSED) return;
    s.readyState = CLOSED;
    if (s._hib) return s._hib.onClose(s, code, reason, wasClean);
    s.dispatchEvent(Object.assign(new Event("close"), { code, reason, wasClean }));
  }
}
export class WebSocketPair {
  constructor() {
    const a = new CfWebSocket(), b = new CfWebSocket();
    a._peer = b; b._peer = a;
    this[0] = a; this[1] = b;
  }
}
export class WebSocketRequestResponsePair {
  constructor(request, response) { this.request = request; this.response = response; }
}

// ---------- Response with status 101 ----------
// Node's Response refuses 101; the app answers an upgrade with new Response(null, { status: 101, webSocket }).
// Copies made with new Response(body, oldResponse) keep it, like on Cloudflare.
const NodeResponse = globalThis.Response;
class CfResponse extends NodeResponse {
  constructor(body, init) {
    const ws = init && init.webSocket;
    if (init && init.status === 101) {
      super(null, { headers: init.headers, status: 200 });
      Object.defineProperty(this, "_s101", { value: true });
    } else super(body, init);
    Object.defineProperty(this, "_ws", { value: ws || null });
  }
  get status() { return this._s101 ? 101 : super.status; }
  get ok() { return this._s101 ? false : super.ok; }
  get webSocket() { return this._ws; }
}
// fetch() results and Response.json() are Node's own Responses: they must still pass `instanceof Response`
Object.defineProperty(CfResponse, Symbol.hasInstance, { value: (x) => Function.prototype[Symbol.hasInstance].call(NodeResponse, x) });
for (const k of ["json", "redirect", "error"]) {
  if (typeof NodeResponse[k] === "function") CfResponse[k] = (...a) => { const r = NodeResponse[k](...a); Object.setPrototypeOf(r, CfResponse.prototype); Object.defineProperty(r, "_ws", { value: null }); return r; };
}

if (!globalThis.__cfWorkersShim) {
  globalThis.__cfWorkersShim = true;
  globalThis.Response = CfResponse;
  globalThis.WebSocketPair = WebSocketPair;
  globalThis.WebSocketRequestResponsePair = WebSocketRequestResponsePair;
}
