export const AITEAM_TERMS_VERSION = "1.0";
export const TERMS_NOTE = "2026-12-19";
const HUMAN = new Set(["boss", "client", "manager"]);
declare const __OSS__: boolean | undefined;
export const termsApplies = (kind: unknown) => false;
export const TERMS_EXEMPT = new Set(["GET /api/board/me", "POST /api/board/terms", "POST /api/board/login", "POST /api/board/sessions", "POST /api/board/device", "GET /api/board/file/*", "GET /api/board/files/get", "GET /api/board/dlticket", "GET /api/board/prefs", "POST /api/board/prefs"]);
export function termsExempt(method: string, path: string): boolean {
    const p = path.startsWith("/api/board/file/") ? "/api/board/file/*" : path.replace(/\/+$/, "");
    return TERMS_EXEMPT.has(`${method.toUpperCase()} ${p}`);
}
const seen = new Map<string, number>();
export async function termsAccepted(home: D1Database, ws: number, member: number, version = AITEAM_TERMS_VERSION, now = Date.now(), kind?: string): Promise<boolean> {
    const k = `${ws}:${member}:${version}`;
    if ((seen.get(k) || 0) > now)
        return true;
    const r = await home.prepare("SELECT 1 ok FROM board_terms_accepts WHERE ws = ? AND member_id = ? AND version = ?").bind(ws, member, version).first().catch(() => undefined);
    if (r === undefined)
        return true;
    if (r || (await termsAcceptedByAccount(home, ws, member, version, now, kind))) {
        if (seen.size > 20000)
            seen.clear();
        seen.set(k, now + 10 * 60000);
        return true;
    }
    return false;
}
export async function termsEmailOf(home: D1Database, ws: number, member: number, kind?: string): Promise<string | null> {
    const l: any = await home.prepare("SELECT email FROM ws_member_links WHERE workspace_id = ? AND member_id = ? LIMIT 1").bind(ws, member).first().catch(() => null);
    if (l?.email)
        return String(l.email).trim().toLowerCase();
    if (kind !== "boss")
        return null;
    const o: any = await home.prepare("SELECT owner_email FROM board_workspaces WHERE id = ?").bind(ws).first().catch(() => null);
    return o?.owner_email ? String(o.owner_email).trim().toLowerCase() : null;
}
async function termsAcceptedByAccount(home: D1Database, ws: number, member: number, version: string, now: number, kind?: string): Promise<boolean> {
    const email = await termsEmailOf(home, ws, member, kind).catch(() => null);
    if (!email)
        return false;
    const src: any = await home.prepare("SELECT t.ws, t.member_id, t.name FROM board_terms_accepts t WHERE t.version = ? AND (lower(t.email) = ? OR EXISTS (SELECT 1 FROM ws_member_links l WHERE lower(l.email) = ? AND l.workspace_id = t.ws AND l.member_id = t.member_id)) LIMIT 1").bind(version, email, email).first().catch(() => null);
    if (!src)
        return false;
    await home.prepare("INSERT OR IGNORE INTO board_terms_accepts (ws, member_id, version, name, email, at, ip, ua) VALUES (?, ?, ?, ?, ?, ?, '', ?)")
        .bind(ws, member, version, String(src.name || "").slice(0, 60), email, now, `same-account:ws${src.ws}/m${src.member_id}`).run().catch(() => { });
    return true;
}
export async function termsNoteFor(home: D1Database, ws: number, member: number, version = AITEAM_TERMS_VERSION): Promise<string | null> {
    if (!TERMS_NOTE)
        return null;
    const r: any = await home.prepare("SELECT at FROM board_terms_accepts WHERE ws = ? AND member_id = ? AND version = ?").bind(ws, member, version).first().catch(() => null);
    const at = Number(r?.at || 0), since = Date.parse(TERMS_NOTE + "T00:00:00Z");
    return at && Number.isFinite(since) && at >= since ? null : TERMS_NOTE;
}
export async function recordTermsAccept(home: D1Database, o: {
    ws: number;
    member: number;
    name: string;
    email: string | null;
    ip: string;
    ua: string;
    version?: string;
}, now = Date.now()): Promise<void> {
    await home.prepare("INSERT OR IGNORE INTO board_terms_accepts (ws, member_id, version, name, email, at, ip, ua) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(o.ws, o.member, o.version || AITEAM_TERMS_VERSION, o.name.slice(0, 60), o.email ? o.email.slice(0, 200) : null, now, o.ip.slice(0, 64), o.ua.slice(0, 300)).run();
    seen.set(`${o.ws}:${o.member}:${o.version || AITEAM_TERMS_VERSION}`, now + 10 * 60000);
}
const TERMS_LANGS: Array<[
    string,
    string
]> = [["zh", "简体中文"], ["zh-hant", "繁體中文"], ["en", "English"], ["es", "Español"], ["vi", "Tiếng Việt"], ["ja", "日本語"], ["ko", "한국어"]];
const TITLE: Record<string, string> = { zh: "AI 超级 App 用户协议", "zh-hant": "AI 超級 App 使用者協議", en: "AI Supers App User Agreement", es: "Acuerdo de usuario de AI Supers App", vi: "Thỏa thuận người dùng AI Supers App", ja: "AI Supers App利用規約", ko: "AI Supers App 이용약관" };
export function termsLang(want: unknown, accept: string): string {
    const w = String(want || "").toLowerCase();
    if (TERMS_LANGS.some(([k]) => k === w))
        return w;
    const a = accept.toLowerCase();
    if (/zh-(tw|hk|mo|hant)/.test(a))
        return "zh-hant";
    for (const [k] of TERMS_LANGS)
        if (a.startsWith(k.slice(0, 2)))
            return k;
    return "en";
}
export function termsPageHtml(lang: string, text: string): string {
    const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const lines = text.split("\n");
    let body = "";
    lines.forEach((l, i) => {
        const t = l.trim();
        if (!t)
            return;
        const head = i > 0 && !lines[i - 1].trim() && t.length < 60 && !/[。.;；:：!！?？)）]$/.test(t) && i < lines.length - 1;
        body += head ? `<h2>${esc(t)}</h2>` : `<p>${esc(t)}</p>`;
    });
    const sw = TERMS_LANGS.map(([k, n]) => k === lang ? `<b>${n}</b>` : `<a href="?lang=${k}">${n}</a>`).join(" · ");
    return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(TITLE[lang] || TITLE.en)}</title>
<style>:root{--bg:#fafaf7;--fg:#1f2328;--mut:#6b7280;--line:#e5e2d9;--acc:#a8791f}@media (prefers-color-scheme:dark){:root{--bg:#15171a;--fg:#e8e6e1;--mut:#9aa0a6;--line:#2b2f34;--acc:#d4a64a}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.7 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Noto Sans",sans-serif}main{max-width:760px;margin:0 auto;padding:24px 16px 64px}
h1{font-size:24px;margin:8px 0 4px}h2{font-size:17px;margin:26px 0 6px}p{margin:6px 0;overflow-wrap:anywhere}.sw{font-size:13px;color:var(--mut);border-bottom:1px solid var(--line);padding-bottom:12px}.sw a{color:var(--acc);text-decoration:none}.ver{color:var(--mut);font-size:13px}</style></head>
<body><main><div class="sw">${sw}</div><h1>${esc(TITLE[lang] || TITLE.en)}</h1><div class="ver">v${AITEAM_TERMS_VERSION}</div>${body}</main></body></html>`;
}
