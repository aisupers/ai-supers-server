import { sha256hex } from "./board";
export const OSS_LICENSE_PUBLIC_KEY = "gF8wL2vhUaQhfBybqN-hd9-j7cawkNAjHube4OlSVHg";
export const OSS_FREE_PER_IP_DAY = 3;
export const OSS_FREE_ALL_DAY = 300;
export const OSS_PAID_PER_LICENSE = 3;
const RESERVED_NAME = /老板|秘书|官方|客服|管理员|站主|开发负责人|研发|安全员|dlxai|aisupers|admin|support|official|staff/i;
export type OssCfg = {
    ws: number;
    free: number;
    paid: number;
};
export type JoinToken = {
    v: 1;
    typ: "oss_join";
    tokenId: string;
    licenseId: string;
    email: string;
    exp: number;
};
type WsDbFn = (ws: number) => Promise<D1Database>;
const b64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>"'`@＠]/g, "").trim().slice(0, n);
export async function ossCfg(control: D1Database): Promise<OssCfg | null> {
    const rs = ((await control.prepare("SELECT k, v FROM board_config WHERE k IN ('oss_users_ws', 'oss_free_group', 'oss_paid_group')").all().catch(() => ({ results: [] }))).results || []) as any[];
    const m = new Map(rs.map((r) => [String(r.k), Number(r.v)]));
    const ws = m.get("oss_users_ws") || 0, free = m.get("oss_free_group") || 0, paid = m.get("oss_paid_group") || 0;
    return ws > 0 && free > 0 && paid > 0 ? { ws, free, paid } : null;
}
export async function readJoinToken(token: string, now = Date.now(), publicKey = OSS_LICENSE_PUBLIC_KEY): Promise<JoinToken | string> {
    const m = String(token || "").trim().match(/^(ASJ1-([A-Za-z0-9_-]{10,2000}))\.([A-Za-z0-9_-]{80,100})$/);
    if (!m)
        return "这个链接不对（可能复制不全）";
    let ok = false;
    try {
        const key = await crypto.subtle.importKey("raw", b64u(publicKey), { name: "Ed25519" }, false, ["verify"]);
        ok = await crypto.subtle.verify({ name: "Ed25519" }, key, b64u(m[3]), new TextEncoder().encode(m[1]));
    }
    catch {
        ok = false;
    }
    if (!ok)
        return "这个链接不对（可能被改过）";
    let p: any;
    try {
        p = JSON.parse(new TextDecoder().decode(b64u(m[2])));
    }
    catch {
        return "这个链接不对";
    }
    if (p?.v !== 1 || p.typ !== "oss_join" || ![p.tokenId, p.licenseId, p.email].every((x) => typeof x === "string" && x && x.length <= 200) || !Number.isFinite(p.exp))
        return "这个链接不对";
    if (p.exp < now)
        return "这个链接过期了，请在开源版「我 → 用户群」里重新点一次";
    return p as JoinToken;
}
async function hashIp(ip: string) { return (await sha256hex("oss-join:" + ip)).slice(0, 24); }
async function bump(db: D1Database, k: string, win: number, exp: number): Promise<number> {
    const r: any = await db.prepare("INSERT INTO board_rate (k, win, hits, exp) VALUES (?, ?, 1, ?) ON CONFLICT(k, win) DO UPDATE SET hits = hits + 1 RETURNING hits").bind(k, win, exp).first();
    return Number(r?.hits || 0);
}
async function addMember(wdb: D1Database, name: string, groups: number[], now: number): Promise<{
    id: number;
    code: string;
}> {
    const raw = new Uint8Array(32);
    crypto.getRandomValues(raw);
    const inner = "bk_" + [...raw].map((x) => x.toString(16).padStart(2, "0")).join("");
    let id = 0;
    for (let i = 0; i < 5 && !id; i++) {
        const tag = [...crypto.getRandomValues(new Uint8Array(2))].map((x) => x.toString(16).padStart(2, "0")).join("");
        const nm = `${name}·${tag}`;
        if (await wdb.prepare("SELECT id FROM board_members WHERE name = ?").bind(nm).first())
            continue;
        const r = await wdb.prepare("INSERT INTO board_members (name, kind, key_hash, status, created_at) VALUES (?, 'client', ?, 'active', ?)").bind(nm, await sha256hex(inner), now).run();
        id = Number((r as any).meta?.last_row_id || 0);
    }
    if (!id)
        throw new Error("建成员失败，请再点一次");
    for (const g of groups)
        await wdb.prepare("INSERT OR IGNORE INTO board_group_members (group_id, member_id, added_at) VALUES (?, ?, ?)").bind(g, id, now).run();
    const inv = await (await import("./wsInvite")).newInviteLink(wdb, id, now);
    return { id, code: inv.code };
}
export type JoinResult = {
    status: number;
    json: Record<string, unknown>;
};
export async function ossJoin(control: D1Database, wsDb: WsDbFn, body: any, ip: string, host: string, now = Date.now(), publicKey = OSS_LICENSE_PUBLIC_KEY): Promise<JoinResult> {
    const cfg = await ossCfg(control);
    if (!cfg)
        return { status: 503, json: { error: "用户群还没开放，过一会儿再来" } };
    const name = clean(body?.name, 20);
    if (!name)
        return { status: 400, json: { error: "填一个称呼" } };
    if (RESERVED_NAME.test(name))
        return { status: 400, json: { error: "这个称呼不能用，换一个" } };
    const day = Math.floor(now / 86400000), exp = now + 2 * 86400000;
    let groups = [cfg.free], paid: JoinToken | null = null;
    if (body?.kind === "paid") {
        const t = await readJoinToken(String(body?.token || ""), now, publicKey);
        if (typeof t === "string")
            return { status: 400, json: { error: t } };
        if (await control.prepare("SELECT 1 FROM oss_revoked_licenses WHERE license_id = ?").bind(t.licenseId).first())
            return { status: 403, json: { error: "这个授权已经失效" } };
        const n: any = await control.prepare("SELECT COUNT(*) n FROM oss_paid_members WHERE ws = ? AND license_id = ? AND removed_at IS NULL").bind(cfg.ws, t.licenseId).first();
        if (Number(n?.n || 0) >= OSS_PAID_PER_LICENSE)
            return { status: 403, json: { error: `这个授权已经有 ${OSS_PAID_PER_LICENSE} 个人在付费群里了；要换人请联系 license@dlxai.ai` } };
        const r = await control.prepare("INSERT OR IGNORE INTO oss_join_used (token_id, used_at) VALUES (?, ?)").bind(t.tokenId, now).run();
        if (!Number((r as any).meta?.changes))
            return { status: 409, json: { error: "这个链接已经用过了，请在开源版「我 → 用户群」里重新点一次" } };
        paid = t;
        groups = [cfg.free, cfg.paid];
    }
    else {
        if ((await bump(control, "ossjoin:ip:" + (await hashIp(ip || "-")), day, exp)) > OSS_FREE_PER_IP_DAY)
            return { status: 429, json: { error: "今天加入的次数太多了，明天再来" } };
        if ((await bump(control, "ossjoin:all", day, exp)) > OSS_FREE_ALL_DAY)
            return { status: 429, json: { error: "今天加入的人太多了，明天再来" } };
    }
    try {
        const wdb = await wsDb(cfg.ws);
        const on = await wdb.prepare("INSERT OR IGNORE INTO board_config (k, v) VALUES ('ws_client_dm', 'off')").run();
        if (Number((on as any).meta?.changes)) {
            try {
                (await import("./boardCfgCache")).cfgTouched(wdb);
            }
            catch { }
        }
        const m = await addMember(wdb, name, groups, now);
        if (paid) {
            await control.prepare("UPDATE oss_join_used SET member_id = ?, ws = ? WHERE token_id = ?").bind(m.id, cfg.ws, paid.tokenId).run();
            await control.prepare("INSERT INTO oss_paid_members (ws, member_id, license_id, email, created_at) VALUES (?, ?, ?, ?, ?)").bind(cfg.ws, m.id, paid.licenseId, paid.email.toLowerCase(), now).run();
        }
        return { status: 200, json: { ok: true, link: `https://${host}/#join=ws${cfg.ws}_${m.code}`, group: paid ? "paid" : "free" } };
    }
    catch (e: any) {
        if (paid)
            await control.prepare("DELETE FROM oss_join_used WHERE token_id = ? AND member_id IS NULL").bind(paid.tokenId).run().catch(() => { });
        return { status: 500, json: { error: String(e?.message || "没加进去，请再点一次") } };
    }
}
export async function ossGroupRemove(control: D1Database, wsDb: WsDbFn, email: string, licenseId: string): Promise<number> {
    if (licenseId)
        await control.prepare("INSERT OR IGNORE INTO oss_revoked_licenses (license_id, revoked_at) VALUES (?, ?)").bind(String(licenseId), Date.now()).run();
    const cfg = await ossCfg(control);
    if (!cfg)
        return 0;
    const rows = ((await control.prepare("SELECT member_id FROM oss_paid_members WHERE ws = ? AND removed_at IS NULL AND (license_id = ? OR email = ?)")
        .bind(cfg.ws, String(licenseId || "-"), String(email || "-").toLowerCase()).all()).results || []) as any[];
    if (!rows.length)
        return 0;
    const wdb = await wsDb(cfg.ws);
    for (const r of rows) {
        await wdb.prepare("DELETE FROM board_group_members WHERE group_id = ? AND member_id = ?").bind(cfg.paid, Number(r.member_id)).run();
        await control.prepare("UPDATE oss_paid_members SET removed_at = ? WHERE ws = ? AND member_id = ?").bind(Date.now(), cfg.ws, Number(r.member_id)).run();
    }
    return rows.length;
}
export function joinPageHtml(): string {
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>加入 AI 超级 App 开源版用户群</title>
<style>:root{color-scheme:light dark;--bg:#f6f5f2;--card:#fff;--fg:#1d1d1f;--mute:#6e6b66;--line:#e4e1da;--acc:#c8912e;--err:#d0453a}
@media (prefers-color-scheme:dark){:root{--bg:#16171a;--card:#1f2024;--fg:#ececef;--mute:#9a9aa2;--line:#33343a;--acc:#d9a441}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:15px/1.55 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;padding:16px;box-sizing:border-box}
.c{width:100%;max-width:400px;box-sizing:border-box;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:26px 22px}
h1{font-size:20px;margin:0 0 6px}p{margin:0 0 12px;color:var(--mute)}
input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:transparent;color:inherit;font:inherit}
button{width:100%;margin-top:14px;min-height:44px;border:0;border-radius:10px;background:var(--acc);color:#fff;font:inherit;font-weight:600;cursor:pointer}button:disabled{opacity:.6}
.e{color:var(--err);font-size:13px;min-height:18px;margin-top:8px}.s{font-size:13px;color:var(--mute);margin-top:14px}</style></head>
<body><div class="c"><h1 id="h">加入免费 AI 用户群</h1><p id="d">和其他开源版用户一起交流。填一个大家怎么称呼你，就直接进去。</p>
<input id="n" maxlength="20" placeholder="称呼，比如 小王" autofocus><div class="e" id="e"></div><button id="b">加入</button>
<div class="s">也可以加微信 aijjxt1368（备注「开源版」），拉你进微信群。</div></div>
<script>
const t=new URLSearchParams(location.search).get("t")||"";
if(t){document.getElementById("h").textContent="加入付费 AI 用户群";document.getElementById("d").textContent="已核对你的商用授权。填一个称呼，就同时进付费群和免费群。"}
history.replaceState(null,"",location.pathname);
const go=async()=>{const n=document.getElementById("n").value.trim(),e=document.getElementById("e"),b=document.getElementById("b");if(!n){e.textContent="填一个称呼";return}
b.disabled=true;e.textContent="";try{const r=await fetch("/api/oss/join",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(t?{kind:"paid",token:t,name:n}:{kind:"free",name:n})});
const j=await r.json().catch(()=>({}));if(!r.ok||!j.link)throw new Error(j.error||"没加进去，请再点一次");location.href=j.link}catch(x){e.textContent=x.message;b.disabled=false}};
document.getElementById("b").onclick=go;document.getElementById("n").onkeydown=(k)=>{if(k.key==="Enter")go()};
</script></body></html>`;
}
