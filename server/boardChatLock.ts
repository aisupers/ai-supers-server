type Db = D1Database;
export const CHATLOCK_MIN = 4, CHATLOCK_MAX = 32, CHATLOCK_ITER = 100000;
export const CHATLOCK_FAILS = 10, CHATLOCK_WINDOW_MS = 15 * 60000, CHATLOCK_FRESH_LOGIN_MS = 10 * 60000;
const ready = new WeakSet<object>();
async function ensure(db: Db) {
    if (ready.has(db))
        return;
    await db.prepare("CREATE TABLE IF NOT EXISTS board_chatlock (member_id INTEGER PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, gen INTEGER NOT NULL DEFAULT 1, fails INTEGER NOT NULL DEFAULT 0, fail_since INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)").run();
    ready.add(db);
}
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))].map((x) => x.toString(16).padStart(2, "0")).join("");
export async function chatlockHash(pw: string, salt: string, iter = CHATLOCK_ITER): Promise<string> {
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
    return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: iter }, k, 256));
}
function eq(a: string, b: string) { if (a.length !== b.length)
    return false; let d = 0; for (let i = 0; i < a.length; i++)
    d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
const pwOk = (pw: unknown) => typeof pw === "string" && pw.length >= CHATLOCK_MIN && pw.length <= CHATLOCK_MAX;
type Out = {
    status: number;
    body: any;
};
const fail = (status: number, error: string): Out => ({ status, body: { error } });
async function setPw(db: Db, memberId: number, pw: string, gen: number, now: number) {
    const s = new Uint8Array(16);
    crypto.getRandomValues(s);
    const salt = hex(s);
    await db.prepare("INSERT INTO board_chatlock (member_id, salt, hash, gen, fails, fail_since, updated_at) VALUES (?, ?, ?, ?, 0, 0, ?) ON CONFLICT(member_id) DO UPDATE SET salt = excluded.salt, hash = excluded.hash, gen = excluded.gen, fails = 0, fail_since = 0, updated_at = excluded.updated_at")
        .bind(memberId, salt, await chatlockHash(pw, salt), gen, now).run();
}
export async function chatLock(db: Db, who: {
    memberId: number;
    sessionCreatedAt: number | null;
}, b: {
    action?: unknown;
    password?: unknown;
    old?: unknown;
}, now = Date.now()): Promise<Out> {
    await ensure(db);
    const a = String(b.action || "");
    const row: any = await db.prepare("SELECT salt, hash, gen, fails, fail_since FROM board_chatlock WHERE member_id = ?").bind(who.memberId).first();
    if (a === "status")
        return { status: 200, body: { set: !!row, gen: row ? Number(row.gen) : 0 } };
    if (a === "set") {
        if (!pwOk(b.password))
            return fail(400, `隐私密码要 ${CHATLOCK_MIN}–${CHATLOCK_MAX} 位`);
        if (row) {
            const v = await verify(db, who.memberId, row, b.old, now);
            if (!v.ok)
                return v.out;
        }
        await setPw(db, who.memberId, String(b.password), row ? Number(row.gen) : 1, now);
        return { status: 200, body: { ok: true, gen: row ? Number(row.gen) : 1 } };
    }
    if (a === "verify") {
        if (!row)
            return fail(404, "还没设隐私密码");
        const v = await verify(db, who.memberId, row, b.password, now);
        return v.ok ? { status: 200, body: { ok: true, gen: Number(row.gen) } } : v.out;
    }
    if (a === "reset") {
        if (!pwOk(b.password))
            return fail(400, `隐私密码要 ${CHATLOCK_MIN}–${CHATLOCK_MAX} 位`);
        if (!who.sessionCreatedAt || now - who.sessionCreatedAt > CHATLOCK_FRESH_LOGIN_MS)
            return fail(403, "忘了隐私密码：先退出、重新登录一次，10 分钟内再来重设");
        const gen = (row ? Number(row.gen) : 0) + 1;
        await setPw(db, who.memberId, String(b.password), gen, now);
        return { status: 200, body: { ok: true, gen } };
    }
    return fail(400, "不认识的操作");
}
async function verify(db: Db, memberId: number, row: any, pw: unknown, now: number): Promise<{
    ok: true;
} | {
    ok: false;
    out: Out;
}> {
    const since = Number(row.fail_since || 0), fails = now - since > CHATLOCK_WINDOW_MS ? 0 : Number(row.fails || 0);
    if (fails >= CHATLOCK_FAILS)
        return { ok: false, out: fail(429, "错太多次了，15 分钟后再试") };
    if (typeof pw === "string" && pw.length <= CHATLOCK_MAX && eq(await chatlockHash(pw, String(row.salt)), String(row.hash))) {
        if (fails)
            await db.prepare("UPDATE board_chatlock SET fails = 0, fail_since = 0 WHERE member_id = ?").bind(memberId).run();
        return { ok: true };
    }
    await db.prepare("UPDATE board_chatlock SET fails = ?, fail_since = ? WHERE member_id = ?").bind(fails + 1, fails ? since : now, memberId).run();
    return { ok: false, out: fail(403, "隐私密码不对") };
}
