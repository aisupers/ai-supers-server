// "cloudflare:sockets" for Node: connect() → { readable, writable, opened, closed, close(), startTls() } over node:net / node:tls.
// The app uses it for mail (IMAP / SMTP over TLS).
import net from "node:net";
import tls from "node:tls";
import { Duplex } from "node:stream";

export function connect(address, options = {}) {
  const host = typeof address === "string" ? address.split(":")[0] : address.hostname;
  const port = typeof address === "string" ? Number(address.split(":")[1]) : Number(address.port);
  const secure = options.secureTransport === "on";
  let sock = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
  const wrap = (s) => {
    const { readable, writable } = Duplex.toWeb(s);
    const opened = new Promise((res, rej) => { s.once(secure ? "secureConnect" : "connect", () => res({ remoteAddress: s.remoteAddress, localAddress: s.localAddress })); s.once("error", rej); });
    const closed = new Promise((res, rej) => { s.once("close", () => res()); s.once("error", rej); });
    opened.catch(() => {}); closed.catch(() => {});
    return {
      readable, writable, opened, closed,
      close() { s.destroy(); return closed.catch(() => {}); },
      startTls() { const t = tls.connect({ socket: s, servername: host }); return wrap(t); },
    };
  };
  return wrap(sock);
}
