import { normPlan, wsLimitOfWs, wsSyncPlanFrom, wsSyncAddons, wsSyncSourceFrom, wsSyncTopupFrom, type WsPlan } from "./boardWsPolicy";
const DAY = 86400000;
export const WS_DOWNGRADE_GRACE_MS = 30 * DAY;
export const KEEP_WARN_LEAD_MS = 7 * DAY;
export async function onceADay(home: D1Database, key: string, now: number): Promise<boolean> {
    const day = new Date(now + 8 * 3600000).toISOString().slice(0, 10);
    const r: any = await home.prepare("SELECT v FROM board_config WHERE k = ?").bind(key).first().catch(() => null);
    if (r?.v === day)
        return false;
    await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(key, day).run();
    return true;
}
export async function syncWsTiersDaily(env: any, home: D1Database, now = Date.now()): Promise<number> {
    if (!env?.PLATFORM_SVC || !env?.BOARD_STATS_SECRET)
        return 0;
    if (!(await onceADay(home, "ws_tier_sync_day", now)))
        return 0;
    const ws = ((await home.prepare("SELECT id, owner_email FROM board_workspaces WHERE status = 'active' AND tenant_id IS NULL AND owner_email IS NOT NULL AND (plan_by IS NULL OR plan_by <> 'admin')").all()).results || []) as any[];
    let changed = 0;
    for (let i = 0; i < ws.length; i += 200) {
        const part = ws.slice(i, i + 200);
        const r = await Promise.reject(new Error("official service only"));
        if (!r.ok)
            throw new Error(`平台对账接口 ${r.status}`);
        const j: any = await r.json();
        const addons: Record<string, string[]> | null = j?.addons && typeof j.addons === "object" ? j.addons : null;
        for (const w of part) {
            if (addons && Array.isArray(addons[String(w.owner_email).toLowerCase()]))
                await wsSyncAddons(home, Number(w.id), addons[String(w.owner_email).toLowerCase()]).catch(() => { });
            await wsSyncSourceFrom(home, Number(w.id), String(w.owner_email), j).catch(() => { });
            await wsSyncTopupFrom(home, Number(w.id), String(w.owner_email), j).catch(() => { });
            if ((await wsSyncPlanFrom(home, Number(w.id), String(w.owner_email), j, now)).changed) {
                changed++;
                await (await import("./tierGroups3094")).tgAlign(env, home, Number(w.id), { now }).catch((e: any) => console.error("[tg align daily]", w.id, e?.message || e));
            }
        }
    }
    return changed;
}
async function lastIdBefore(db: D1Database, cutoff: number): Promise<number> {
    const b: any = await db.prepare("SELECT MIN(id) lo, MAX(id) hi FROM board_messages").first();
    let lo = Number(b?.lo || 0), hi = Number(b?.hi || 0), ans = 0;
    if (!hi)
        return 0;
    while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const r: any = await db.prepare("SELECT id, created_at FROM board_messages WHERE id >= ? ORDER BY id LIMIT 1").bind(mid).first();
        if (!r) {
            hi = mid - 1;
            continue;
        }
        if (Number(r.created_at) < cutoff) {
            ans = Number(r.id);
            lo = Number(r.id) + 1;
        }
        else
            hi = mid - 1;
    }
    return ans;
}
async function tgExclude(db: D1Database): Promise<{
    where: string;
    and: string;
    binds: string[];
}> {
    const ids = await (await import("./tierGroups3094")).tgLocalGroupIds(db).catch(() => [] as number[]);
    if (!ids.length)
        return { where: "", and: "", binds: [] };
    const q = ids.map(() => "?").join(",");
    return { where: ` WHERE channel NOT IN (${q})`, and: ` AND channel NOT IN (${q})`, binds: ids.map((g) => `c:${g}`) };
}
export type KeepState = {
    plan: WsPlan;
    keep: number;
    keepDays: number;
    over: boolean;
    near: boolean;
    purgeFrom: number | null;
};
export async function wsKeepState(home: D1Database, db: D1Database, ws: number, now = Date.now()): Promise<KeepState> {
    const w: any = await home.prepare("SELECT plan, plan_down_at, keep_warned_at FROM board_workspaces WHERE id = ?").bind(ws).first();
    const plan = normPlan(w?.plan);
    const keep = await wsLimitOfWs(home, ws, "msg_keep", plan), keepDays = await wsLimitOfWs(home, ws, "msg_keep_days", plan);
    let over = false, near = false;
    if (keep > 0) {
        const ex = await tgExclude(db);
        over = !!(await db.prepare(`SELECT id FROM board_messages${ex.where} ORDER BY id DESC LIMIT 1 OFFSET ?`).bind(...ex.binds, keep).first());
        near = over || !!(await db.prepare(`SELECT id FROM board_messages${ex.where} ORDER BY id DESC LIMIT 1 OFFSET ?`).bind(...ex.binds, Math.floor(keep * 0.9)).first());
    }
    if (!over && keepDays > 0) {
        const first: any = await db.prepare("SELECT created_at FROM board_messages ORDER BY id LIMIT 1").first();
        const age = first ? now - Number(first.created_at) : 0;
        over = age > keepDays * DAY;
        near = near || over || age > (keepDays - 30) * DAY;
    }
    const gates = [w?.keep_warned_at ? Number(w.keep_warned_at) + KEEP_WARN_LEAD_MS : null, w?.plan_down_at ? Number(w.plan_down_at) + WS_DOWNGRADE_GRACE_MS : 0];
    const purgeFrom = over && gates[0] != null ? Math.max(gates[0], gates[1] || 0) : null;
    return { plan, keep, keepDays, over, near, purgeFrom };
}
export async function purgeOverKeepDaily(home: D1Database, openDb: (ws: number) => Promise<D1Database | null>, now = Date.now(), force = false): Promise<Record<number, number>> {
    if (!force && !(await onceADay(home, "ws_keep_purge_day", now)))
        return {};
    const ws = ((await home.prepare("SELECT id FROM board_workspaces WHERE status = 'active' AND frozen_at IS NULL AND keep_warned_at IS NOT NULL AND keep_warned_at <= ? AND (plan_down_at IS NULL OR plan_down_at <= ?)")
        .bind(now - KEEP_WARN_LEAD_MS, now - WS_DOWNGRADE_GRACE_MS).all()).results || []) as any[];
    const out: Record<number, number> = {};
    for (const w of ws) {
        const id = Number(w.id);
        try {
            const plan = await (async () => normPlan(((await home.prepare("SELECT plan FROM board_workspaces WHERE id = ?").bind(id).first()) as any)?.plan))();
            const keep = await wsLimitOfWs(home, id, "msg_keep", plan), keepDays = await wsLimitOfWs(home, id, "msg_keep_days", plan);
            if (!(keep > 0) && !(keepDays > 0))
                continue;
            const db = await openDb(id);
            if (!db)
                continue;
            let n = 0;
            const ex = await tgExclude(db);
            if (keep > 0) {
                const edge: any = await db.prepare(`SELECT id FROM board_messages${ex.where} ORDER BY id DESC LIMIT 1 OFFSET ?`).bind(...ex.binds, keep).first();
                if (edge)
                    n += Number((await db.prepare(`DELETE FROM board_messages WHERE id <= ?${ex.and}`).bind(Number(edge.id), ...ex.binds).run()).meta?.changes || 0);
            }
            if (keepDays > 0) {
                const last = await lastIdBefore(db, now - keepDays * DAY);
                if (last)
                    n += Number((await db.prepare(`DELETE FROM board_messages WHERE id <= ?${ex.and}`).bind(last, ...ex.binds).run()).meta?.changes || 0);
            }
            if (n)
                out[id] = n;
        }
        catch (e: any) {
            console.error("[ws keep purge]", id, e?.message);
        }
    }
    return out;
}
export async function noticeKeepDaily(env: any, home: D1Database, openDb: (ws: number) => Promise<D1Database | null>, now = Date.now(), force = false): Promise<number> {
    if (!env?.AITEAM_RESEND_KEY)
        return 0;
    if (!force && !(await onceADay(home, "ws_keep_notice_day", now)))
        return 0;
    const M = await import("./aiteamMail");
    const rows = ((await home.prepare("SELECT id, owner_email, owner_lang, plan, plan_down_at, keep_warned_at FROM board_workspaces WHERE status = 'active' AND frozen_at IS NULL AND tenant_id IS NULL AND owner_email IS NOT NULL").all()).results || []) as any[];
    let sent = 0;
    for (const w of rows) {
        const id = Number(w.id), lang = M.normLang(w.owner_lang) || "en", c = M.aiteamCopy(lang);
        const plan = normPlan(w.plan), warned = Number(w.keep_warned_at || 0), down = Number(w.plan_down_at || 0);
        try {
            const keep = await wsLimitOfWs(home, id, "msg_keep", plan), keepDays = await wsLimitOfWs(home, id, "msg_keep_days", plan);
            const keepText = keep > 0 ? c.keepN(keep) : keepDays > 0 ? c.keepD(keepDays) : "";
            const fmt = (t: number) => new Date(t).toLocaleDateString(lang === "zh" ? "zh-CN" : lang === "zh-hant" ? "zh-TW" : lang, { year: "numeric", month: "long", day: "numeric" });
            let mail: any = null, tag = "";
            if (down && down > warned) {
                const ai = await wsLimitOfWs(home, id, "ai", plan), mb = await wsLimitOfWs(home, id, "storage_mb", plan);
                const limits = c.limits(ai > 0 ? String(ai) : c.unl, mb > 0 ? (mb >= 1024 ? `${Math.round(mb / 102.4) / 10} GB` : `${mb} MB`) : c.unl, keepText || c.unl);
                mail = c.down({ plan: c.plans[plan], limits, when: fmt(Math.max(down + WS_DOWNGRADE_GRACE_MS, now + KEEP_WARN_LEAD_MS)) });
                tag = "downgrade";
            }
            else if (!warned && keepText) {
                const db = await openDb(id);
                if (!db)
                    continue;
                const st = await wsKeepState(home, db, id, now);
                if (!st.near)
                    continue;
                mail = c.keep({ plan: c.plans[plan], keepText, when: fmt(Math.max(now + KEEP_WARN_LEAD_MS, down ? down + WS_DOWNGRADE_GRACE_MS : 0)), over: st.over });
                tag = "keep";
            }
            if (!mail)
                continue;
            if (await M.sendAiteamMail(env, { to: String(w.owner_email), lang, tag, mail, ref: `${tag}-ws-${id}-${down || "0"}` })) {
                await home.prepare("UPDATE board_workspaces SET keep_warned_at = ? WHERE id = ?").bind(now, id).run();
                sent++;
            }
        }
        catch (e: any) {
            console.error("[ws keep notice]", id, e?.message);
        }
    }
    return sent;
}
