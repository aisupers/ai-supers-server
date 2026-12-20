import { applyAddonLimit, addonFeatureOn, addonById, WS_ADDONS } from "../shared/wsAddons";
import { WS_MSGS_PER_DAY_DEFAULT, WS_DB_CAP_MB_DEFAULT } from "./boardWsMsgCap";
import { WS_STORAGE_CAP_MB_DEFAULT, WS_UPLOADS_PER_HOUR_DEFAULT } from "./boardWsStorage";
import { WS_DAILY_CAP } from "./boardTranslate";
import { WS_TIERS, WS_TIER_LABEL, WS_SALE_TIERS, isWsTier, wsTierRank, maxTier, type WsTier } from "../shared/wsTiers";
import { isOssBuild } from "../shared/ossBuild";
export const ossEdition = isOssBuild;
export const WS_MAX_AI = 10;
export const WS_MAX_GROUPS = 3;
export type WsPlan = WsTier;
export { WS_TIERS, WS_TIER_LABEL, WS_SALE_TIERS };
export type LimitName = "ai" | "humans" | "groups" | "msgs_per_day" | "reqs_per_min" | "msgs_per_min" | "uploads_per_min" | "db_mb" | "ai_daily" | "storage_mb" | "file_mb" | "uploads_per_hour" | "msg_keep" | "msg_keep_days" | "rows_day" | "reqs_day" | "cam_file_mb" | "plugins" | "connectors" | "mindmaps" | "support_ai_daily" | "docs" | "computers";
export type FeatureName = "translate" | "voice" | "review" | "bigfile" | "site" | "ai_members" | "tts" | "cam" | "plugins" | "connectors" | "computers";
export const WS_UNLIMITED = 1000000000;
type PerTier = Record<WsTier, number>;
const same = (n: number): PerTier => ({ free: n, t1: n, t5: n, yr: n, t15: n });
export const WS_LIMITS: Array<{
    name: LimitName;
    label: string;
    unit: string;
    dflt: PerTier;
    legacy?: string;
    atCap: string;
}> = [
    { name: "humans", label: "真人人数（含主人）", unit: "人", dflt: { free: 1, t1: 3, t5: 10, yr: 10, t15: 50 }, atCap: "不能再加人" },
    { name: "ai", label: "AI 员工数", unit: "个", dflt: { free: 1, t1: 5, t5: 30, yr: 30, t15: 100 }, atCap: "不能再加 AI" },
    { name: "storage_mb", label: "文件存储", unit: "MB", dflt: { free: 1024, t1: WS_STORAGE_CAP_MB_DEFAULT, t5: 20480, yr: 10240, t15: 102400 }, legacy: "ws_storage_cap_mb", atCap: "不能再传，提示先删" },
    { name: "file_mb", label: "单个文件最大", unit: "MB", dflt: { free: 20, t1: 0, t5: 0, yr: 0, t15: 0 }, atCap: "这个文件传不上，提示升级" },
    { name: "msg_keep", label: "聊天记录只留最近", unit: "条", dflt: { free: 10000, t1: 0, t5: 0, yr: 0, t15: 0 }, atCap: "更早的删掉（删前发信、页面提示可下载）" },
    { name: "msg_keep_days", label: "聊天记录只留最近", unit: "天", dflt: { free: 0, t1: 365, t5: 0, yr: 0, t15: 0 }, atCap: "更早的删掉（删前发信、页面提示可下载）" },
    { name: "groups", label: "群数", unit: "个", dflt: { free: 1, t1: 10, t5: 30, yr: 10, t15: 1000 }, atCap: "不能再建群" },
    { name: "msgs_per_day", label: "每天消息条数", unit: "条", dflt: { free: 0, t1: 0, t5: 0, yr: 0, t15: 0 }, legacy: "ws_msgs_per_day", atCap: "当天发不了，第二天恢复" },
    { name: "reqs_per_min", label: "每分钟请求次数（整个工作台）", unit: "次", dflt: same(600), atCap: "太快了，稍等几秒再发" },
    { name: "msgs_per_min", label: "每人每分钟消息条数", unit: "条", dflt: same(30), atCap: "太快了，稍等几秒再发" },
    { name: "uploads_per_min", label: "每人每分钟上传次数", unit: "次", dflt: same(10), atCap: "太快了，稍等几秒再传" },
    { name: "db_mb", label: "聊天记录库大小", unit: "MB", dflt: same(WS_DB_CAP_MB_DEFAULT), legacy: "ws_db_cap_mb", atCap: "发不了，提示联系我们" },
    { name: "ai_daily", label: "每天 AI 用量（翻译 + 语音）", unit: "", dflt: same(WS_DAILY_CAP), atCap: "当天不翻译 / 不转写，消息照发" },
    { name: "rows_day", label: "每天读库行数", unit: "行", dflt: { free: 200000, t1: 1000000, t5: 2000000, yr: 10000000, t15: 10000000 }, atCap: "80% 提醒、100% 降速（10 秒刷一次）、150% 当天只读" },
    { name: "reqs_day", label: "每天请求次数", unit: "次", dflt: { free: 5000, t1: 20000, t5: 50000, yr: 500000, t15: 200000 }, atCap: "同上（问有没有新消息的小请求不算）" },
    { name: "cam_file_mb", label: "美颜相机单个视频最大", unit: "MB", dflt: same(2048), atCap: "这个视频传不上，App 里说超了多少" },
    { name: "plugins", label: "插件数（自己做的 / 第三方）", unit: "个", dflt: { free: 1, t1: 3, t5: 10, yr: 10, t15: 50 }, atCap: "不能再装 / 再做，提示升级" },
    { name: "connectors", label: "连接器数（DlxAi / 自定义 MCP / 飞书…）", unit: "个", dflt: { free: 1, t1: 3, t5: 10, yr: 10, t15: 50 }, atCap: "不能再连，提示断开不用的或升级" },
    { name: "mindmaps", label: "脑图张数（官方插件）", unit: "张", dflt: { free: 5, t1: 0, t5: 0, yr: 0, t15: 0 }, atCap: "不能再建，提示删掉不用的或升级" },
    { name: "docs", label: "文档篇数（官方插件）", unit: "篇", dflt: { free: 20, t1: 0, t5: 0, yr: 0, t15: 0 }, atCap: "不能再建，提示删掉不用的或升级" },
    { name: "computers", label: "电脑（连接器）台数", unit: "台", dflt: { free: 1, t1: 3, t5: 10, yr: 10, t15: 50 }, atCap: "不能再接电脑，提示断开不用的或联系我们（不卖加量包）" },
    { name: "support_ai_daily", label: "官方 AI 客服每天回答次数", unit: "次", dflt: { free: 20, t1: 100, t5: 200, yr: 100, t15: 500 }, atCap: "回「今天先到这里」+ 转工作人员" },
    { name: "uploads_per_hour", label: "每小时上传次数（整个工作台）", unit: "次", dflt: { free: WS_UPLOADS_PER_HOUR_DEFAULT, t1: 600, t5: 600, yr: 600, t15: 600 }, legacy: "ws_uploads_per_hour", atCap: "稍后再传" },
];
export const WS_FEATURES: Array<{
    name: FeatureName;
    label: string;
    desc: string;
}> = [
    { name: "translate", label: "翻译", desc: "消息一键翻成对方的语言" },
    { name: "voice", label: "语音转文字", desc: "语音消息自动转成字" },
    { name: "review", label: "审片", desc: "视频提交审核、批注、发布文案" },
    { name: "bigfile", label: "群文件大文件", desc: "单个文件超过 95MB 的分片上传" },
    { name: "site", label: "接站", desc: "工作台接上 dlxai.ai 的站点" },
    { name: "ai_members", label: "AI 员工", desc: "在工作台里加 AI 成员" },
    { name: "tts", label: "朗读", desc: "消息念出来" },
    { name: "plugins", label: "插件（自己做 / 第三方）", desc: "做插件、装自己做的插件；关着时只能用官方免费插件" },
    { name: "connectors", label: "自定义连接器（第三方 MCP）", desc: "工作台的 AI 通过连接器调第三方服务（自定义 MCP）；关着时只能连 DlxAi" },
    { name: "computers", label: "电脑与连接器（本机连接器）", desc: "主人把自己的电脑接进工作台、AI 挂在电脑上干活、远程协助；关着 = 这一档 / 这个工作台用不了" },
    { name: "cam", label: "美颜相机同步", desc: "手机美颜相机录的视频同步到工作台（现在只对单个工作台手动开）" },
];
const LIMIT_SET = new Set(WS_LIMITS.map((l) => l.name));
const FEATURE_SET = new Set(WS_FEATURES.map((f) => f.name));
export const isLimitName = (n: unknown): n is LimitName => LIMIT_SET.has(n as any);
export const isFeatureName = (n: unknown): n is FeatureName => FEATURE_SET.has(n as any);
async function cfg(home: D1Database, k: string): Promise<string | null> {
    const r: any = await home.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null);
    return r?.v == null ? null : String(r.v);
}
export const normPlan = (v: unknown): WsPlan => (v === "paid" ? "t5" : isWsTier(v) ? v : "free");
export async function wsPlanOf(home: D1Database, ws: number): Promise<WsPlan> {
    const r: any = await home.prepare("SELECT plan FROM board_workspaces WHERE id = ?").bind(ws).first().catch(() => null);
    return normPlan(r?.plan);
}
export const OSS_LIMIT_NAMES = ["humans", "ai", "groups", "storage_mb"] as const;
export type OssLimitName = (typeof OSS_LIMIT_NAMES)[number];
export const OSS_LIMIT_DEFAULTS: Record<OssLimitName, number> = { humans: 20, ai: 30, groups: 50, storage_mb: 50 * 1024 };
export const OSS_LIMIT_MAX: Record<OssLimitName, number> = { humans: 100000, ai: 100000, groups: 100000, storage_mb: 100 * 1024 * 1024 };
export const isOssLimitName = (x: unknown): x is OssLimitName => (OSS_LIMIT_NAMES as readonly string[]).includes(String(x));
export async function ossLimit(home: D1Database, name: OssLimitName): Promise<number> {
    const v = await cfg(home, `oss_lim:${name}`).catch(() => null);
    if (v != null && String(v).trim() !== "" && Number.isInteger(Number(v)) && Number(v) >= 0)
        return Math.min(Number(v), OSS_LIMIT_MAX[name]);
    return OSS_LIMIT_DEFAULTS[name];
}
export async function ossLimitsAll(home: D1Database): Promise<Record<OssLimitName, number>> {
    const out = {} as Record<OssLimitName, number>;
    for (const n of OSS_LIMIT_NAMES)
        out[n] = await ossLimit(home, n);
    return out;
}
export async function ossLimitsSet(home: D1Database, input: unknown): Promise<{
    ok: true;
    limits: Record<OssLimitName, number>;
} | {
    ok: false;
    error: string;
}> {
    if (!input || typeof input !== "object")
        return { ok: false, error: "参数不对" };
    const vals: Array<[
        OssLimitName,
        number
    ]> = [];
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
        if (!isOssLimitName(k))
            return { ok: false, error: "参数不对" };
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0 || n > OSS_LIMIT_MAX[k])
            return { ok: false, error: "上限要填 0（不限）或正整数" };
        vals.push([k, n]);
    }
    for (const [k, n] of vals)
        await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(`oss_lim:${k}`, String(n)).run();
    return { ok: true, limits: await ossLimitsAll(home) };
}
export const ossCapMsg = (used: number | string | null, limit: number | string, owner: boolean): string => {
    if (!owner)
        return "这台服务器设了上限，请联系站长";
    return `${used == null ? `这台服务器设了上限（${limit}）` : `这台服务器设了上限（全服务器已用 ${used} / 上限 ${limit}）`}：去「运维」里改上限`;
};
export async function wsLimitFor(home: D1Database, plan: WsPlan, name: LimitName): Promise<number> {
    if (ossEdition())
        return isOssLimitName(name) ? ossLimit(home, name) : 0;
    const def = WS_LIMITS.find((l) => l.name === name)!;
    const own = await cfg(home, `wsl:${name}:${plan}`);
    if (own != null && own.trim() !== "" && Number.isFinite(Number(own)) && Number(own) >= 0)
        return Math.floor(Number(own));
    if (def.legacy) {
        const n = Number(await cfg(home, def.legacy));
        if (n > 0 && Number.isFinite(n))
            return n;
    }
    if (plan === "t5" && name === "ai" && (await wsT5Ai30On(home)))
        return WS_T5_AI30;
    return def.dflt[plan];
}
export const WS_T5_AI30 = 30;
export async function wsT5Ai30On(home: D1Database): Promise<boolean> {
    return (await cfg(home, "ws_t5_ai30")) === "1";
}
export type WsPlanParts = {
    site: WsPlan;
    own: WsPlan;
};
export async function wsPlanParts(home: D1Database, ws: number, plan?: WsPlan): Promise<WsPlanParts | null> {
    const raw = await cfg(home, `ws_plan_parts:${ws}`);
    if (!raw)
        return null;
    let v: any;
    try {
        v = JSON.parse(raw);
    }
    catch {
        return null;
    }
    const site = normPlan(v?.site), own = normPlan(v?.own);
    if (site === "free" || own === "free")
        return null;
    const cur = plan ?? (await wsPlanOf(home, ws));
    return maxTier(site, own) === cur ? { site, own } : null;
}
export async function wsSyncParts(home: D1Database, ws: number, parts: unknown): Promise<void> {
    const site = normPlan((parts as any)?.site), own = normPlan((parts as any)?.own);
    const want = site !== "free" && own !== "free" ? JSON.stringify({ site, own }) : null;
    if ((await cfg(home, `ws_plan_parts:${ws}`)) === want)
        return;
    if (want)
        await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(`ws_plan_parts:${ws}`, want).run();
    else
        await home.prepare("DELETE FROM board_config WHERE k = ?").bind(`ws_plan_parts:${ws}`).run();
    capsCache.delete(ws);
}
export async function wsSyncPlanFrom(home: D1Database, ws: number, email: string, j: any, now = Date.now()): Promise<{
    changed: boolean;
    from?: WsPlan;
    to?: WsPlan;
}> {
    const e = String(email).toLowerCase(), t = j?.tiers?.[e];
    if (!t)
        return { changed: false };
    const res = await wsSyncPlan(home, ws, normPlan(t), now);
    if (j?.parts && typeof j.parts === "object")
        await wsSyncParts(home, ws, j.parts[e]);
    return res;
}
const wider = (a: number, b: number): number => (a <= 0 || b <= 0 ? 0 : Math.max(a, b));
export async function wsLimitOfWs(home: D1Database, ws: number, name: LimitName, plan?: WsPlan): Promise<number> {
    if (await wsNoLimit(home, ws))
        return 0;
    const cur = plan ?? (await wsPlanOf(home, ws));
    const parts = await wsPlanParts(home, ws, cur);
    if (!parts)
        return wsLimitFor(home, cur, name);
    return wider(await wsLimitFor(home, parts.site, name), await wsLimitFor(home, parts.own, name));
}
export async function wsNoLimit(home: D1Database, ws: number): Promise<boolean> {
    const raw = await cfg(home, "ws_no_limit").catch(() => null);
    return !!raw && String(raw).split(/[,\s]+/).some((x) => x !== "" && Number(x) === ws);
}
export async function wsLimitSource(home: D1Database, ws: number, name: LimitName, plan?: WsPlan): Promise<"site" | "own" | "both" | null> {
    const parts = await wsPlanParts(home, ws, plan);
    if (!parts)
        return null;
    const a = await wsLimitFor(home, parts.site, name), b = await wsLimitFor(home, parts.own, name);
    const A = a <= 0 ? Infinity : a, B = b <= 0 ? Infinity : b;
    return A === B ? "both" : A > B ? "site" : "own";
}
const capsCache = new Map<number, {
    at: number;
    caps: {
        rows: number;
        reqs: number;
        perMin: number;
    };
}>();
export async function wsUsageCaps(home: D1Database, ws: number, now = Date.now()): Promise<{
    rows: number;
    reqs: number;
    perMin: number;
}> {
    const hit = capsCache.get(ws);
    if (hit && now - hit.at < 60000)
        return hit.caps;
    const plan = await wsPlanOf(home, ws), owned = await wsAddonsOf(home, ws);
    const caps = { rows: applyAddonLimit(await wsLimitOfWs(home, ws, "rows_day", plan), "rows_day", owned), reqs: applyAddonLimit(await wsLimitOfWs(home, ws, "reqs_day", plan), "reqs_day", owned),
        perMin: applyAddonLimit(await wsLimitOfWs(home, ws, "reqs_per_min", plan), "reqs_per_min", owned) };
    if (capsCache.size > 5000)
        capsCache.clear();
    capsCache.set(ws, { at: now, caps });
    return caps;
}
export async function wsLimit(home: D1Database, ws: number, name: LimitName): Promise<number> {
    const n = applyAddonLimit(await wsLimitOfWs(home, ws, name), name, await wsAddonsOf(home, ws));
    return n > 0 ? n : WS_UNLIMITED;
}
export async function wsLimitShown(home: D1Database, ws: number, name: LimitName): Promise<number> {
    return applyAddonLimit(await wsLimitOfWs(home, ws, name), name, await wsAddonsOf(home, ws));
}
export async function wsAddonsOf(home: D1Database, ws: number): Promise<string[]> {
    try {
        const v = JSON.parse((await cfg(home, `ws_addons:${ws}`)) || "[]");
        return Array.isArray(v) ? v.filter((x) => !!addonById(x)) : [];
    }
    catch {
        return [];
    }
}
export async function wsSyncAddons(home: D1Database, ws: number, list: unknown): Promise<boolean> {
    const next = (Array.isArray(list) ? list : []).map(String).filter((x) => !!addonById(x)).sort();
    const cur = (await wsAddonsOf(home, ws)).sort();
    if (JSON.stringify(cur) === JSON.stringify(next))
        return false;
    if (next.length)
        await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(`ws_addons:${ws}`, JSON.stringify(next)).run();
    else
        await home.prepare("DELETE FROM board_config WHERE k = ?").bind(`ws_addons:${ws}`).run();
    capsCache.delete(ws);
    return true;
}
export async function wsSourceOf(home: D1Database, ws: number): Promise<string | null> {
    const v = await cfg(home, `ws_src:${ws}`);
    return v === "student" ? v : null;
}
export async function wsSyncSource(home: D1Database, ws: number, src: unknown): Promise<void> {
    const next = src === "student" ? "student" : null;
    if ((await wsSourceOf(home, ws)) === next)
        return;
    if (next)
        await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(`ws_src:${ws}`, next).run();
    else
        await home.prepare("DELETE FROM board_config WHERE k = ?").bind(`ws_src:${ws}`).run();
}
export async function wsSyncSourceFrom(home: D1Database, ws: number, email: string, j: any): Promise<void> {
    if (!j?.sources || typeof j.sources !== "object")
        return;
    await wsSyncSource(home, ws, j.sources[String(email).toLowerCase()] || null);
}
export async function wsAddonPrices(home: D1Database): Promise<Array<{
    id: string;
    label: string;
    usd: number;
    cny: number;
}>> {
    const keys = WS_ADDONS.flatMap((a) => [`wsa_usd:${a.id}`, `wsa_cny:${a.id}`]);
    const rows = ((await home.prepare(`SELECT k, v FROM board_config WHERE k IN (${keys.map(() => "?").join(",")})`).bind(...keys).all().catch(() => ({ results: [] }))).results || []) as any[];
    const m = new Map(rows.map((r) => [String(r.k), Math.floor(Number(r.v))]));
    const pick = (k: string, d: number) => { const n = m.get(k); return n != null && Number.isFinite(n) && n >= 0 ? n : d; };
    return WS_ADDONS.map((a) => ({ id: a.id, label: a.label, usd: pick(`wsa_usd:${a.id}`, a.usd), cny: pick(`wsa_cny:${a.id}`, a.cny) }));
}
export async function wsSyncPlan(home: D1Database, ws: number, tier: WsPlan | null, now = Date.now()): Promise<{
    changed: boolean;
    from?: WsPlan;
    to?: WsPlan;
}> {
    const r: any = await home.prepare("SELECT plan, plan_by FROM board_workspaces WHERE id = ?").bind(ws).first().catch(() => null);
    if (!r || r.plan_by === "admin")
        return { changed: false };
    const from = normPlan(r.plan), to: WsPlan = tier || "free";
    if (from === to && r.plan === to)
        return { changed: false };
    const down = wsTierRank(to) < wsTierRank(from);
    await home.prepare(`UPDATE board_workspaces SET plan = ?, plan_changed_at = ?, plan_down_at = ${down ? "?" : "NULL"} WHERE id = ? AND (plan_by IS NULL OR plan_by <> 'admin')`)
        .bind(...(down ? [to, now, now, ws] : [to, now, ws])).run();
    return { changed: from !== to, from, to };
}
const onOff = (v: string | null): boolean | null => (v === "on" ? true : v === "off" ? false : null);
export const WS_FEATURE_DEFAULT_OFF: Partial<Record<WsTier, FeatureName[]>> = { free: ["review", "tts", "site", "bigfile", "cam", "plugins", "connectors"], t1: ["cam"], t5: ["cam"], yr: ["cam"], t15: ["cam"] };
const featureDefault = (plan: WsTier, name: FeatureName) => !(WS_FEATURE_DEFAULT_OFF[plan] || []).includes(name);
export async function wsFeatureOn(home: D1Database, ws: number, name: FeatureName): Promise<boolean> {
    if (ossEdition())
        return true;
    if (onOff(await cfg(home, `wsf:${name}:all`)) === false)
        return false;
    const own = onOff(await cfg(home, `wsf:${name}:ws:${ws}`));
    if (own !== null)
        return own;
    if (addonFeatureOn(name, await wsAddonsOf(home, ws)))
        return true;
    const plan = await wsPlanOf(home, ws);
    const parts = await wsPlanParts(home, ws, plan);
    for (const t of parts ? [parts.site, parts.own] : [plan]) {
        const byPlan = onOff(await cfg(home, `wsf:${name}:${t}`));
        if (byPlan !== null ? byPlan : featureDefault(t, name))
            return true;
    }
    return false;
}
export type WsComputers = {
    on: boolean;
    cap: number;
    via: "oss" | "pilot" | "plan" | "off";
};
export async function wsComputers(home: D1Database | undefined, ws: number): Promise<WsComputers> {
    if (ossEdition())
        return { on: true, cap: 0, via: "oss" };
    const off: WsComputers = { on: false, cap: 0, via: "off" };
    if (!home || !(ws > 0))
        return off;
    try {
        if (onOff(await cfg(home, "wsf:computers:all")) === false || onOff(await cfg(home, `wsf:computers:ws:${ws}`)) === false)
            return off;
        if (await home.prepare("SELECT 1 FROM ws_connector_pilot WHERE ws = ?").bind(ws).first().catch(() => null))
            return { on: true, cap: 0, via: "pilot" };
        if (!(await wsFeatureOn(home, ws, "computers")))
            return off;
        return { on: true, cap: Math.max(0, await wsLimitShown(home, ws, "computers")), via: "plan" };
    }
    catch {
        return off;
    }
}
export async function wsFeatureExplicitOff(home: D1Database, ws: number, name: FeatureName): Promise<boolean> {
    if (ossEdition())
        return false;
    return onOff(await cfg(home, `wsf:${name}:all`)) === false || onOff(await cfg(home, `wsf:${name}:ws:${ws}`)) === false;
}
export async function wsFeaturesOff(home: D1Database, ws: number): Promise<FeatureName[]> {
    if (ossEdition())
        return [];
    const plan = await wsPlanOf(home, ws);
    const parts = await wsPlanParts(home, ws, plan), tiers: WsTier[] = parts ? [parts.site, parts.own] : [plan];
    const keys = [...WS_FEATURES.flatMap((f) => [`wsf:${f.name}:all`, `wsf:${f.name}:ws:${ws}`, ...tiers.map((t) => `wsf:${f.name}:${t}`)]), `ws_addons:${ws}`];
    const rows = ((await home.prepare(`SELECT k, v FROM board_config WHERE k IN (${keys.map(() => "?").join(",")})`).bind(...keys).all().catch(() => ({ results: [] }))).results || []) as any[];
    const m = new Map(rows.map((r) => [String(r.k), String(r.v)]));
    let owned: string[] = [];
    try {
        const v = JSON.parse(m.get(`ws_addons:${ws}`) || "[]");
        owned = Array.isArray(v) ? v : [];
    }
    catch { }
    return WS_FEATURES.map((f) => f.name).filter((n) => {
        if (onOff(m.get(`wsf:${n}:all`) ?? null) === false)
            return true;
        const own = onOff(m.get(`wsf:${n}:ws:${ws}`) ?? null);
        if (own !== null)
            return !own;
        if (addonFeatureOn(n, owned))
            return false;
        return !tiers.some((t) => { const byPlan = onOff(m.get(`wsf:${n}:${t}`) ?? null); return byPlan !== null ? byPlan : featureDefault(t, n); });
    });
}
export const WS_PRICE_DEFAULT: Record<Exclude<WsTier, "free">, number> = { t1: 290, t5: 690, yr: 5900, t15: 1490 };
export const WS_PAID_TIERS = ["t1", "t5", "yr", "t15"] as const;
export const isSaleTier = (v: unknown): v is (typeof WS_SALE_TIERS)[number] => (WS_SALE_TIERS as readonly string[]).includes(v as any);
export const isPaidTier = (v: unknown): v is Exclude<WsTier, "free"> => (WS_PAID_TIERS as readonly string[]).includes(v as any);
export const WS_PRICE_CNY_DEFAULT: Partial<Record<Exclude<WsTier, "free">, number>> = { yr: 39900 };
export async function wsPriceCnyFen(home: D1Database, tier: Exclude<WsTier, "free">): Promise<number> {
    const n = Math.floor(Number(await cfg(home, `wsp_cny:${tier}`)));
    return Number.isFinite(n) && n >= 100 ? n : WS_PRICE_CNY_DEFAULT[tier] || 0;
}
export const WS_PRICE_ORIG_DEFAULT: Partial<Record<Exclude<WsTier, "free">, number>> = { yr: 15900 };
export async function wsPriceOrigCents(home: D1Database, tier: Exclude<WsTier, "free">): Promise<number> {
    const v = await cfg(home, `wsp_orig:${tier}`);
    const n = Math.floor(Number(v));
    return v != null && Number.isFinite(n) && n >= 0 ? n : WS_PRICE_ORIG_DEFAULT[tier] || 0;
}
export const WS_PRICE_ORIG_CNY_DEFAULT: Partial<Record<Exclude<WsTier, "free">, number>> = { yr: 109900 };
export async function wsPriceOrigCnyFen(home: D1Database, tier: Exclude<WsTier, "free">): Promise<number> {
    const v = await cfg(home, `wsp_orig_cny:${tier}`);
    const n = Math.floor(Number(v));
    return v != null && Number.isFinite(n) && n >= 0 ? n : WS_PRICE_ORIG_CNY_DEFAULT[tier] || 0;
}
export async function wsPriceCents(home: D1Database, tier: Exclude<WsTier, "free">): Promise<number> {
    const n = Math.floor(Number(await cfg(home, `wsp:${tier}`)));
    return Number.isFinite(n) && n >= 50 ? n : WS_PRICE_DEFAULT[tier];
}
export async function wsPolicySnapshot(home: D1Database) {
    const limits = await Promise.all(WS_LIMITS.map(async (l) => ({
        name: l.name, label: l.label, unit: l.unit, dflt: l.dflt, atCap: l.atCap,
        byPlan: Object.fromEntries(await Promise.all(WS_TIERS.map(async (t) => [t, await wsLimitFor(home, t, l.name)] as const))) as PerTier,
    })));
    const ov = ((await home.prepare("SELECT k, v FROM board_config WHERE k LIKE 'wsf:%:ws:%'").all().catch(() => ({ results: [] }))).results || []) as any[];
    const features = await Promise.all(WS_FEATURES.map(async (f) => ({
        name: f.name, label: f.label, desc: f.desc,
        all: onOff(await cfg(home, `wsf:${f.name}:all`)) !== false,
        byPlan: Object.fromEntries(await Promise.all(WS_TIERS.map(async (t) => [t, onOff(await cfg(home, `wsf:${f.name}:${t}`)) ?? featureDefault(t, f.name)] as const))) as Record<WsTier, boolean>,
        overrides: ov.filter((r) => String(r.k).startsWith(`wsf:${f.name}:ws:`)).map((r) => ({ ws: Number(String(r.k).split(":").pop()), on: r.v === "on" })),
    })));
    const prices = Object.fromEntries(await Promise.all(WS_PAID_TIERS.map(async (t) => [t, await wsPriceCents(home, t)] as const)));
    const pricesCny = Object.fromEntries(await Promise.all(WS_SALE_TIERS.map(async (t) => [t, await wsPriceCnyFen(home, t)] as const)));
    const pricesOrig = Object.fromEntries(await Promise.all(WS_SALE_TIERS.map(async (t) => [t, await wsPriceOrigCents(home, t)] as const)));
    const pricesOrigCny = Object.fromEntries(await Promise.all(WS_SALE_TIERS.map(async (t) => [t, await wsPriceOrigCnyFen(home, t)] as const)));
    return { pricesOrig, pricesOrigCny, addons: await wsAddonPrices(home), pricesCny, priceCnyDefault: WS_PRICE_CNY_DEFAULT, tiers: WS_TIERS.map((t) => ({ id: t, label: WS_TIER_LABEL[t] })), limits, features, prices, priceDefault: WS_PRICE_DEFAULT, sale: WS_SALE_TIERS };
}
export async function wsSyncTopupFrom(home: D1Database, ws: number, email: string, j: any): Promise<void> {
    if (!j?.topups || typeof j.topups !== "object")
        return;
    const n = Math.floor(Number(j.topups[String(email).toLowerCase()]));
    if (!Number.isFinite(n) || n <= 0)
        return;
    await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = CASE WHEN CAST(excluded.v AS INTEGER) > CAST(v AS INTEGER) THEN excluded.v ELSE v END")
        .bind(`ws_topup_in:${ws}`, String(n)).run();
}
export async function wsTopupBalance(home: D1Database, ws: number): Promise<{
    inMills: number;
    spentMills: number;
    balanceMills: number;
}> {
    const [a, b] = await Promise.all([cfg(home, `ws_topup_in:${ws}`), cfg(home, `ws_topup_spent:${ws}`)]);
    const inMills = Math.max(0, Math.floor(Number(a || 0)) || 0), spentMills = Math.max(0, Math.floor(Number(b || 0)) || 0);
    return { inMills, spentMills, balanceMills: Math.max(0, inMills - spentMills) };
}
export async function wsOverflowMills(home: D1Database): Promise<number> {
    const { TR_OVERFLOW_MILLS_DEFAULT } = await import("../shared/wsTopup");
    const n = Math.floor(Number(await cfg(home, "wst_mills_per_tr")));
    return Number.isFinite(n) && n > 0 ? n : TR_OVERFLOW_MILLS_DEFAULT;
}
export async function wsTopupCount(home: D1Database, ws: number): Promise<number> {
    const [{ balanceMills }, per] = await Promise.all([wsTopupBalance(home, ws), wsOverflowMills(home)]);
    return Math.floor(balanceMills / per);
}
export async function wsTopupCharge(home: D1Database, ws: number, n: number): Promise<void> {
    if (!(n > 0))
        return;
    return;
    const per = await wsOverflowMills(home);
    await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(v AS INTEGER) + CAST(excluded.v AS INTEGER) AS TEXT)")
        .bind(`ws_topup_spent:${ws}`, String(n * per)).run();
}
