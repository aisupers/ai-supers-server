import { accountDisplayName } from "./wsEmailInvite";
import { isHumanKind } from "./boardPlugins";
type Row = {
    author?: unknown;
    member_id?: unknown;
    status?: unknown;
    content?: unknown;
};
const INVITE_RE = /^(.+?) 邀请( AI)? (.+?) 加入了群聊$/;
const REMOVE_RE = /^(.+?) 把 (.+?) 移出了群聊$/;
const legacyBase = (email: string) => (email.split("@")[0] || "").replace(/[\n@（）()<>"'`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 16);
export async function rememberOldName(db: D1Database, memberId: number, oldName: string): Promise<void> {
    if (!oldName)
        return;
    await db.prepare("INSERT OR IGNORE INTO board_config (k, v) VALUES (?, ?)").bind(`name_was:${oldName}`, String(memberId)).run().catch(() => { });
}
export async function freshNames<T extends Row>(db: D1Database, rows: T[]): Promise<T[]> {
    if (!rows.length)
        return rows;
    const sys = rows.filter((r) => String(r.status) === "system" && typeof r.content === "string" && (INVITE_RE.test(r.content) || REMOVE_RE.test(r.content)));
    const ids = new Set<number>();
    for (const r of rows)
        if (r.member_id != null && Number(r.member_id) > 0)
            ids.add(Number(r.member_id));
    const was = new Map<string, number>();
    if (sys.length) {
        const amb = new Set<string>();
        const put = (n: string, id: number) => { if (!n)
            return; const h = was.get(n); if (h != null && h !== id)
            amb.add(n);
        else
            was.set(n, id); };
        const inv = ((await db.prepare("SELECT member_id, email, MIN(id) first FROM ws_email_invites WHERE purpose = 'invite' GROUP BY member_id ORDER BY first").all().catch(() => ({ results: [] }))) as any).results || [];
        const used = new Map<string, number>();
        for (const x of inv) {
            const em = String(x.email || ""), b = legacyBase(em), id = Number(x.member_id);
            if (b) {
                const k = used.get(b) || 0;
                put(k ? `${b}${k + 1}` : b, id);
                used.set(b, k + 1);
            }
            put(accountDisplayName("", em), id);
        }
        for (const n of amb)
            was.delete(n);
        const nw = ((await db.prepare("SELECT k, v FROM board_config WHERE k >= 'name_was:' AND k < 'name_was;'").all().catch(() => ({ results: [] }))) as any).results || [];
        for (const x of nw)
            was.set(String(x.k).slice(9), Number(x.v));
        for (const id of was.values())
            ids.add(id);
    }
    if (!ids.size)
        return rows;
    const list = [...ids];
    const cur = new Map<number, string>();
    for (let i = 0; i < list.length; i += 90) {
        const part = list.slice(i, i + 90);
        const rs = ((await db.prepare(`SELECT id, name FROM board_members WHERE status = 'active' AND id IN (${part.map(() => "?").join(",")})`).bind(...part).all().catch(() => ({ results: [] }))) as any).results || [];
        for (const m of rs)
            cur.set(Number(m.id), String(m.name));
    }
    const gone = new Map<number, string>();
    const miss = list.filter((id) => !cur.has(id) && rows.some((r) => Number(r.member_id) === id));
    for (let i = 0; i < miss.length; i += 90) {
        const part = miss.slice(i, i + 90);
        const rs = ((await db.prepare(`SELECT id, kind FROM board_members WHERE status <> 'active' AND id IN (${part.map(() => "?").join(",")})`).bind(...part).all().catch(() => ({ results: [] }))) as any).results || [];
        for (const m of rs)
            gone.set(Number(m.id), isHumanKind(m.kind) ? "hu" : "ai");
    }
    const live = new Set(cur.values());
    const ys = [...new Set(sys.map((r) => { const c = String(r.content); const m = INVITE_RE.exec(c) || REMOVE_RE.exec(c); return m ? (m.length === 4 ? m[3] : m[2]) : ""; }).filter((n) => n && was.has(n)))];
    for (let i = 0; i < ys.length; i += 90) {
        const part = ys.slice(i, i + 90);
        const rs = ((await db.prepare(`SELECT name FROM board_members WHERE status = 'active' AND name IN (${part.map(() => "?").join(",")})`).bind(...part).all().catch(() => ({ results: [] }))) as any).results || [];
        for (const m of rs)
            live.add(String(m.name));
    }
    const nowName = (old: string) => { if (live.has(old))
        return old; const id = was.get(old); return id != null && cur.has(id) ? cur.get(id)! : old; };
    return rows.map((r) => {
        let o: any = r;
        const mid = r.member_id != null ? Number(r.member_id) : 0;
        const name = mid > 0 ? cur.get(mid) : undefined;
        if (String(r.status) === "system" && typeof r.content === "string") {
            let m = INVITE_RE.exec(r.content);
            if (m) {
                const x = name ?? m[1];
                o = { ...o, content: `${x} 邀请${m[2] || ""} ${nowName(m[3])} 加入了群聊` };
            }
            else if ((m = REMOVE_RE.exec(r.content))) {
                const x = name ?? m[1];
                o = { ...o, content: `${x} 把 ${nowName(m[2])} 移出了群聊` };
            }
            if (name != null && o.author !== "系统")
                o = { ...o, author: name };
        }
        else if (name != null && name !== r.author)
            o = { ...o, author: name };
        if (mid > 0 && gone.has(mid) && String(r.status) !== "system")
            o = { ...o, gone: gone.get(mid) };
        return o as T;
    });
}
