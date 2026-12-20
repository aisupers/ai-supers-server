import { BOARD_STORAGE_PREFIXES } from "./board";
export const WS_STORAGE_CAP_MB_DEFAULT = 10240;
export const WS_UPLOADS_PER_HOUR_DEFAULT = 60;
const MP_PENDING_TTL_MS = 7 * 86400000;
const MAX_LIST_PAGES = 50;
export const wsStoragePrefixes = (ws: number) => [...BOARD_STORAGE_PREFIXES.map((p) => `${p}ws${ws}/`), `board-diary/${ws}/`, `board-cover/${ws}/`];
export async function wsStoredBytes(bucket: R2Bucket, ws: number): Promise<number> {
    let total = 0, pages = 0;
    for (const prefix of wsStoragePrefixes(ws)) {
        let cursor: string | undefined;
        do {
            if (++pages > MAX_LIST_PAGES)
                return Infinity;
            const l: any = await bucket.list({ prefix, cursor, limit: 1000 } as any);
            for (const o of l.objects || [])
                total += Number(o.size || 0);
            cursor = l.truncated ? l.cursor : undefined;
        } while (cursor);
    }
    return total;
}
const RECONCILE_MS = 24 * 3600000;
const RECHECK_BEFORE_DENY_MS = 10 * 60000;
const usedKey = (ws: number) => `ws_used:${ws}`;
const usedAtKey = (ws: number) => `ws_used_at:${ws}`;
export async function wsReconcileStored(home: D1Database, bucket: R2Bucket, ws: number, now = Date.now()): Promise<number> {
    const n = await wsStoredBytes(bucket, ws);
    if (Number.isFinite(n)) {
        await home.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES (?, ?), (?, ?)").bind(usedKey(ws), String(n), usedAtKey(ws), String(now)).run();
    }
    return n;
}
async function wsUsedLedger(home: D1Database, ws: number, now: number): Promise<{
    bytes: number;
    at: number;
} | null> {
    const rows = ((await home.prepare("SELECT k, v FROM board_config WHERE k IN (?, ?)").bind(usedKey(ws), usedAtKey(ws)).all()).results || []) as any[];
    const get = (k: string) => Number(rows.find((r) => r.k === k)?.v);
    const bytes = get(usedKey(ws)), at = get(usedAtKey(ws));
    if (!Number.isFinite(bytes) || bytes < 0 || !(at > 0) || now - at >= RECONCILE_MS)
        return null;
    return { bytes, at };
}
export async function wsAddStored(home: D1Database, ws: number, bytes: number): Promise<void> {
    if (!(bytes > 0))
        return;
    await home.prepare("UPDATE board_config SET v = CAST(CAST(v AS INTEGER) + CAST(? AS INTEGER) AS TEXT) WHERE k = ?").bind(Math.ceil(bytes), usedKey(ws)).run().catch(() => { });
}
const mpKey = (ws: number, id: string, uploadId: string) => `ws_mp:${ws}:${id}:${uploadId}`;
export async function wsPendingMpBytes(home: D1Database, ws: number, now = Date.now()): Promise<number> {
    const rows = ((await home.prepare("SELECT v FROM board_config WHERE k LIKE ?").bind(`ws_mp:${ws}:%`).all()).results || []) as any[];
    let n = 0;
    for (const r of rows) {
        const [size, at] = String(r.v || "").split(":").map(Number);
        if (size > 0 && at > 0 && now - at < MP_PENDING_TTL_MS)
            n += size;
    }
    return n;
}
export async function wsMpHold(home: D1Database, ws: number, id: string, uploadId: string, size: number, now = Date.now()): Promise<void> {
    await home.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES (?, ?)").bind(mpKey(ws, id, uploadId), `${Math.ceil(size)}:${now}`).run();
}
export async function wsMpDeclared(home: D1Database, ws: number, id: string, uploadId: string, now = Date.now()): Promise<number | null> {
    const r: any = await home.prepare("SELECT v FROM board_config WHERE k = ?").bind(mpKey(ws, id, uploadId)).first().catch(() => null);
    const [size, at] = String(r?.v || "").split(":").map(Number);
    return size > 0 && at > 0 && now - at < MP_PENDING_TTL_MS ? size : null;
}
export const mpMaxParts = (declared: number) => Math.max(1, Math.ceil(declared / (5 * 1024 * 1024)));
export async function wsMpRelease(home: D1Database, ws: number, id: string, uploadId: string): Promise<void> {
    await home.prepare("DELETE FROM board_config WHERE k = ?").bind(mpKey(ws, id, uploadId)).run().catch(() => { });
}
async function takeUploadSlot(home: D1Database, ws: number, max: number, now: number): Promise<boolean> {
    try {
        const win = Math.floor(now / 1000 / 3600), exp = (win + 1) * 3600;
        const r: any = await home.prepare("INSERT INTO board_rate (k, win, hits, exp) VALUES (?, ?, 1, ?) ON CONFLICT(k, win) DO UPDATE SET hits = hits + 1 RETURNING hits")
            .bind(`wsup:${ws}`, win, exp).first();
        const n = Number(r?.hits);
        return Number.isFinite(n) && n > 0 && n <= max;
    }
    catch {
        return false;
    }
}
export const WS_FILE_YEAR_CAN = "年费版可用：单个文件能传到 95MB，群文件能到 2GB";
export async function wsUploadGate(home: D1Database, bucket: R2Bucket, ws: number, bytes: number, now = Date.now(), member: number | null = null): Promise<string | null> {
    try {
        const { wsLimit, wsPlanOf } = await import("./boardWsPolicy");
        const fileMb = await wsLimit(home, ws, "file_mb");
        if (bytes > fileMb * 1024 * 1024)
            return (await wsPlanOf(home, ws)) === "free" ? WS_FILE_YEAR_CAN : `你现在的档位单个文件最大 ${fileMb}MB，更大的文件需要年费`;
        if (member != null) {
            const perMin = await wsLimit(home, ws, "uploads_per_min");
            if (await (await import("./boardRate")).boardRateTake(home, `wsupm:${ws}:${member}`, perMin, 60))
                return "太快了，稍等几秒再传";
        }
        const perHour = await wsLimit(home, ws, "uploads_per_hour");
        if (!(await takeUploadSlot(home, ws, perHour, now)))
            return `这个工作台一小时最多上传 ${perHour} 次，稍后再试`;
        const capMb = await wsLimit(home, ws, "storage_mb");
        const cap = capMb * 1024 * 1024, want = Math.max(0, bytes);
        const pending = await wsPendingMpBytes(home, ws, now);
        const led = await wsUsedLedger(home, ws, now);
        const oss = (await import("./boardWsPolicy")).ossEdition();
        const others = oss ? await (await import("./ossServerUsage109195")).ossServerStoredBytes(home, ws) : 0;
        let used = (led ? led.bytes : await wsReconcileStored(home, bucket, ws, now)) + pending + others;
        if (led && used + want > cap && now - led.at >= RECHECK_BEFORE_DENY_MS)
            used = (await wsReconcileStored(home, bucket, ws, now)) + pending + others;
        if (used + want > cap) {
            const fmt = (b: number) => (b >= 1024 ** 3 ? (b / 1024 ** 3).toFixed(1) + " GB" : Math.ceil(b / 1024 ** 2) + " MB");
            if (oss)
                return "这台服务器设了空间上限，请联系站长；站长在「运维」里改上限";
            return `这个工作台的存储快满了（已用 ${Number.isFinite(used) ? fmt(used) : "超过上限"} / ${fmt(cap)}），先删掉一些不用的文件再传`;
        }
        return null;
    }
    catch {
        return "存储暂时查不了，稍后再试";
    }
}
