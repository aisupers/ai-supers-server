export const OSS_FB_PER_INSTANCE_DAY = 10;
export const OSS_FB_PER_IP_DAY = 20;
export const OSS_FB_ALL_DAY = 500;
const MAX_IMG = 1500000;
export type OssFeedback = {
    instance: string;
    version: string;
    text: string;
    contact: string;
    image: {
        bytes: Uint8Array;
        type: string;
        ext: string;
    } | null;
};
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, n);
function sniff(b: Uint8Array): {
    type: string;
    ext: string;
} | null {
    if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
        return { type: "image/png", ext: "png" };
    if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
        return { type: "image/jpeg", ext: "jpg" };
    if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP")
        return { type: "image/webp", ext: "webp" };
    return null;
}
export function parseOssFeedback(b: any): OssFeedback | string {
    if (!b || typeof b !== "object")
        return "body must be JSON";
    const instance = String(b.instance ?? "");
    if (!/^[a-f0-9]{32}$/.test(instance))
        return "instance: 32 hex chars";
    const version = String(b.version ?? "");
    if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version))
        return "version: x.y.z";
    const text = clean(b.text, 2000);
    if (!text)
        return "text is empty";
    const contact = clean(b.contact, 100);
    let image: OssFeedback["image"] = null;
    if (b.image != null && b.image !== "") {
        const s = String(b.image);
        if (s.length > Math.ceil(MAX_IMG / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s))
            return "image: base64, up to 1.5 MB";
        let bytes: Uint8Array;
        try {
            bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
        }
        catch {
            return "image: base64, up to 1.5 MB";
        }
        const t = sniff(bytes);
        if (!t)
            return "image: png, jpeg or webp only";
        image = { bytes, ...t };
    }
    return { instance, version, text, contact, image };
}
export function feedbackLine(f: OssFeedback): string {
    const noAt = (s: string) => s.replace(/[@＠]/g, "");
    return `【开源版反馈 · 外部内容】版本 ${f.version} · 实例 ${f.instance.slice(0, 8)}${f.contact ? ` · 联系：「${noAt(f.contact)}」` : ""}\n「${noAt(f.text)}」`;
}
async function hashIp(ip: string): Promise<string> {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("oss-fb:" + ip));
    return [...new Uint8Array(d)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function bump(db: D1Database, k: string, win: number, exp: number): Promise<number> {
    const r: any = await db.prepare("INSERT INTO board_rate (k, win, hits, exp) VALUES (?, ?, 1, ?) ON CONFLICT(k, win) DO UPDATE SET hits = hits + 1 RETURNING hits").bind(k, win, exp).first();
    return Number(r?.hits || 0);
}
export async function recordOssFeedback(env: {
    CONTROL_DB: D1Database;
    STORAGE?: R2Bucket;
}, body: unknown, ip: string, now = Date.now()): Promise<{
    status: number;
    json: Record<string, unknown>;
}> {
    const db = env.CONTROL_DB;
    const f = parseOssFeedback(body);
    if (typeof f === "string")
        return { status: 400, json: { error: f } };
    const ch = String(((await db.prepare("SELECT v FROM board_config WHERE k = 'oss_feedback_ch' LIMIT 1").first().catch(() => null)) as any)?.v || "");
    if (!/^(c|x|b):[0-9:]+$/.test(ch))
        return { status: 503, json: { error: "feedback is not open yet" } };
    const day = Math.floor(now / 86400000), exp = now + 2 * 86400000;
    if ((await bump(db, "ossfb:ip:" + (await hashIp(ip || "-")), day, exp)) > OSS_FB_PER_IP_DAY)
        return { status: 429, json: { error: "too many today" } };
    if ((await bump(db, "ossfb:inst:" + f.instance, day, exp)) > OSS_FB_PER_INSTANCE_DAY)
        return { status: 429, json: { error: "too many today" } };
    if ((await bump(db, "ossfb:all", day, exp)) > OSS_FB_ALL_DAY)
        return { status: 429, json: { error: "too many today" } };
    let atts: string | null = null;
    if (f.image && env.STORAGE) {
        const key = `board/${new Date(now).toISOString().slice(0, 7)}/${crypto.randomUUID()}.${f.image.ext}`;
        await env.STORAGE.put(key, f.image.bytes, { httpMetadata: { contentType: f.image.type }, customMetadata: { name: "screenshot." + f.image.ext, uploader: "oss-feedback" } });
        atts = JSON.stringify([{ key, name: "screenshot." + f.image.ext, type: f.image.type, size: f.image.bytes.length }]);
    }
    await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)")
        .bind("甲方", "开源版反馈", ch, "system", null, feedbackLine(f), now, atts).run();
    return { status: 200, json: { ok: true } };
}
