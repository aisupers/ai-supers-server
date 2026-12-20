import { EventEmitter } from "node:events";
export const HEARTBEAT_MS = 25000;
export const DEAD_MS = 60000;
export const STABLE_MS = 30000;
export const RENEW_CODE = 4000;
export const OPEN_MS = 20000;
export const RENEW_MS = 9 * 60000;
export function backoffDelay(attempt, { base = 1000, max = 60000, jitter = 0.2, rand = Math.random } = {}) {
    const d = Math.min(max, base * 2 ** Math.max(0, attempt));
    return Math.min(max, Math.round(d * (1 - jitter + 2 * jitter * rand())));
}
export class SeenIds {
    constructor(max = 500) { this.max = max; this.set = new Set(); }
    add(key) {
        if (this.set.has(key))
            return false;
        this.set.add(key);
        if (this.set.size > this.max)
            this.set.delete(this.set.values().next().value);
        return true;
    }
}
export class Link extends EventEmitter {
    constructor({ getUrl, WebSocketImpl = globalThis.WebSocket, clock = globalThis, now = Date.now, rand = Math.random, heartbeatMs = HEARTBEAT_MS, deadMs = DEAD_MS, openMs = OPEN_MS, renewMs = RENEW_MS }) {
        super();
        Object.assign(this, { getUrl, WebSocketImpl, clock, now, rand, heartbeatMs, deadMs, openMs, renewMs });
        this.ws = null;
        this.attempt = 0;
        this.stopped = true;
        this.connecting = false;
        this.lastRx = 0;
        this.openedAt = 0;
        this.timers = { retry: null, beat: null, open: null };
    }
    get online() { return !!this.ws && this.ws.readyState === 1; }
    start() {
        this.stopped = false;
        this.connect();
        return this;
    }
    stop() {
        this.stopped = true;
        this.clearTimers();
        const ws = this.ws;
        this.ws = null;
        try {
            ws?.close(1000, "stopped");
        }
        catch { }
    }
    wake(reason = "wake") {
        if (this.stopped)
            return;
        if (this.online && this.now() - this.lastRx < this.heartbeatMs)
            return;
        this.attempt = 0;
        this.drop(`wake: ${reason}`);
        this.connect();
    }
    reconnect(reason = "reconnect") {
        if (this.stopped)
            return;
        this.attempt = 0;
        this.drop(reason);
        this.connect();
    }
    async connect() {
        if (this.stopped || this.connecting)
            return;
        this.clearTimer("retry");
        this.connecting = true;
        let url;
        try {
            url = await this.getUrl();
        }
        catch (e) {
            this.connecting = false;
            if (e?.revoked)
                return this.revoke(401, "device_revoked");
            return this.scheduleRetry(e?.status || 0, String(e?.message || e).slice(0, 200), e?.retryAfterMs);
        }
        this.connecting = false;
        if (this.stopped)
            return;
        let ws;
        try {
            ws = new this.WebSocketImpl(url);
        }
        catch (e) {
            return this.scheduleRetry(0, String(e?.message || e).slice(0, 200));
        }
        this.ws = ws;
        this.clearTimer("open");
        this.timers.open = this.clock.setTimeout(() => {
            if (this.ws !== ws || ws.readyState === 1)
                return;
            this.drop("handshake took over 20 s");
            this.scheduleRetry(1006, "open timeout");
        }, this.openMs);
        ws.onopen = () => {
            if (this.ws !== ws)
                return;
            this.clearTimer("open");
            this.openedAt = this.lastRx = this.now();
            this.startBeat();
            this.emit("online");
        };
        ws.onmessage = (ev) => {
            if (this.ws !== ws)
                return;
            this.lastRx = this.now();
            const data = typeof ev.data === "string" ? ev.data : String(ev.data);
            if (data === "pong" || data === "ping")
                return;
            let m;
            try {
                m = JSON.parse(data);
            }
            catch {
                return;
            }
            if (m && typeof m === "object" && typeof m.t === "string")
                this.emit("frame", m);
        };
        ws.onclose = (ev) => {
            if (this.ws !== ws)
                return;
            this.ws = null;
            this.clearTimer("beat");
            this.clearTimer("open");
            const code = ev?.code ?? 1006;
            if (code === RENEW_CODE) {
                this.attempt = 0;
                return this.connect();
            }
            if (code === 4401)
                return this.revoke(code, ev?.reason || "device_revoked");
            if (this.openedAt && this.now() - this.openedAt >= STABLE_MS)
                this.attempt = 0;
            this.scheduleRetry(code, ev?.reason || "");
        };
        ws.onerror = () => { };
    }
    revoke(code, reason) {
        this.stopped = true;
        this.clearTimers();
        this.emit("revoked", { code, reason });
    }
    scheduleRetry(code, reason, minMs = 0) {
        if (this.stopped)
            return;
        const retryInMs = Math.max(minMs || 0, backoffDelay(this.attempt++, { rand: this.rand }));
        this.emit("offline", { code, reason, retryInMs });
        this.clearTimer("retry");
        this.timers.retry = this.clock.setTimeout(() => this.connect(), retryInMs);
    }
    startBeat() {
        this.clearTimer("beat");
        this.timers.beat = this.clock.setInterval(() => {
            if (this.now() - this.lastRx >= this.deadMs) {
                this.drop("no pong in 60 s");
                return this.scheduleRetry(1006, "dead");
            }
            if (this.openedAt && this.now() - this.openedAt >= this.renewMs) {
                this.attempt = 0;
                this.drop("renew");
                return this.connect();
            }
            try {
                this.ws?.send("ping");
            }
            catch { }
        }, this.heartbeatMs);
    }
    drop(reason) {
        const ws = this.ws;
        this.ws = null;
        this.clearTimer("beat");
        this.clearTimer("open");
        try {
            ws?.close(4001, reason.slice(0, 100));
        }
        catch { }
    }
    clearTimer(k) {
        if (this.timers[k]) {
            this.clock.clearTimeout(this.timers[k]);
            this.clock.clearInterval(this.timers[k]);
            this.timers[k] = null;
        }
    }
    clearTimers() { this.clearTimer("retry"); this.clearTimer("beat"); this.clearTimer("open"); }
}
