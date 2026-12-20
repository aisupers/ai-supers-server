import { DurableObject } from "cloudflare:workers";
import { hubFrame, aiFramesFor, devFrameFor, devStaleFor, devPushFrame, type HubAttachment } from "../server/boardHub";
const TICKET_TTL_MS = 60000;
const CONN_TTL_MS = 10 * 60000;
export class BoardHubDO extends DurableObject {
    constructor(ctx: DurableObjectState, env: any) {
        super(ctx, env);
        try {
            ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
        }
        catch { }
    }
    async fetch(req: Request): Promise<Response> {
        const url = new URL(req.url);
        if (url.pathname === "/ticket" && req.method === "POST") {
            const b: any = await req.json().catch(() => ({}));
            const t = String(b.ticket || "");
            if (!/^[a-f0-9]{48}$/.test(t))
                return new Response("bad ticket", { status: 400 });
            const att: HubAttachment = { channels: b.channels === "*" ? "*" : (Array.isArray(b.channels) ? b.channels.map(String).slice(0, 500) : []), member: b.member ?? null, exp: 0 };
            if (Array.isArray(b.ais))
                att.ais = b.ais.map((x: unknown) => Math.floor(Number(x))).filter((x: number) => x > 0).slice(0, 200);
            if (Number(b.device) > 0)
                att.device = Math.floor(Number(b.device));
            await this.ctx.storage.put(`t:${t}`, { att, exp: Date.now() + TICKET_TTL_MS });
            return Response.json({ ok: true });
        }
        if (url.pathname === "/connect") {
            if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket")
                return new Response("expected websocket", { status: 426 });
            const t = String(url.searchParams.get("t") || "");
            const rec: any = /^[a-f0-9]{48}$/.test(t) ? await this.ctx.storage.get(`t:${t}`) : null;
            if (rec)
                await this.ctx.storage.delete(`t:${t}`);
            if (!rec || rec.exp < Date.now())
                return new Response("ticket expired", { status: 401 });
            const pair = new WebSocketPair();
            const [client, server] = Object.values(pair) as [
                WebSocket,
                WebSocket
            ];
            this.ctx.acceptWebSocket(server);
            server.serializeAttachment({ ...rec.att, exp: Date.now() + CONN_TTL_MS } satisfies HubAttachment);
            return new Response(null, { status: 101, webSocket: client });
        }
        if (url.pathname === "/last" && req.method === "GET") {
            return Response.json({ last: Number((await this.ctx.storage.get("last")) || 0) });
        }
        if (url.pathname === "/publish" && req.method === "POST") {
            const b: any = await req.json().catch(() => ({}));
            const rows: Array<{
                id: number;
                channel: string;
            }> = (Array.isArray(b.rows) ? b.rows : []).map((r: any) => ({ id: Number(r.id) || 0, channel: String(r.channel || "") })).filter((r: any) => r.id > 0);
            const last = Number((await this.ctx.storage.get("last")) || 0);
            const fresh = rows.filter((r) => r.id > last);
            const max = Math.max(last, Number(b.max) || 0, ...rows.map((r) => r.id));
            if (max > last)
                await this.ctx.storage.put("last", max);
            let sent = 0;
            const now = Date.now();
            for (const ws of this.ctx.getWebSockets()) {
                let att: HubAttachment | null = null;
                try {
                    att = ws.deserializeAttachment() as HubAttachment;
                }
                catch { }
                const frame = hubFrame(att, fresh, max, now);
                if (frame === "close") {
                    try {
                        ws.close(4000, "refresh");
                    }
                    catch { }
                    continue;
                }
                if (!frame)
                    continue;
                try {
                    ws.send(JSON.stringify(frame));
                    sent++;
                }
                catch { }
            }
            if (Math.random() < 0.05) {
                const old = await this.ctx.storage.list({ prefix: "t:", limit: 200 });
                const dead = [...old.entries()].filter(([, v]: any) => !v || v.exp < now).map(([k]) => k);
                if (dead.length)
                    await this.ctx.storage.delete(dead);
            }
            return Response.json({ ok: true, sent, last: max });
        }
        if (url.pathname === "/ai-push" && req.method === "POST") {
            const b: any = await req.json().catch(() => ({}));
            const frames = (Array.isArray(b.frames) ? b.frames : []).slice(0, 200).map((f: any) => ({ t: "ai" as const, ai: Math.floor(Number(f?.ai)) || 0, ch: String(f?.ch || "").slice(0, 40), id: Math.floor(Number(f?.id)) || 0, kind: String(f?.kind || "").slice(0, 8), dev: Math.floor(Number(f?.dev)) || 0, ...(Number(f?.skipped) > 0 ? { skipped: Math.min(100000, Math.floor(Number(f.skipped))) } : {}), ...(Number(f?.conv) > 0 ? { conv: Math.floor(Number(f.conv)) } : {}), ...(f?.temp === true ? { temp: true as const } : {}) })).filter((f: any) => f.ai > 0 && f.id > 0 && f.dev > 0);
            let sent = 0;
            const now = Date.now();
            for (const ws of this.ctx.getWebSockets()) {
                let att: HubAttachment | null = null;
                try {
                    att = ws.deserializeAttachment() as HubAttachment;
                }
                catch { }
                for (const f of aiFramesFor(att, frames, now)) {
                    try {
                        ws.send(JSON.stringify(f));
                        sent++;
                    }
                    catch { }
                }
            }
            return Response.json({ ok: true, sent });
        }
        if (url.pathname === "/dev-push" && req.method === "POST") {
            const b: any = await req.json().catch(() => ({}));
            const device = Math.floor(Number(b.device)) || 0, f = devPushFrame(b.frame);
            if (!(device > 0) || !f)
                return Response.json({ ok: false, sent: 0 });
            let sent = 0, renewing = 0;
            const now = Date.now();
            for (const ws of this.ctx.getWebSockets()) {
                let att: HubAttachment | null = null;
                try {
                    att = ws.deserializeAttachment() as HubAttachment;
                }
                catch { }
                if (devFrameFor(att, device, now)) {
                    try {
                        ws.send(JSON.stringify(f));
                        sent++;
                    }
                    catch { }
                }
                else if (devStaleFor(att, device, now)) {
                    try {
                        ws.close(4000, "refresh");
                        renewing++;
                    }
                    catch { }
                }
            }
            return Response.json({ ok: true, sent, renewing });
        }
        return new Response("not found", { status: 404 });
    }
    async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer): Promise<void> {
        if (msg === "ping") {
            try {
                ws.send("pong");
            }
            catch { }
        }
    }
    async webSocketClose(ws: WebSocket, code: number): Promise<void> {
        try {
            ws.close(code === 1005 ? 1000 : code, "bye");
        }
        catch { }
    }
}
