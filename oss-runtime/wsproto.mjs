// Server side of a WebSocket (RFC 6455) on a raw socket from http.Server's "upgrade" event — no extra package.
// Only what the push channel needs: text / binary frames, fragmented messages, ping / pong, close.
import { createHash } from "node:crypto";

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_MSG = 1024 * 1024;   // the app only sends tiny "something new" frames; a client sending more is cut off

/** Answers the HTTP upgrade. false = not a valid WebSocket request (the caller answers 400). */
export function acceptUpgrade(req, socket, extraHeaders = {}) {
  const key = String(req.headers["sec-websocket-key"] || "");
  if (!/^[A-Za-z0-9+/]{22}==$/.test(key) || String(req.headers["sec-websocket-version"] || "") !== "13") return false;
  const accept = createHash("sha1").update(key + GUID).digest("base64");
  const lines = ["HTTP/1.1 101 Switching Protocols", "Upgrade: websocket", "Connection: Upgrade", `Sec-WebSocket-Accept: ${accept}`];
  for (const [k, v] of Object.entries(extraHeaders)) if (v != null && !/^(upgrade|connection|sec-websocket-accept)$/i.test(k)) lines.push(`${k}: ${v}`);
  socket.write(lines.join("\r\n") + "\r\n\r\n");
  return true;
}

function frame(opcode, payload) {
  const len = payload.length;
  let head;
  if (len < 126) { head = Buffer.alloc(2); head[1] = len; }
  else if (len < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  head[0] = 0x80 | opcode;
  return Buffer.concat([head, payload]);
}

/** One open connection. onMessage(string | ArrayBuffer), onClose(code, reason, wasClean). */
export class WsConn {
  constructor(socket, head, { onMessage, onClose }) {
    this.socket = socket; this.onMessage = onMessage; this.onClose = onClose;
    this.buf = head && head.length ? Buffer.from(head) : Buffer.alloc(0);
    this.parts = []; this.partOp = 0; this.partLen = 0; this.closed = false; this.sentClose = false;
    socket.setNoDelay(true);
    socket.on("data", (d) => { this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d; this._parse(); });
    socket.on("close", () => this._end(1006, "", false));
    socket.on("error", () => this._end(1006, "", false));
    if (this.buf.length) queueMicrotask(() => this._parse());
  }
  _parse() {
    while (!this.closed && this.buf.length >= 2) {
      const b0 = this.buf[0], b1 = this.buf[1], fin = !!(b0 & 0x80), op = b0 & 0x0f, masked = !!(b1 & 0x80);
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; const big = this.buf.readBigUInt64BE(2); if (big > BigInt(MAX_MSG)) return this.close(1009, "too big"); len = Number(big); off = 10; }
      if (!masked) return this.close(1002, "client frames must be masked");
      if (len > MAX_MSG) return this.close(1009, "too big");
      if (this.buf.length < off + 4 + len) return;
      const mask = this.buf.subarray(off, off + 4);
      const data = Buffer.from(this.buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(off + 4 + len);
      if (op === 0x8) {   // close
        const code = data.length >= 2 ? data.readUInt16BE(0) : 1005, reason = data.length > 2 ? data.subarray(2).toString("utf8") : "";
        if (!this.sentClose) { this.sentClose = true; try { this.socket.write(frame(0x8, data.length >= 2 ? data.subarray(0, 2) : Buffer.alloc(0))); } catch {} }
        try { this.socket.end(); } catch {}
        return this._end(code, reason, true);
      }
      if (op === 0x9) { this._write(0xa, data); continue; }   // ping → pong
      if (op === 0xa) continue;
      if (op === 0x1 || op === 0x2) { this.parts = [data]; this.partOp = op; this.partLen = data.length; }
      else if (op === 0x0 && this.partOp) { this.parts.push(data); this.partLen += data.length; }
      else return this.close(1002, "bad frame");
      if (this.partLen > MAX_MSG) return this.close(1009, "too big");
      if (!fin) continue;
      const msg = Buffer.concat(this.parts), kind = this.partOp;
      this.parts = []; this.partOp = 0; this.partLen = 0;
      try { this.onMessage(kind === 0x1 ? msg.toString("utf8") : msg.buffer.slice(msg.byteOffset, msg.byteOffset + msg.byteLength)); } catch (e) { console.error("[ws message]", e?.message || e); }
    }
  }
  _write(op, payload) { if (this.closed || this.sentClose) return; try { this.socket.write(frame(op, payload)); } catch {} }
  send(data) {
    if (typeof data === "string") this._write(0x1, Buffer.from(data, "utf8"));
    else if (data instanceof ArrayBuffer) this._write(0x2, Buffer.from(data));
    else if (ArrayBuffer.isView(data)) this._write(0x2, Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    else this._write(0x1, Buffer.from(String(data), "utf8"));
  }
  close(code = 1000, reason = "") {
    if (this.closed) return;
    if (!this.sentClose) {
      this.sentClose = true;
      const r = Buffer.from(String(reason || "").slice(0, 120), "utf8"), p = Buffer.alloc(2 + r.length);
      p.writeUInt16BE(code >= 1000 && code < 5000 && code !== 1005 && code !== 1006 ? code : 1000, 0); r.copy(p, 2);
      try { this.socket.write(frame(0x8, p)); } catch {}
    }
    try { this.socket.end(); } catch {}
    setTimeout(() => { try { this.socket.destroy(); } catch {} }, 2000).unref();
    this._end(code, reason, true);
  }
  _end(code, reason, wasClean) {
    if (this.closed) return;
    this.closed = true;
    try { this.onClose(code, reason, wasClean); } catch (e) { console.error("[ws close]", e?.message || e); }
  }
}
