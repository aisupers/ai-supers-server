import { tpClean, tpVideoRefs, type TpRes } from "./boardTopics";
import { md5Hex } from "./xunhupay";
type Row = Record<string, any>;
const ok = (body: any): TpRes => ({ status: 200, body });
const err = (status: number, error: string): TpRes => ({ status, body: { error } });
export const TPA_PLATFORMS = ["douyin", "xhs", "channels", "bilibili", "youtube", "weibo", "zhihu", "toutiao", "baidu", "hot"] as const;
export const TPA_PLATFORM_NAMES: Record<string, string> = { douyin: "抖音", xhs: "小红书", channels: "视频号", bilibili: "B站", youtube: "YouTube", weibo: "微博", zhihu: "知乎", toutiao: "头条", baidu: "百度", hot: "今日热榜" };
export const TPA_KINDS = ["hot_term", "video"] as const;
export const TPA_MAX_KEYWORDS = 50;
export const TPA_MAX_ACCOUNTS = 100;
export const TPA_INGEST_MAX = 200;
export const TPA_SCORE_MAX = 100;
export const TPA_CAND_DAYS = 3;
export const TPA_DUP_DAYS = 30;
export const TPA_TIMEOUT_MS = 10000;
export const TPA_RUN_GAP_MS = 10 * 60000;
export const TPA_YT_MAX_KW = 10;
const DAY = 86400000;
export const TPA_CATEGORIES = ["ai_tool", "model_news", "ai_practice", "ai_money", "tech_event", "ai_security", "influencer_take", "other"] as const;
export type TpaCategory = typeof TPA_CATEGORIES[number];
export const TPA_CATEGORY_NAMES: Record<string, string> = {
    ai_tool: "AI 工具新品", model_news: "大模型动态", ai_practice: "AI 落地 / 一人公司", ai_money: "用 AI 赚钱", tech_event: "科技大事", ai_security: "AI 安全", influencer_take: "大佬观点", other: "其他",
};
export const TPA_CATEGORY_CAP: Partial<Record<TpaCategory, number>> = { ai_security: 2 };
export const TPA_CATEGORY_FLOOR: Partial<Record<TpaCategory, number>> = { influencer_take: 2 };
export function tpaGuessCategory(title: string): TpaCategory {
    const t = String(title || "");
    if (/漏洞|攻击|黑客|隐私|泄露|勒索|入侵|钓鱼|诈骗|安全隐患|后门/.test(t))
        return "ai_security";
    if (/赚钱|副业|接单|接项目|变现|搞钱|月入|年入|卖课|开店.*赚|靠.*AI.*赚/.test(t))
        return "ai_money";
    if (/发布|上线|新品|推出|上架|工具|插件|App\b/i.test(t))
        return "ai_tool";
    if (/GPT|大模型|模型|参数|训练|跑分|榜单|开源权重|多模态/i.test(t))
        return "model_news";
    if (/一个人公司|个体|落地|实战|怎么用|怎么做|效率|省了/.test(t))
        return "ai_practice";
    return "tech_event";
}
export type TpaPeopleChannel = {
    name: string;
    channelId: string;
    kind: "person" | "podcast" | "official";
};
export type TpaSettings = {
    keywords: string[];
    accounts: Array<{
        platform: string;
        url: string;
        name: string;
    }>;
    platforms: string[];
    enabled: boolean;
    topN: number;
    runHour: number;
    about: string;
    peopleChannels: TpaPeopleChannel[];
};
export const TPA_MAX_PEOPLE_CHANNELS = 100;
export const TPA_DEFAULTS: TpaSettings = {
    keywords: [], accounts: [], platforms: ["weibo", "douyin", "bilibili", "toutiao", "baidu", "xhs", "zhihu", "hot", "youtube"],
    enabled: true, topN: 10, runHour: 7, about: "老板个人 IP：用 AI 搭团队、做自动营销，一个人也能把生意做起来",
    peopleChannels: [],
};
const cfgGet = async (db: D1Database, k: string): Promise<string | null> => {
    try {
        const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first();
        return r?.v == null ? null : String(r.v);
    }
    catch {
        return null;
    }
};
const cfgSet = (db: D1Database, k: string, v: string) => db.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, v).run();
const jparse = (s: unknown, d: any) => { try {
    const j = JSON.parse(String(s ?? ""));
    return j ?? d;
}
catch {
    return d;
} };
const httpUrl = (v: unknown, max: number): string | null | false => {
    if (v == null || v === "")
        return null;
    const s = String(v).trim();
    return s.length <= max && /^https?:\/\/[^\s<>"']+$/i.test(s) ? s : false;
};
export function tpaCleanSettings(b: Row, cur: TpaSettings = TPA_DEFAULTS): TpaSettings | string {
    const out: TpaSettings = { ...cur, keywords: [...cur.keywords], accounts: [...cur.accounts], platforms: [...cur.platforms], peopleChannels: [...(cur.peopleChannels || [])] };
    const has = (k: string) => Object.prototype.hasOwnProperty.call(b || {}, k);
    if (has("keywords")) {
        if (!Array.isArray(b.keywords))
            return "keywords 要是列表";
        const ks: string[] = [];
        for (const k of b.keywords) {
            const s = tpClean(k, 30);
            if (s && !ks.some((x) => x.toLowerCase() === s.toLowerCase()))
                ks.push(s);
        }
        if (ks.length > TPA_MAX_KEYWORDS)
            return `关键词最多 ${TPA_MAX_KEYWORDS} 个`;
        out.keywords = ks;
    }
    if (has("accounts")) {
        if (!Array.isArray(b.accounts))
            return "accounts 要是列表";
        if (b.accounts.length > TPA_MAX_ACCOUNTS)
            return `对标账号最多 ${TPA_MAX_ACCOUNTS} 个`;
        const as: TpaSettings["accounts"] = [];
        for (const a of b.accounts) {
            const platform = String(a?.platform || "");
            if (!(TPA_PLATFORMS as readonly string[]).includes(platform) || platform === "hot")
                return "对标账号的平台只能是：" + TPA_PLATFORMS.filter((p) => p !== "hot").join(" / ");
            const url = httpUrl(a?.url, 500);
            if (!url)
                return "对标账号的主页链接要是 http(s) 开头、500 字以内";
            if (!as.some((x) => x.url === url))
                as.push({ platform, url, name: tpClean(a?.name, 60) });
        }
        out.accounts = as;
    }
    if (has("platforms")) {
        if (!Array.isArray(b.platforms))
            return "platforms 要是列表";
        const ps = [...new Set(b.platforms.map(String))];
        if (ps.some((p) => !(TPA_PLATFORMS as readonly string[]).includes(p)))
            return "platforms 只能是：" + TPA_PLATFORMS.join(" / ");
        out.platforms = ps;
    }
    if (has("enabled"))
        out.enabled = !!b.enabled;
    if (has("topN")) {
        const n = Number(b.topN);
        if (!Number.isInteger(n) || n < 1 || n > 30)
            return "topN 只能是 1–30";
        out.topN = n;
    }
    if (has("runHour")) {
        const n = Number(b.runHour);
        if (!Number.isInteger(n) || n < 0 || n > 22)
            return "runHour 只能是 0–22（北京时间；打分在下一个钟头）";
        out.runHour = n;
    }
    if (has("about"))
        out.about = tpClean(b.about, 300);
    if (has("peopleChannels")) {
        if (!Array.isArray(b.peopleChannels))
            return "peopleChannels 要是列表";
        if (b.peopleChannels.length > TPA_MAX_PEOPLE_CHANNELS)
            return `人物 / 频道最多 ${TPA_MAX_PEOPLE_CHANNELS} 个`;
        const ps: TpaPeopleChannel[] = [];
        for (const p of b.peopleChannels) {
            const channelId = String(p?.channelId || "").trim();
            if (!/^UC[\w-]{22}$/.test(channelId))
                return "频道 ID 要是 YouTube 的 UC 开头 24 位（频道页「关于」里能看到，或频道链接 /channel/UC… 那段）";
            const kind = String(p?.kind || "");
            if (!["person", "podcast", "official"].includes(kind))
                return "频道类型只能是 person（本人）/ podcast（播客）/ official（官方发布会）";
            if (!ps.some((x) => x.channelId === channelId))
                ps.push({ name: tpClean(p?.name, 60), channelId, kind: kind as TpaPeopleChannel["kind"] });
        }
        out.peopleChannels = ps;
    }
    return out;
}
export async function tpaSettings(db: D1Database): Promise<TpaSettings> {
    const j = jparse(await cfgGet(db, "tp_auto"), null);
    if (!j || typeof j !== "object")
        return { ...TPA_DEFAULTS };
    const r = tpaCleanSettings(j, TPA_DEFAULTS);
    return typeof r === "string" ? { ...TPA_DEFAULTS } : r;
}
export const bjDay = (now: number) => new Date(now + 8 * 3600000).toISOString().slice(0, 10);
export const bjHour = (now: number) => new Date(now + 8 * 3600000).getUTCHours();
export function bjYesterdayStart(now: number): number {
    const d = new Date(now + 8 * 3600000);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 8 * 3600000 - DAY;
}
export type TpaCand = {
    platform: string;
    kind: string;
    url: string | null;
    title: string;
    account: string | null;
    account_url: string | null;
    views: number | null;
    likes: number | null;
    comments: number | null;
    posted_at: number | null;
    bench?: boolean;
    category?: TpaCategory;
};
const normTitle = (s: string) => String(s || "").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
async function sha256(s: string): Promise<string> {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function tpaKey(c: Pick<TpaCand, "url" | "platform" | "title">): Promise<string> {
    return sha256(c.url ? "u:" + c.url.trim().replace(/#.*$/, "") : "t:" + c.platform + ":" + normTitle(c.title));
}
export function tpaMatch(title: string, keywords: string[]): boolean {
    const t = String(title || "").toLowerCase();
    return keywords.some((k) => k && t.includes(k.toLowerCase()));
}
const nn = (v: unknown): number | null => {
    if (v == null || v === "")
        return null;
    const n = typeof v === "number" ? v : Number(String(v).replace(/[,\s]/g, ""));
    if (Number.isFinite(n) && n >= 0)
        return Math.min(Math.floor(n), 1e13);
    const m = String(v).match(/^\s*([\d.]+)\s*(万|亿|w|k)\s*/i);
    if (!m)
        return null;
    const mul = ({ 万: 1e4, 亿: 1e8, w: 1e4, k: 1e3 } as Record<string, number>)[m[2].toLowerCase()] || 1;
    const x = Number(m[1]) * mul;
    return Number.isFinite(x) ? Math.floor(x) : null;
};
export function tpaCleanCand(x: any): TpaCand | string {
    if (!x || typeof x !== "object" || Array.isArray(x))
        return "每一条要是对象";
    const platform = String(x.platform || "");
    if (!(TPA_PLATFORMS as readonly string[]).includes(platform))
        return "platform 只能是：" + TPA_PLATFORMS.join(" / ");
    const kind = String(x.kind || "video");
    if (!(TPA_KINDS as readonly string[]).includes(kind))
        return "kind 只能是：" + TPA_KINDS.join(" / ");
    const title = tpClean(x.title, 200);
    if (!title)
        return "title 不能空";
    if (String(x.title ?? "").length > 400)
        return "title 太长（≤200）";
    const url = httpUrl(x.url, 1000);
    if (url === false)
        return "url 要是 http(s) 开头、1000 字以内";
    const accountUrl = httpUrl(x.account_url ?? x.accountUrl, 500);
    if (accountUrl === false)
        return "account_url 要是 http(s) 开头、500 字以内";
    if (String(x.account ?? "").length > 200)
        return "account 太长（≤100）";
    const nums: Record<string, number | null> = {};
    for (const k of ["views", "likes", "comments", "posted_at"]) {
        const v = x[k];
        if (v == null || v === "") {
            nums[k] = null;
            continue;
        }
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0 || n > 1e13)
            return `${k} 要是 0 或正整数`;
        nums[k] = n;
    }
    if (nums.posted_at != null && nums.posted_at < 1e12)
        nums.posted_at *= 1000;
    return { platform, kind, url, title, account: tpClean(x.account, 100) || null, account_url: accountUrl, views: nums.views, likes: nums.likes, comments: nums.comments, posted_at: nums.posted_at };
}
export async function tpaInsert(db: D1Database, cands: TpaCand[], src: "worker" | "64g", now: number): Promise<number> {
    if (!cands.length)
        return 0;
    const seen = new Set<string>();
    const stmts: any[] = [];
    for (const c of cands) {
        const h = await tpaKey(c);
        if (seen.has(h))
            continue;
        seen.add(h);
        stmts.push(db.prepare("INSERT OR IGNORE INTO board_topic_cands (platform, kind, url, url_hash, title, account, account_url, views, likes, comments, posted_at, fetched_at, src, status, category) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)")
            .bind(c.platform, c.kind, c.url, h, tpClean(c.title, 200), c.account ? tpClean(c.account, 100) : null, c.account_url, c.views, c.likes, c.comments, c.posted_at, now, src, c.category || null));
    }
    let n = 0;
    for (let i = 0; i < stmts.length; i += 50) {
        const rs: any[] = await db.batch(stmts.slice(i, i + 50));
        for (const r of rs)
            n += Number(r?.meta?.changes || 0);
    }
    return n;
}
export async function tpaKeyOk(given: string, secret: string): Promise<boolean> {
    if (!secret || !given)
        return false;
    const [a, b] = await Promise.all([sha256(given), sha256(secret)]);
    let d = 0;
    for (let i = 0; i < a.length; i++)
        d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
}
export async function tpaIngest(db: D1Database, secret: string | undefined, given: string | undefined, body: any, now: number): Promise<TpRes> {
    if (!secret)
        return err(503, "推送接口没开（没配 TP_INGEST_KEY）");
    if (!(await tpaKeyOk(String(given || ""), String(secret))))
        return err(401, "钥匙不对");
    const items = body?.items;
    if (!Array.isArray(items))
        return err(400, "要 {items: [...]}");
    if (items.length > TPA_INGEST_MAX)
        return err(400, `一次最多 ${TPA_INGEST_MAX} 条`);
    const out: TpaCand[] = [];
    for (let i = 0; i < items.length; i++) {
        const c = tpaCleanCand(items[i]);
        if (typeof c === "string")
            return err(400, `第 ${i + 1} 条：${c}`);
        out.push(c);
    }
    const added = await tpaInsert(db, out, "64g", now);
    return ok({ ok: true, received: out.length, added });
}
export const TPA_64G_PLATFORMS = ["douyin", "xhs", "channels"] as const;
export const TPA_64G_KEYWORDS_PER_PLATFORM = 5;
export async function tpaIngestConfig(db: D1Database, secret: string | undefined, given: string | undefined): Promise<TpRes> {
    if (!secret)
        return err(503, "推送接口没开（没配 TP_INGEST_KEY）");
    if (!(await tpaKeyOk(String(given || ""), String(secret))))
        return err(401, "钥匙不对");
    const s = await tpaSettings(db);
    const plats = (TPA_64G_PLATFORMS as readonly string[]).filter((p) => s.platforms.includes(p as any));
    return ok({
        enabled: !!s.enabled, platforms: plats,
        keywords: s.keywords.slice(0, TPA_64G_KEYWORDS_PER_PLATFORM),
        accounts: s.accounts.filter((a) => plats.includes(a.platform)),
        maxPerPush: TPA_INGEST_MAX,
    });
}
export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
async function getText(f: FetchFn, url: string, headers: Record<string, string> = {}): Promise<string> {
    const ac = new AbortController();
    let timer: any;
    const to = new Promise<never>((_, rej) => { timer = setTimeout(() => { ac.abort(); rej(new Error("超时（10 秒）")); }, TPA_TIMEOUT_MS); });
    try {
        const r = await Promise.race([f(url, { headers: { "user-agent": UA, accept: "application/json, text/html;q=0.9, */*;q=0.8", ...headers }, signal: ac.signal }), to]);
        if (!r.ok)
            throw new Error("HTTP " + r.status);
        return await Promise.race([r.text(), to]);
    }
    finally {
        clearTimeout(timer);
    }
}
async function getJson(f: FetchFn, url: string, headers: Record<string, string> = {}): Promise<any> {
    const t = await getText(f, url, headers);
    try {
        return JSON.parse(t);
    }
    catch {
        throw new Error("返回的不是 JSON");
    }
}
export const ZHIWEI_TYPES: Record<string, string> = { weibo: "weibo", douyin: "douyin", bilibili: "bilibili", toutiao: "toutiao", baidu: "baidu", "little-red-book": "xhs", zhihu: "zhihu" };
function findList(j: any, depth = 0): any[] {
    if (Array.isArray(j))
        return j.filter((x) => x && typeof x === "object");
    if (!j || typeof j !== "object" || depth > 4)
        return [];
    for (const k of ["data", "list", "result", "items", "word_list"]) {
        const r = findList(j[k], depth + 1);
        if (r.length)
            return r;
    }
    for (const v of Object.values(j)) {
        const r = findList(v, depth + 1);
        if (r.length)
            return r;
    }
    return [];
}
export async function srcZhiwei(f: FetchFn, type: string): Promise<TpaCand[]> {
    const j = await getJson(f, `https://trends.zhiweidata.com/hotSearchTrend/search/longTimeInListSearch?type=${encodeURIComponent(type)}&sortType=realTime`, { referer: "https://trends.zhiweidata.com/" });
    const platform = ZHIWEI_TYPES[type] || "hot";
    return findList(j).map((x) => ({ platform, kind: "hot_term", url: (httpUrl(x.url, 1000) || null) as string | null, title: tpClean(x.name ?? x.title ?? x.word, 200), account: null, account_url: null, views: nn(x.lastCount ?? x.hot ?? x.hotValue), likes: null, comments: null, posted_at: null }))
        .filter((c) => c.title);
}
export function tophubPlatform(name: string): string {
    const s = String(name || "");
    if (/微博/.test(s))
        return "weibo";
    if (/知乎/.test(s))
        return "zhihu";
    if (/抖音/.test(s))
        return "douyin";
    if (/哔哩|B站|bilibili/i.test(s))
        return "bilibili";
    if (/百度/.test(s))
        return "baidu";
    if (/头条/.test(s))
        return "toutiao";
    if (/小红书/.test(s))
        return "xhs";
    if (/视频号/.test(s))
        return "channels";
    return "hot";
}
const unent = (s: string) => String(s || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").trim();
export function parseTophub(html: string): TpaCand[] {
    const out: TpaCand[] = [];
    const blocks = String(html || "").split(/class="cc-cd"/).slice(1);
    for (const b of blocks) {
        const lb = b.match(/class="cc-cd-lb"[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/);
        const platform = tophubPlatform(unent(lb ? lb[1] : ""));
        const re = /<a[^>]+href="([^"]+)"[^>]*>[\s\S]*?<span class="t">([\s\S]*?)<\/span>(?:\s*<span class="e">([\s\S]*?)<\/span>)?/g;
        let m: RegExpExecArray | null;
        let k = 0;
        while ((m = re.exec(b)) && k++ < 50) {
            const href = m[1].startsWith("/") ? "https://tophub.today" + m[1] : m[1];
            const title = tpClean(unent(m[2]), 200);
            if (title)
                out.push({ platform, kind: "hot_term", url: (httpUrl(href, 1000) || null) as string | null, title, account: null, account_url: null, views: nn(unent(m[3] || "")), likes: null, comments: null, posted_at: null });
        }
    }
    return out;
}
export async function srcTophub(f: FetchFn): Promise<TpaCand[]> { return parseTophub(await getText(f, "https://tophub.today/", { accept: "text/html" })); }
export async function srcDouyin(f: FetchFn): Promise<TpaCand[]> {
    const j = await getJson(f, "https://www.douyin.com/aweme/v1/web/hot/search/list/?device_platform=webapp&aid=6383&channel=channel_pc_web&detail_list=1", { referer: "https://www.douyin.com/" });
    const L: any[] = Array.isArray(j?.data?.word_list) ? j.data.word_list : [];
    return L.map((x) => ({ platform: "douyin", kind: "hot_term", url: x?.word ? "https://www.douyin.com/search/" + encodeURIComponent(String(x.word)) : null, title: tpClean(x?.word, 200), account: null, account_url: null, views: nn(x?.hot_value), likes: null, comments: null, posted_at: null }))
        .filter((c) => c.title);
}
const BILI_H = { referer: "https://www.bilibili.com/", origin: "https://www.bilibili.com" };
const biliVideo = (x: any): TpaCand => ({
    platform: "bilibili", kind: "video", url: x?.bvid ? "https://www.bilibili.com/video/" + String(x.bvid).replace(/[^A-Za-z0-9]/g, "") : ((httpUrl(x?.short_link_v2 || x?.short_link, 1000) || null) as string | null),
    title: tpClean(x?.title, 200), account: tpClean(x?.owner?.name ?? x?.author, 100) || null,
    account_url: x?.owner?.mid || x?.mid ? "https://space.bilibili.com/" + Number(x?.owner?.mid ?? x?.mid) : null,
    views: nn(x?.stat?.view ?? x?.play), likes: nn(x?.stat?.like), comments: nn(x?.stat?.reply ?? x?.comment), posted_at: x?.pubdate || x?.created ? Number(x.pubdate ?? x.created) * 1000 : null,
});
export async function srcBiliPopular(f: FetchFn): Promise<TpaCand[]> {
    const j = await getJson(f, "https://api.bilibili.com/x/web-interface/popular?ps=50&pn=1", BILI_H);
    return (Array.isArray(j?.data?.list) ? j.data.list : []).map(biliVideo).filter((c: TpaCand) => c.title && c.url);
}
export async function srcBiliRanking(f: FetchFn): Promise<TpaCand[]> {
    const j = await getJson(f, "https://api.bilibili.com/x/web-interface/ranking/v2?rid=0&type=all", BILI_H);
    return (Array.isArray(j?.data?.list) ? j.data.list : []).map(biliVideo).filter((c: TpaCand) => c.title && c.url);
}
export const WBI_MIXIN_TAB = [46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52];
export function wbiMixinKey(imgKey: string, subKey: string): string {
    const raw = imgKey + subKey;
    return WBI_MIXIN_TAB.map((i) => raw[i] || "").join("").slice(0, 32);
}
export function wbiSign(params: Record<string, string | number>, imgKey: string, subKey: string, wts: number): string {
    const p: Record<string, string> = {};
    for (const [k, v] of Object.entries({ ...params, wts }))
        p[k] = String(v).replace(/[!'()*]/g, "");
    const q = Object.keys(p).sort().map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(p[k])}`).join("&");
    return q + "&w_rid=" + md5Hex(q + wbiMixinKey(imgKey, subKey));
}
const keyOfUrl = (u: unknown) => String(u || "").split("/").pop()!.split(".")[0];
export const biliMid = (url: string): number | null => { const m = String(url).match(/space\.bilibili\.com\/(\d{1,20})/); return m ? Number(m[1]) : null; };
export async function srcBiliUsers(f: FetchFn, accounts: TpaSettings["accounts"], now: number): Promise<TpaCand[]> {
    const mids = accounts.filter((a) => a.platform === "bilibili").map((a) => biliMid(a.url)).filter((x): x is number => !!x);
    if (!mids.length)
        return [];
    const nav = await getJson(f, "https://api.bilibili.com/x/web-interface/nav", BILI_H);
    const img = keyOfUrl(nav?.data?.wbi_img?.img_url), sub = keyOfUrl(nav?.data?.wbi_img?.sub_url);
    if (!img || !sub)
        throw new Error("拿不到 WBI 钥匙");
    const out: TpaCand[] = [];
    const errs: string[] = [];
    for (const mid of mids.slice(0, 30)) {
        try {
            const q = wbiSign({ mid, ps: 30, pn: 1, order: "pubdate" }, img, sub, Math.floor(now / 1000));
            const j = await getJson(f, "https://api.bilibili.com/x/space/wbi/arc/search?" + q, { ...BILI_H, referer: `https://space.bilibili.com/${mid}/video` });
            if (j?.code && j.code !== 0)
                throw new Error("code " + j.code);
            for (const v of (Array.isArray(j?.data?.list?.vlist) ? j.data.list.vlist : []))
                out.push({ ...biliVideo({ ...v, mid }), bench: true });
        }
        catch (e: any) {
            errs.push(mid + "：" + (e?.message || e));
        }
    }
    if (errs.length && !out.length)
        throw new Error(errs.slice(0, 3).join("；"));
    return out;
}
export function ytChannelOf(url: string): {
    id?: string;
    handle?: string;
} | null {
    const s = String(url);
    const a = s.match(/youtube\.com\/channel\/(UC[\w-]{20,30})/);
    if (a)
        return { id: a[1] };
    const b = s.match(/youtube\.com\/@([\w.\-À-￿]{1,100})/);
    if (b)
        return { handle: "@" + b[1] };
    return null;
}
export async function srcYoutube(f: FetchFn, key: string, s: TpaSettings, now: number): Promise<TpaCand[]> {
    const API = "https://www.googleapis.com/youtube/v3/";
    const k = "&key=" + encodeURIComponent(key);
    const after = new Date(bjYesterdayStart(now)).toISOString();
    const ids = new Map<string, boolean>();
    for (const kw of s.keywords.slice(0, TPA_YT_MAX_KW)) {
        const j = await getJson(f, `${API}search?part=snippet&type=video&order=viewCount&maxResults=10&publishedAfter=${encodeURIComponent(after)}&q=${encodeURIComponent(kw)}${k}`);
        for (const it of j?.items || [])
            if (it?.id?.videoId && !ids.has(it.id.videoId))
                ids.set(String(it.id.videoId), false);
    }
    for (const a of s.accounts.filter((x) => x.platform === "youtube").slice(0, 30)) {
        const ch = ytChannelOf(a.url);
        if (!ch)
            continue;
        let cid = ch.id;
        if (!cid && ch.handle) {
            const j = await getJson(f, `${API}channels?part=id&forHandle=${encodeURIComponent(ch.handle)}${k}`);
            cid = j?.items?.[0]?.id;
        }
        if (!cid || !/^UC[\w-]+$/.test(cid))
            continue;
        const j = await getJson(f, `${API}playlistItems?part=contentDetails&maxResults=10&playlistId=UU${cid.slice(2)}${k}`);
        for (const it of j?.items || []) {
            const v = it?.contentDetails?.videoId;
            if (v)
                ids.set(String(v), true);
        }
    }
    if (!ids.size)
        return [];
    const out: TpaCand[] = [];
    const all = [...ids.keys()];
    for (let i = 0; i < all.length; i += 50) {
        const j = await getJson(f, `${API}videos?part=snippet,statistics&id=${all.slice(i, i + 50).map(encodeURIComponent).join(",")}${k}`);
        for (const v of j?.items || []) {
            const id = String(v?.id || "");
            if (!/^[\w-]{6,20}$/.test(id))
                continue;
            out.push({
                platform: "youtube", kind: "video", url: "https://www.youtube.com/watch?v=" + id, title: tpClean(v?.snippet?.title, 200),
                account: tpClean(v?.snippet?.channelTitle, 100) || null, account_url: v?.snippet?.channelId ? "https://www.youtube.com/channel/" + String(v.snippet.channelId).replace(/[^\w-]/g, "") : null,
                views: nn(v?.statistics?.viewCount), likes: nn(v?.statistics?.likeCount), comments: nn(v?.statistics?.commentCount),
                posted_at: Date.parse(v?.snippet?.publishedAt || "") || null, bench: ids.get(id) === true,
            });
        }
    }
    return out.filter((c) => c.title);
}
export function parsePeopleFeed(xml: string, channelName: string): TpaCand[] {
    const out: TpaCand[] = [];
    const entries = String(xml || "").split(/<entry[>\s]/).slice(1);
    for (const e of entries) {
        const id = (e.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1];
        if (!id || !/^[\w-]{6,20}$/.test(id))
            continue;
        const title = tpClean(unent((e.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || ""), 200);
        if (!title)
            continue;
        const published = (e.match(/<published>([^<]+)<\/published>/) || [])[1];
        const views = (e.match(/<media:statistics[^>]*\bviews="(\d+)"/) || [])[1];
        const author = unent((e.match(/<author>\s*<name>([\s\S]*?)<\/name>/) || [])[1] || "") || channelName;
        out.push({
            platform: "youtube", kind: "video", url: "https://www.youtube.com/watch?v=" + id, title,
            account: tpClean(author, 100) || null, account_url: null,
            views: nn(views), likes: null, comments: null, posted_at: published ? Date.parse(published) || null : null,
            bench: true, category: "influencer_take",
        });
    }
    return out;
}
export async function srcPeopleChannels(f: FetchFn, channels: TpaPeopleChannel[]): Promise<TpaCand[]> {
    const out: TpaCand[] = [];
    for (const ch of channels) {
        try {
            const xml = await getText(f, "https://www.youtube.com/feeds/videos.xml?channel_id=" + encodeURIComponent(ch.channelId));
            out.push(...parsePeopleFeed(xml, ch.name));
        }
        catch { }
    }
    return out;
}
export type TpaSourceRun = {
    n: number;
    kept: number;
    added: number;
    error?: string;
    skipped?: string;
};
export type TpaRun = {
    at: number;
    day: string;
    sources: Record<string, TpaSourceRun>;
    added: number;
};
export async function tpaFetchAll(db: D1Database, o: {
    fetch: FetchFn;
    now: number;
    youtubeKey?: string;
    settings?: TpaSettings;
}): Promise<TpaRun> {
    const s = o.settings || (await tpaSettings(db));
    const on = (p: string) => s.platforms.includes(p);
    const jobs: Array<[
        string,
        () => Promise<TpaCand[]>
    ]> = [];
    for (const [type, p] of Object.entries(ZHIWEI_TYPES))
        if (on(p))
            jobs.push(["zhiwei:" + type, () => srcZhiwei(o.fetch, type)]);
    jobs.push(["tophub", async () => (await srcTophub(o.fetch)).filter((c) => on(c.platform))]);
    if (on("douyin"))
        jobs.push(["douyin", () => srcDouyin(o.fetch)]);
    if (on("bilibili")) {
        jobs.push(["bilibili:popular", () => srcBiliPopular(o.fetch)], ["bilibili:ranking", () => srcBiliRanking(o.fetch)]);
        if (s.accounts.some((a) => a.platform === "bilibili"))
            jobs.push(["bilibili:accounts", () => srcBiliUsers(o.fetch, s.accounts, o.now)]);
    }
    const sources: Record<string, TpaSourceRun> = {};
    if (on("youtube")) {
        if (o.youtubeKey)
            jobs.push(["youtube", () => srcYoutube(o.fetch, o.youtubeKey!, s, o.now)]);
        else
            sources.youtube = { n: 0, kept: 0, added: 0, skipped: "没配 YOUTUBE_API_KEY，跳过" };
    }
    if (s.peopleChannels.length)
        jobs.push(["people", () => srcPeopleChannels(o.fetch, s.peopleChannels)]);
    const since = bjYesterdayStart(o.now);
    const results = await Promise.all(jobs.map(async ([name, run]) => {
        try {
            const got = await run();
            const kept = got.filter((c) => (c.bench ? c.posted_at != null && c.posted_at >= since : tpaMatch(c.title, s.keywords)));
            return { name, got, kept };
        }
        catch (e: any) {
            return { name, got: [] as TpaCand[], kept: [] as TpaCand[], error: tpClean(e?.message || e, 200) || "出错" };
        }
    }));
    let added = 0;
    for (const r of results) {
        let a = 0;
        try {
            a = await tpaInsert(db, r.kept, "worker", o.now);
        }
        catch (e: any) {
            (r as any).error = (r as any).error || "写库失败：" + tpClean(e?.message, 100);
        }
        added += a;
        sources[r.name] = { n: r.got.length, kept: r.kept.length, added: a, ...((r as any).error ? { error: (r as any).error } : {}) };
    }
    const run: TpaRun = { at: o.now, day: bjDay(o.now), sources, added };
    await cfgSet(db, "tp_auto_last", JSON.stringify(run)).catch(() => { });
    return run;
}
export const TPA_LLM_MODEL = "@cf/qwen/qwen3-30b-a3b-fp8";
export type TpaAi = {
    run: (model: string, input: any) => Promise<any>;
};
export type TpaScore = {
    fit: number;
    angle: number;
    heat: number;
    reason: string;
    why?: string;
    how?: string;
    cat?: TpaCategory;
};
const clamp = (n: unknown) => { const x = Math.round(Number(n)); return Number.isFinite(x) ? Math.max(0, Math.min(100, x)) : 0; };
export const tpaTotal = (s: Pick<TpaScore, "fit" | "angle" | "heat">) => Math.round(s.fit * 0.4 + s.angle * 0.3 + s.heat * 0.3);
export function tpaFallbackScore(c: Row, keywords: string[]): TpaScore {
    const t = String(c.title || "").toLowerCase();
    const hits = keywords.filter((k) => k && t.includes(k.toLowerCase())).length;
    const v = Number(c.views || 0);
    return {
        fit: Math.min(100, (keywords.length ? 30 : 50) + hits * 20 + (c.kind === "video" && !hits ? 20 : 0)),
        angle: c.kind === "video" ? 60 : 50,
        heat: clamp(v > 0 ? Math.log10(v + 1) * 12 : 20),
        reason: `测试模式（没接模型）：命中关键词 ${hits} 个`,
        why: v ? `数据：${v.toLocaleString("en-US")}` : "在热榜上",
        how: "（测试模式：等模型接上后由 AI 写「我们怎么拍」）",
        cat: tpaGuessCategory(String(c.title || "")),
    };
}
function llmJson(o: any): any {
    const raw = String(typeof o === "string" ? o : (o?.response ?? o?.choices?.[0]?.message?.content ?? o?.result?.response ?? "")).replace(/<think>[\s\S]*?(<\/think>|$)/g, "");
    if (typeof o?.response === "object" && o.response)
        return o.response;
    const a = raw.indexOf("["), b = raw.lastIndexOf("]");
    if (a < 0 || b <= a)
        return null;
    try {
        return JSON.parse(raw.slice(a, b + 1));
    }
    catch {
        return null;
    }
}
type Usage = {
    calls: number;
    neurons: number;
    fallback: number;
};
async function askAi(ai: TpaAi, system: string, user: string, u: Usage): Promise<any[] | null> {
    const T = await import("./boardTranslate");
    try {
        const o: any = await ai.run(TPA_LLM_MODEL, { messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: 4096, temperature: 0.2 });
        u.calls++;
        const us = o?.usage || {};
        const out = typeof o?.response === "string" ? o.response : JSON.stringify(o?.response ?? o?.choices?.[0]?.message?.content ?? "");
        u.neurons += ((Number(us.prompt_tokens) || T.estTokens(system + user)) * T.QWEN_IN_NEURONS_PER_M + (Number(us.completion_tokens) || T.estTokens(out)) * T.QWEN_OUT_NEURONS_PER_M) / 1e6;
        const j = llmJson(o);
        return Array.isArray(j) ? j : null;
    }
    catch (e: any) {
        console.error("[tp auto ai]", e?.message || e);
        return null;
    }
}
const candLine = (c: Row) => `${c.id}|${TPA_PLATFORM_NAMES[c.platform] || c.platform}|${c.kind === "video" ? "作品" : "热搜"}|${String(c.title).replace(/[|\n]/g, " ")}|${c.views ?? ""}${c.account ? "|" + String(c.account).replace(/[|\n]/g, " ") : ""}`;
export function tpaSimilar(a: string, b: string): boolean {
    const x = normTitle(a), y = normTitle(b);
    if (!x || !y)
        return false;
    if (x === y)
        return true;
    return Math.min(x.length, y.length) >= 8 && (x.includes(y) || y.includes(x));
}
export async function tpaCard(db: D1Database, c: Row, now: number, by?: {
    id: number | null;
    name: string;
}): Promise<{
    topicId: number;
} | {
    error: string;
}> {
    if (c.topic_id)
        return { error: `已经建成选题 #${c.topic_id}` };
    const bd = jparse(c.breakdown, {}) || {};
    const refs = c.url ? tpVideoRefs([{ url: c.url, platform: TPA_PLATFORM_NAMES[c.platform] || c.platform, account: c.account, title: c.title, posted_at: c.posted_at, views: c.views, likes: c.likes, breakdown: [bd.why ? "为什么火：" + bd.why : "", bd.how ? "我们怎么拍：" + bd.how : ""].filter(Boolean).join("\n") || null, source_ref_id: c.id }]) : [];
    const row: Record<string, any> = {
        title: tpClean(c.title, 120), source: c.url ? tpClean(c.url, 1000) : null, core: tpClean(bd.how, 200) || null,
        why_us: tpClean([c.reason, c.score != null ? `（自动打分 ${c.score}）` : ""].filter(Boolean).join(""), 300) || null,
        refs: Array.isArray(refs) && refs.length ? JSON.stringify(refs) : null, line: "ip", stage: "idea", priority: 0,
        created_by: by?.id ?? null, created_name: by?.name ? tpClean(by.name, 60) : "自动抓", created_at: now, updated_at: now, status: "active",
    };
    const cols = Object.keys(row);
    const r: any = await db.prepare(`INSERT INTO board_topics (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).bind(...cols.map((k) => row[k])).run();
    const tid = Number(r?.meta?.last_row_id || 0);
    const u: any = await db.prepare("UPDATE board_topic_cands SET topic_id = ?, status = 'carded' WHERE id = ? AND topic_id IS NULL").bind(tid, Number(c.id)).run();
    if (!Number(u?.meta?.changes || 0)) {
        await db.prepare("DELETE FROM board_topics WHERE id = ?").bind(tid).run();
        return { error: "这条刚被别人建成选题了" };
    }
    return { topicId: tid };
}
export async function tpaScoreAndCard(db: D1Database, o: {
    now: number;
    ai?: TpaAi | null;
    mail?: any;
    settings?: TpaSettings;
}): Promise<{
    scored: number;
    carded: number[];
    skipped: number;
    testMode: boolean;
}> {
    const s = o.settings || (await tpaSettings(db));
    const since = o.now - TPA_CAND_DAYS * DAY;
    const fresh = (((await db.prepare(`SELECT * FROM board_topic_cands WHERE status = 'new' AND fetched_at > ? ORDER BY fetched_at DESC LIMIT ${TPA_SCORE_MAX}`).bind(since).all()).results || []) as Row[]);
    const T = await import("./boardTranslate");
    let ai = o.ai && typeof o.ai.run === "function" ? o.ai : null;
    if (ai && (await T.neuronsUsedToday(db, o.now)) >= T.AI_DAILY_HARD_CAP)
        ai = null;
    const usage: Usage = { calls: 0, neurons: 0, fallback: 0 };
    const sys = "/no_think\n你是短视频选题编辑。我们是：" + (s.about || TPA_DEFAULTS.about) + "。领域关键词：" + (s.keywords.join("、") || "（没配）") + "。";
    if (fresh.length) {
        let got: any[] | null = null;
        if (ai)
            got = await askAi(ai, sys + "给每条候选打三项分（0–100 整数）：fit 适不适合我们拍、angle 这个角度能不能让老板用第一人称讲『我自己怎么用 / 普通人怎么办』（能讲第一人称给高分，纯转述新闻给低分）、heat 热度。"
                + "cat 选一个类别：ai_tool（AI 工具新品）/ model_news（大模型动态）/ ai_practice（AI 落地、一人公司怎么用）/ ai_money（用 AI 赚钱：副业、接单、靠 AI 做产品 / 开店 / 做服务赚到钱的真实案例）/ tech_event（科技大事）/ ai_security（AI 安全、漏洞、黑客攻击类）/ other。"
                + "r 一句理由（≤20 字）。只输出 JSON 数组，不要别的：[{\"id\":1,\"fit\":80,\"angle\":60,\"heat\":70,\"cat\":\"ai_tool\",\"r\":\"…\"}]", "候选（id|平台|类型|标题|数据|账号）：\n" + fresh.map(candLine).join("\n"), usage);
        const by = new Map<number, any>((got || []).filter((x) => x && Number.isInteger(Number(x.id))).map((x) => [Number(x.id), x]));
        const stmts: any[] = [];
        for (const c of fresh) {
            const g = by.get(Number(c.id));
            const cat: TpaCategory = (g && TPA_CATEGORIES.includes(g.cat)) ? g.cat : tpaGuessCategory(String(c.title || ""));
            const sc: TpaScore = g ? { fit: clamp(g.fit), angle: clamp(g.angle), heat: clamp(g.heat), reason: tpClean(g.r ?? g.reason, 100), cat } : tpaFallbackScore(c, s.keywords);
            if (!g)
                usage.fallback++;
            const bd = g ? null : JSON.stringify({ why: sc.why, how: sc.how });
            stmts.push(db.prepare("UPDATE board_topic_cands SET score = ?, score_fit = ?, score_angle = ?, score_heat = ?, reason = ?, breakdown = COALESCE(?, breakdown), category = COALESCE(category, ?), status = 'scored' WHERE id = ? AND status = 'new'")
                .bind(tpaTotal(sc), sc.fit, sc.angle, sc.heat, sc.reason || null, bd, sc.cat || cat, Number(c.id)));
        }
        for (let i = 0; i < stmts.length; i += 50)
            await db.batch(stmts.slice(i, i + 50));
    }
    const pool = (((await db.prepare("SELECT * FROM board_topic_cands WHERE status = 'scored' AND fetched_at > ? AND topic_id IS NULL ORDER BY score DESC, id LIMIT 200").bind(since).all()).results || []) as Row[]);
    const recent = (((await db.prepare("SELECT id, title, source FROM board_topics WHERE status = 'active' AND created_at > ? LIMIT 2000").bind(o.now - TPA_DUP_DAYS * DAY).all()).results || []) as Row[]);
    const pick: Row[] = [];
    const picked = new Set<number>();
    const deferred: Row[] = [];
    let skipped = 0;
    const catCount: Partial<Record<TpaCategory, number>> = {};
    const catOf = (c: Row): TpaCategory => (c.category && (TPA_CATEGORIES as readonly string[]).includes(c.category)) ? c.category as TpaCategory : "other";
    const dupWhy = (c: Row): string | null => {
        const dupT = recent.find((t) => (c.url && t.source === c.url) || tpaSimilar(t.title, c.title));
        const dupC = dupT ? null : pick.find((p) => tpaSimilar(p.title, c.title));
        return dupT ? `和选题 #${dupT.id} 重复` : dupC ? `和同批候选 #${dupC.id} 重复` : null;
    };
    const markSkip = async (c: Row, why: string) => {
        await db.prepare("UPDATE board_topic_cands SET status = 'skipped', reason = ? WHERE id = ?").bind(tpClean(why + (c.reason ? "；" + c.reason : ""), 300), Number(c.id)).run();
        skipped++;
    };
    const take = (c: Row, cat: TpaCategory) => { pick.push(c); picked.add(Number(c.id)); catCount[cat] = (catCount[cat] || 0) + 1; };
    for (const [cat, floor] of Object.entries(TPA_CATEGORY_FLOOR)) {
        for (const c of pool) {
            if (pick.length >= s.topN || (catCount[cat as TpaCategory] || 0) >= floor)
                break;
            if (picked.has(Number(c.id)) || catOf(c) !== cat)
                continue;
            const why = dupWhy(c);
            if (why) {
                await markSkip(c, why);
                continue;
            }
            take(c, cat as TpaCategory);
        }
    }
    for (const c of pool) {
        if (pick.length >= s.topN)
            break;
        if (picked.has(Number(c.id)))
            continue;
        const why = dupWhy(c);
        if (why) {
            await markSkip(c, why);
            continue;
        }
        const cat = catOf(c);
        const cap = TPA_CATEGORY_CAP[cat];
        if (cap != null && (catCount[cat] || 0) >= cap) {
            deferred.push(c);
            continue;
        }
        take(c, cat);
    }
    for (const c of deferred) {
        if (pick.length >= s.topN)
            break;
        if (picked.has(Number(c.id)))
            continue;
        const why = dupWhy(c);
        if (why) {
            await markSkip(c, why);
            continue;
        }
        take(c, catOf(c));
    }
    if (pick.length && ai) {
        const need = pick.filter((c) => !jparse(c.breakdown, null));
        if (need.length) {
            const got = await askAi(ai, sys + "下面每条是我们要拍的选题候选。why：它为什么火（≤40 字）；how：我们怎么拍（开头钩子 + 角度，≤80 字）。只输出 JSON 数组：[{\"id\":1,\"why\":\"…\",\"how\":\"…\"}]", need.map(candLine).join("\n"), usage);
            const by = new Map<number, any>((got || []).filter((x) => x && Number.isInteger(Number(x.id))).map((x) => [Number(x.id), x]));
            for (const c of need) {
                const g = by.get(Number(c.id));
                const bd = g ? { why: tpClean(g.why, 200), how: tpClean(g.how, 300) } : { why: "", how: "" };
                c.breakdown = JSON.stringify(bd);
                await db.prepare("UPDATE board_topic_cands SET breakdown = ? WHERE id = ?").bind(c.breakdown, Number(c.id)).run();
            }
        }
    }
    const carded: number[] = [];
    for (const c of pick) {
        const r = await tpaCard(db, c, o.now);
        if ("topicId" in r)
            carded.push(r.topicId);
    }
    if (usage.neurons > 0)
        await T.meterAiNeurons(db, usage.neurons, o.mail, o.now).catch((e: any) => console.error("[tp auto meter]", e?.message));
    const prev = jparse(await cfgGet(db, "tp_auto_usage"), {}) || {};
    await cfgSet(db, "tp_auto_usage", JSON.stringify({
        calls: Number(prev.calls || 0) + usage.calls, neurons: Math.round((Number(prev.neurons || 0) + usage.neurons) * 100) / 100,
        fallbackScored: Number(prev.fallbackScored || 0) + usage.fallback, last: { at: o.now, scored: fresh.length, carded: carded.length, skipped, testMode: !ai, calls: usage.calls, neurons: Math.round(usage.neurons * 100) / 100 },
    })).catch(() => { });
    return { scored: fresh.length, carded, skipped, testMode: !ai };
}
export async function tpaCron(env: any, db: D1Database, now: number, f: FetchFn = (u, i) => fetch(u, i)): Promise<string> {
    const s = await tpaSettings(db);
    if (!s.enabled)
        return "off";
    const day = bjDay(now), h = bjHour(now);
    if (h >= s.runHour && (await cfgGet(db, "tp_auto_fetch_day")) !== day) {
        await cfgSet(db, "tp_auto_fetch_day", day);
        const r = await tpaFetchAll(db, { fetch: f, now, youtubeKey: env?.YOUTUBE_API_KEY, settings: s });
        return "fetched " + r.added;
    }
    if (h >= s.runHour + 1 && (await cfgGet(db, "tp_auto_fetch_day")) === day && (await cfgGet(db, "tp_auto_score_day")) !== day) {
        await cfgSet(db, "tp_auto_score_day", day);
        const r = await tpaScoreAndCard(db, { now, ai: env?.AI, mail: env?.BOSS_MAIL, settings: s });
        return `scored ${r.scored} carded ${r.carded.length}`;
    }
    return "idle";
}
export async function tpaGet(db: D1Database, now: number, cands: boolean, hasYoutube: boolean): Promise<TpRes> {
    const body: any = {
        settings: await tpaSettings(db), last: jparse(await cfgGet(db, "tp_auto_last"), null), usage: jparse(await cfgGet(db, "tp_auto_usage"), null),
        platforms: TPA_PLATFORMS, platformNames: TPA_PLATFORM_NAMES, categoryNames: TPA_CATEGORY_NAMES, youtube: hasYoutube,
    };
    if (cands) {
        const r = await db.prepare("SELECT id, platform, kind, url, title, account, account_url, views, likes, comments, posted_at, fetched_at, src, score, score_fit, score_angle, score_heat, reason, breakdown, category, topic_id, status FROM board_topic_cands WHERE fetched_at > ? ORDER BY fetched_at DESC, id DESC LIMIT 300").bind(now - TPA_CAND_DAYS * DAY).all();
        body.cands = ((r.results || []) as Row[]).map((c) => ({ ...c, breakdown: jparse(c.breakdown, null) }));
    }
    return ok(body);
}
export async function tpaPost(db: D1Database, who: {
    memberId?: number | null;
    name?: string;
}, b: Row, o: {
    now: number;
    fetch: FetchFn;
    ai?: TpaAi | null;
    youtubeKey?: string;
    mail?: any;
}): Promise<TpRes> {
    const act = String(b?.action || "");
    if (act === "save") {
        const s = tpaCleanSettings(b?.settings || {}, await tpaSettings(db));
        if (typeof s === "string")
            return err(400, s);
        await cfgSet(db, "tp_auto", JSON.stringify(s));
        return ok({ ok: true, settings: s });
    }
    if (act === "card" || act === "skip") {
        const id = Number(b?.id);
        const c: any = Number.isInteger(id) && id > 0 ? await db.prepare("SELECT * FROM board_topic_cands WHERE id = ?").bind(id).first().catch(() => null) : null;
        if (!c)
            return err(404, "没有这条候选");
        if (act === "skip") {
            if (c.topic_id)
                return err(400, `已经建成选题 #${c.topic_id}`);
            await db.prepare("UPDATE board_topic_cands SET status = 'skipped' WHERE id = ? AND topic_id IS NULL").bind(id).run();
            return ok({ ok: true });
        }
        const r = await tpaCard(db, c, o.now, { id: who.memberId ?? null, name: String(who.name || "") });
        return "error" in r ? err(409, r.error) : ok({ ok: true, topicId: r.topicId });
    }
    if (act === "run") {
        const last = Number((await cfgGet(db, "tp_auto_run_at")) || 0);
        if (o.now - last < TPA_RUN_GAP_MS)
            return err(429, "10 分钟内只能手动抓一次");
        await cfgSet(db, "tp_auto_run_at", String(o.now));
        const f = await tpaFetchAll(db, { fetch: o.fetch, now: o.now, youtubeKey: o.youtubeKey });
        const s = await tpaScoreAndCard(db, { now: o.now, ai: o.ai, mail: o.mail });
        return ok({ ok: true, fetch: f, score: s });
    }
    return err(400, "action 只能是 save / card / skip / run");
}
