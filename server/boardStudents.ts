import { sha256hex } from "./board";
import { cfgTouched } from "./boardCfgCache";
const cfg = async (db: D1Database, k: string) => String(((await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null)) as any)?.v || "");
const posInt = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
async function csvAdd(db: D1Database, k: string, item: string) {
    await db.prepare(`INSERT INTO board_config (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = CASE
       WHEN ',' || v || ',' LIKE '%,' || ?2 || ',%' THEN v WHEN v = '' THEN ?2 ELSE v || ',' || ?2 END`).bind(k, item).run();
    cfgTouched(db);
}
async function csvRemove(db: D1Database, k: string, drop: (x: string) => boolean) {
    const cur = await cfg(db, k);
    const next = cur.split(",").map((x) => x.trim()).filter((x) => x && !drop(x)).join(",");
    if (next !== cur) {
        await db.prepare("UPDATE board_config SET v = ? WHERE k = ?").bind(next, k).run();
        cfgTouched(db);
    }
}
export function studentBaseName(name: string | null | undefined, email: string): string {
    const raw = String(name || "").replace(/[\n@（）()<>·]/g, " ").replace(/\s+/g, " ").trim() || email.split("@")[0];
    return `学员·${raw}`.slice(0, 16);
}
export type ProvisionResult = {
    ok: true;
    memberId: number;
    created: boolean;
} | {
    ok: false;
    error: string;
};
export async function provisionStudent(db: D1Database, o: {
    email: string;
    openId: string;
    name?: string | null;
}, now = Date.now()): Promise<ProvisionResult> {
    const email = String(o.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || !o.openId)
        return { ok: false, error: "bad email / openId" };
    const gid = posInt(await cfg(db, "student_group")), aid = posInt(await cfg(db, "student_assistant"));
    if (!gid || !aid)
        return { ok: false, error: "没配 student_group / student_assistant" };
    const links = ((await db.prepare("SELECT l.member_id, m.kind FROM board_internal_links l JOIN board_members m ON m.id = l.member_id WHERE l.email = ?").bind(email).all()).results || []) as any[];
    if (links.some((l) => l.kind !== "client"))
        return { ok: false, error: "这个邮箱绑着内部成员，不建学员号" };
    let memberId = posInt(links[0]?.member_id), created = false;
    if (memberId) {
        await db.prepare("UPDATE board_members SET status = 'active' WHERE id = ? AND kind = 'client'").bind(memberId).run();
    }
    else {
        const raw = new Uint8Array(24);
        crypto.getRandomValues(raw);
        const h = await sha256hex("bk_" + [...raw].map((x) => x.toString(16).padStart(2, "0")).join(""));
        const base = studentBaseName(o.name, email);
        for (let i = 0; i < 20 && !memberId; i++) {
            const name = i ? `${base}${i + 1}` : base;
            const r: any = await db.prepare("INSERT INTO board_members (name, kind, key_hash, status, created_at) SELECT ?, 'client', ?, 'active', ? WHERE NOT EXISTS (SELECT 1 FROM board_members WHERE name = ?)")
                .bind(name, h, now, name).run();
            if (Number(r.meta?.changes))
                memberId = Number(r.meta?.last_row_id);
        }
        if (!memberId)
            return { ok: false, error: "名字都被占了" };
        created = true;
        await db.prepare("INSERT OR IGNORE INTO board_internal_links (platform_open_id, email, member_id, created_at) VALUES (?, ?, ?, ?)").bind(o.openId, email, memberId, now).run();
    }
    await db.prepare("INSERT INTO board_group_members (group_id, member_id, added_at, muted) VALUES (?, ?, ?, 1) ON CONFLICT(group_id, member_id) DO UPDATE SET muted = 1").bind(gid, memberId, now).run();
    await csvAdd(db, "client_boss_dm", String(memberId));
    await csvAdd(db, "board_pairs", `${memberId}:${aid}`);
    return { ok: true, memberId, created };
}
export async function revokeStudent(db: D1Database, email: string, now = Date.now()): Promise<number[]> {
    const em = String(email || "").trim().toLowerCase();
    const ids = (((await db.prepare("SELECT l.member_id FROM board_internal_links l JOIN board_members m ON m.id = l.member_id WHERE l.email = ? AND m.kind = 'client'").bind(em).all()).results || []) as any[]).map((r) => Number(r.member_id));
    const gid = posInt(await cfg(db, "student_group"));
    for (const id of ids) {
        await db.prepare("UPDATE board_members SET status = 'revoked' WHERE id = ? AND kind = 'client'").bind(id).run();
        await db.prepare("UPDATE board_sessions SET revoked_at = ? WHERE member_id = ? AND revoked_at IS NULL").bind(now, id).run().catch(() => { });
        await db.prepare("UPDATE board_devices SET revoked_at = ?, revoked_reason = 'refund' WHERE member_id = ? AND revoked_at IS NULL").bind(now, id).run().catch(() => { });
        if (gid)
            await db.prepare("DELETE FROM board_group_members WHERE group_id = ? AND member_id = ?").bind(gid, id).run();
        await db.prepare("DELETE FROM board_internal_links WHERE member_id = ?").bind(id).run();
        await csvRemove(db, "client_boss_dm", (x) => Number(x) === id);
        await csvRemove(db, "board_pairs", (x) => x.split(":").map(Number).includes(id));
        await (await import("./boardPlugins")).pluginMemberRemoved(db, 0, id, null, now).catch((e: any) => { if (!/no such table|no such column/i.test(String(e?.message || "")))
            console.error("[plugin member removed]", e?.message); });
    }
    return ids;
}
