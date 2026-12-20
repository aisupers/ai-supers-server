const PLG_OF: Record<string, {
    plugin: string;
    coll: string;
}> = { map: { plugin: "official-mindmap", coll: "maps" }, doc: { plugin: "official-doc", coll: "docs" } };
const PLG_REF_RE = /^(\d{1,9}):([A-Za-z0-9_-]{1,64})$/;
import { canSee, canPost, type BoardWho } from "./board";
export const PIN_MAX = 20;
const ATT_KEY_RE = /^board\/\d{4}-\d{2}\/[0-9a-f-]{36}(\.[a-z0-9]{1,8})?$/;
const GF_ID_RE = /^[^/\\\u0000-\u001f]{1,200}$/;
export type PinRow = {
    id: number;
    channel: string;
    kind: "att" | "gf" | "map" | "doc";
    ref: string;
    name: string;
    size: number;
    by_member: number;
    created_at: number;
};
export type PinChecks = {
    gf: (ch: string, id: string) => Promise<{
        name: string;
        size: number;
    } | null>;
};
const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u001f<>"'`]/g, "").trim().slice(0, n);
export async function listPins(db: D1Database, who: BoardWho, ch: string): Promise<{
    status: number;
    body: any;
}> {
    if (!canSee(who, ch))
        return { status: 403, body: { error: "这个窗口你看不到" } };
    const rs = ((await db.prepare("SELECT id, channel, kind, ref, name, size, by_member, created_at FROM board_chat_pins WHERE channel = ? AND removed_at IS NULL ORDER BY id DESC LIMIT ?").bind(ch, PIN_MAX).all()).results || []) as any[];
    return { status: 200, body: { pins: rs.map((r) => ({ id: Number(r.id), kind: r.kind, ref: String(r.ref), name: String(r.name), size: Number(r.size) || 0, by: Number(r.by_member), at: Number(r.created_at) })) } };
}
export async function addPin(db: D1Database, who: BoardWho, b: any, chk: PinChecks, now = Date.now()): Promise<{
    status: number;
    body: any;
}> {
    const ch = String(b?.channel || ""), kind = String(b?.kind || ""), ref = String(b?.ref || "");
    if (who.memberId == null)
        return { status: 401, body: { error: "钥匙不对" } };
    if (!canPost(who, ch))
        return { status: 403, body: { error: "你不能在这个窗口挂文件" } };
    let name = "", size = 0;
    if (kind === "att") {
        if (!ATT_KEY_RE.test(ref))
            return { status: 400, body: { error: "文件不对" } };
        const m: any = await db.prepare("SELECT m.id FROM board_message_files f JOIN board_messages m ON m.id = f.message_id WHERE f.key = ? AND m.channel = ? AND COALESCE(m.status, '') NOT IN ('recalled', 'deleted') ORDER BY m.id DESC LIMIT 1").bind(ref, ch).first();
        if (!m)
            return { status: 404, body: { error: "这个文件不在这个聊天里" } };
        const att: any = await db.prepare("SELECT attachments FROM board_messages WHERE id = ?").bind(Number(m.id)).first();
        let list: any[] = [];
        try {
            list = JSON.parse(String(att?.attachments || "[]"));
        }
        catch {
            list = [];
        }
        const a = list.find((x) => x && x.key === ref) || {};
        name = clean(b?.name || a.name || "文件", 120) || "文件";
        size = Math.max(0, Number(a.size) || 0);
    }
    else if (kind === "gf") {
        if (!GF_ID_RE.test(ref) || ref.includes(".."))
            return { status: 400, body: { error: "文件不对" } };
        const f = await chk.gf(ch, ref);
        if (!f)
            return { status: 404, body: { error: "这个群文件不在这个聊天里" } };
        name = clean(f.name, 120) || "文件";
        size = Math.max(0, Number(f.size) || 0);
    }
    else if (PLG_OF[kind]) {
        const m = PLG_REF_RE.exec(ref);
        if (!m)
            return { status: 400, body: { error: "要写「主人号:图号」" } };
        const owner = Number(m[1]), id = m[2], P = await import("./boardPlugins");
        const inst: any = await db.prepare("SELECT id FROM ws_plugin_installs WHERE plugin_id = ? AND uninstalled_at IS NULL ORDER BY id LIMIT 1").bind(PLG_OF[kind].plugin).first();
        if (!inst)
            return { status: 404, body: { error: "插件没装" } };
        const row: any = await db.prepare("SELECT doc FROM ws_plugin_data WHERE install_id = ? AND owner_member = ? AND coll = ? AND id = ? AND frozen_at IS NULL").bind(Number(inst.id), owner, PLG_OF[kind].coll, id).first();
        if (!row)
            return { status: 404, body: { error: kind === "map" ? "找不到这张脑图" : "找不到这篇文档" } };
        let d: any = {};
        try {
            d = JSON.parse(String(row.doc || "{}"));
        }
        catch {
            d = {};
        }
        if (Number(d.deleted_at || 0) > 0)
            return { status: 404, body: { error: "在回收站里" } };
        let ok = owner === who.memberId || !!(await P.docAccess(db as any, 0, Number(inst.id), owner, PLG_OF[kind].coll, id, Number(who.memberId)));
        if (!ok) {
            try {
                ok = (await P.actingSpace(db as any, who)).owner === owner;
            }
            catch {
                ok = false;
            }
        }
        if (!ok)
            return { status: 403, body: { error: "你看不到这张，不能挂" } };
        name = clean(d.title, 120) || (kind === "map" ? "脑图" : "文档");
    }
    else
        return { status: 400, body: { error: "只能挂聊天附件（att）、群文件（gf）、脑图（map）、文档（doc）" } };
    const dup: any = await db.prepare("SELECT id FROM board_chat_pins WHERE channel = ? AND kind = ? AND ref = ? AND removed_at IS NULL").bind(ch, kind, ref).first();
    if (dup)
        return { status: 200, body: { ok: true, id: Number(dup.id), dup: true } };
    const n: any = await db.prepare("SELECT COUNT(*) n FROM board_chat_pins WHERE channel = ? AND removed_at IS NULL").bind(ch).first();
    if (Number(n?.n || 0) >= PIN_MAX)
        return { status: 409, body: { error: `一个聊天最多挂 ${PIN_MAX} 个文件，先摘下一个` } };
    const r: any = await db.prepare("INSERT INTO board_chat_pins (channel, kind, ref, name, size, by_member, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id").bind(ch, kind, ref, name, size, who.memberId, now).first();
    return { status: 200, body: { ok: true, id: Number(r?.id || 0) } };
}
export async function removePin(db: D1Database, who: BoardWho, ch: string, id: number, now = Date.now()): Promise<{
    status: number;
    body: any;
}> {
    if (who.memberId == null)
        return { status: 401, body: { error: "钥匙不对" } };
    if (!canPost(who, ch))
        return { status: 403, body: { error: "你不能在这个窗口摘文件" } };
    if (!Number.isInteger(id) || id <= 0)
        return { status: 400, body: { error: "要说摘哪一个" } };
    const r = await db.prepare("UPDATE board_chat_pins SET removed_at = ?, removed_by = ? WHERE id = ? AND channel = ? AND removed_at IS NULL").bind(now, who.memberId, id, ch).run();
    return Number((r as any)?.meta?.changes || 0) ? { status: 200, body: { ok: true } } : { status: 404, body: { error: "没挂着这个" } };
}
