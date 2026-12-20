export const PLUGIN_R2_PREFIX = "board-plugins/";
export const PLUGIN_MAX_BYTES = 5 * 1024 * 1024;
export const PLUGIN_MAX_FILES = 200;
export const PLUGIN_MAX_DOCS = 5000;
export const PLUGIN_DOC_MAX_BYTES = 64 * 1024;
export const PLUGIN_MAX_DATA_BYTES = 20 * 1024 * 1024;
export const PLUGIN_KEEP_VERSIONS = 20;
export const PLUGIN_CALLS_PER_MIN = 120;
export const PLUGIN_TICKET_TTL_S = 600;
export const PLUGIN_EXT_TYPES: Record<string, string> = {
    html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8",
    json: "application/json; charset=utf-8", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
    webp: "image/webp", woff2: "font/woff2",
};
export function pluginFilePath(p: unknown): string | null {
    const s = String(p ?? "").replace(/^\/+/, "");
    if (!s || s.length > 120)
        return null;
    const segs = s.split("/");
    if (segs.length > 4 || segs.some((x) => !/^[A-Za-z0-9_-][A-Za-z0-9._-]{0,63}$/.test(x) || x.includes("..")))
        return null;
    const ext = (s.split(".").pop() || "").toLowerCase();
    return PLUGIN_EXT_TYPES[ext] && s.includes(".") ? s : null;
}
export const pluginFileType = (p: string): string => PLUGIN_EXT_TYPES[(p.split(".").pop() || "").toLowerCase()] || "application/octet-stream";
export const pluginR2Key = (pluginId: string, version: string, path: string) => `${PLUGIN_R2_PREFIX}${pluginId}/${version}/${path}`;
export const PLUGIN_PERMS = ["todos.read", "todos.write", "messages.send"] as const;
export type PluginPerm = (typeof PLUGIN_PERMS)[number];
const PERM_SET = new Set<string>(PLUGIN_PERMS);
const LATER_PERMS = new Set(["files.read", "ai.call", "network"]);
export const PLUGIN_PERM_LABEL: Record<PluginPerm, string> = {
    "todos.read": "读你的待办（插件能看到，也就能带出去）",
    "todos.write": "加 / 改你的待办",
    "messages.send": "以你的名义往你选的群发消息（会标「由插件发出」）",
};
export type I18nText = Record<string, string>;
export type ParamType = "number" | "string" | "date" | "boolean";
export type ActionParam = {
    name: string;
    type: ParamType;
    required?: boolean;
    summary?: I18nText;
};
export type Expr = string | number | boolean | null;
export type WhereSpec = {
    field: string;
    cmp: Cmp;
    value: Expr;
};
export type ActionDo = {
    op: "insert";
    coll: string;
    doc: Record<string, Expr>;
} | {
    op: "update";
    coll: string;
    id: Expr;
    set: Record<string, Expr>;
} | {
    op: "delete";
    coll: string;
    id: Expr;
} | {
    op: "get";
    coll: string;
    id: Expr;
} | {
    op: "query";
    coll: string;
    where?: WhereSpec[];
    agg?: {
        fn: AggFn;
        field?: string;
    };
    order?: {
        field: string;
        dir?: "asc" | "desc";
    };
    limit?: Expr;
};
export type PluginAction = {
    name: string;
    summary: I18nText;
    params: ActionParam[];
    mode: "readonly" | "write";
    do?: ActionDo;
    ask?: boolean;
    hidden?: boolean;
};
export const PLUGIN_CATEGORIES = ["finance", "tasks", "customers", "content", "calendar", "forms", "stats", "learning", "tools", "marketing", "team", "other"] as const;
export type PluginCategory = (typeof PLUGIN_CATEGORIES)[number];
export const PLUGIN_CATEGORY_ZH: Record<PluginCategory, string> = { finance: "记账", tasks: "任务", customers: "客户", content: "内容", calendar: "日程", forms: "表单", stats: "统计", learning: "学习", tools: "工具", marketing: "营销", team: "团队", other: "其它" };
export function pluginCategoryOf(m: {
    category?: unknown;
} | null | undefined): PluginCategory {
    const c = String(m?.category ?? "");
    return (PLUGIN_CATEGORIES as readonly string[]).includes(c) ? (c as PluginCategory) : "other";
}
export type PluginManifest = {
    id: string;
    version: string;
    name: I18nText;
    summary: I18nText;
    description?: I18nText;
    languages: string[];
    permissions: PluginPerm[];
    actions: PluginAction[];
    price: "free";
    category?: PluginCategory;
    native?: "mindmap" | "doc" | "diary" | "calendar" | "cover" | "script" | "mail" | "company" | "finance" | "duty" | "camera" | "sss_out";
    noRawData?: boolean;
};
const CMPS = ["eq", "neq", "gt", "gte", "lt", "lte", "prefix", "contains"] as const;
type Cmp = (typeof CMPS)[number];
const AGGS = ["count", "sum", "avg", "min", "max"] as const;
type AggFn = (typeof AGGS)[number];
const LANG_RE = /^[a-z]{2,3}(-[a-z]{2,4})?$/;
const SLUG_RE = /^[a-z][a-z0-9-]{2,39}$/;
export const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
const SEMVER_RE = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;
const ROW_FIELDS: Record<string, string> = { id: "id", created_at: "created_at", updated_at: "updated_at" };
export function semverGt(a: string, b: string): boolean {
    const x = SEMVER_RE.exec(a), y = SEMVER_RE.exec(b);
    if (!x || !y)
        return false;
    for (let i = 1; i <= 3; i++) {
        if (Number(x[i]) !== Number(y[i]))
            return Number(x[i]) > Number(y[i]);
    }
    return false;
}
function i18n(v: unknown, max: number, what: string, required = true): I18nText | string {
    if (v == null && !required)
        return {};
    if (!v || typeof v !== "object" || Array.isArray(v))
        return `${what} 要写成按语言的对象，例如 {"zh":"…","en":"…"}`;
    const out: I18nText = {};
    for (const [k, s] of Object.entries(v as any)) {
        if (!LANG_RE.test(k))
            return `${what} 的语言代码「${k}」不认识（例 zh / en / zh-hant）`;
        const t = String(s ?? "").replace(/[\r\n\t]+/g, " ").replace(/[<>]/g, "").trim();
        if (!t)
            continue;
        if (t.length > max)
            return `${what}（${k}）超过 ${max} 字`;
        out[k] = t;
    }
    if (required && !Object.keys(out).length)
        return `${what} 至少写一种语言`;
    return out;
}
export function pickText(t: I18nText | undefined, lang: string): string {
    if (!t)
        return "";
    const base = lang.split("-")[0];
    return t[lang] || t[base] || t.en || t.zh || Object.values(t)[0] || "";
}
function exprOk(v: unknown, params: Set<string>): string | null {
    if (v === null || typeof v === "number" || typeof v === "boolean")
        return Number.isFinite(v as any) || typeof v !== "number" ? null : "数字不对";
    if (typeof v !== "string")
        return "值只能是文字 / 数字 / true / false / null，或 \"$参数名\"";
    if (v.length > 500)
        return "固定值超过 500 字";
    if (v.startsWith("$")) {
        const n = v.slice(1);
        if (n === "now" || n === "today")
            return null;
        if (!params.has(n))
            return `引用了没声明的参数 ${v}`;
    }
    return null;
}
const isRowField = (f: string) => Object.hasOwn(ROW_FIELDS, f);
function fieldOk(f: unknown): f is string { return typeof f === "string" && (NAME_RE.test(f) || isRowField(f)); }
function validateDo(d: any, params: Set<string>, where: string): string | null {
    if (!d || typeof d !== "object")
        return `${where}：缺 do（这个动作对数据做什么）`;
    if (!["insert", "update", "delete", "get", "query"].includes(d.op))
        return `${where}：do.op 只能是 insert / update / delete / get / query`;
    if (typeof d.coll !== "string" || !NAME_RE.test(d.coll))
        return `${where}：do.coll（集合名）只用英文字母数字下划线，40 字内`;
    const obj = (o: any, label: string): string | null => {
        if (!o || typeof o !== "object" || Array.isArray(o))
            return `${where}：${label} 要是对象`;
        const ks = Object.keys(o);
        if (!ks.length || ks.length > 40)
            return `${where}：${label} 要有 1–40 个字段`;
        for (const k of ks) {
            if (!NAME_RE.test(k))
                return `${where}：字段名「${k}」只用英文字母数字下划线`;
            const e = exprOk(o[k], params);
            if (e)
                return `${where}：${k} ${e}`;
        }
        return null;
    };
    if (d.op === "insert")
        return obj(d.doc, "do.doc");
    if (d.op !== "query") {
        const e = exprOk(d.id, params);
        if (e || d.id == null)
            return `${where}：do.id ${e || "必填"}`;
    }
    if (d.op === "update")
        return obj(d.set, "do.set");
    if (d.op === "query") {
        if (d.where != null) {
            if (!Array.isArray(d.where) || d.where.length > 10)
                return `${where}：do.where 最多 10 条`;
            for (const w of d.where) {
                if (!fieldOk(w?.field))
                    return `${where}：筛选字段名不对`;
                if (!CMPS.includes(w?.cmp))
                    return `${where}：筛选只能用 ${CMPS.join(" / ")}`;
                const e = exprOk(w?.value, params);
                if (e)
                    return `${where}：筛选值 ${e}`;
            }
        }
        if (d.agg != null) {
            if (!AGGS.includes(d.agg?.fn))
                return `${where}：do.agg.fn 只能是 ${AGGS.join(" / ")}`;
            if (d.agg.fn !== "count" && !fieldOk(d.agg.field))
                return `${where}：do.agg 要写 field（对哪个字段求和 / 平均…）`;
        }
        if (d.order != null && (!fieldOk(d.order?.field) || (d.order.dir != null && !["asc", "desc"].includes(d.order.dir))))
            return `${where}：do.order 要写 field 和 asc / desc`;
        if (d.limit != null) {
            const e = exprOk(d.limit, params);
            if (e)
                return `${where}：do.limit ${e}`;
        }
    }
    return null;
}
export function inlineCodeProblem(path: string, html: string): string | null {
    const s = String(html || "");
    const how = "插件页只能加载单独的 .js 文件：把代码挪进比如 app.js，页面里写 <script src=\"app.js\"></script>，按钮事件在 app.js 里用 addEventListener 绑";
    if (/<script\b(?![^>]*\bsrc\s*=)[^>]*>\s*\S/i.test(s))
        return `${path} 里有写在页面上的 <script>…</script>，会被拦掉、不执行。${how}`;
    if (/<[a-z][^>]*\son[a-z]+\s*=/i.test(s))
        return `${path} 里有写在标签上的事件（onclick= 这种），会被拦掉、点了没反应。${how}`;
    if (/(href|src|action)\s*=\s*["']?\s*javascript:/i.test(s))
        return `${path} 里有 javascript: 链接，会被拦掉。${how}`;
    return null;
}
export function navigationProblem(path: string, text: string): string | null {
    const s = String(text || "");
    const why = "插件页不能跳到别的网址、开新窗口、或者链接到外面（会把打开的人的网络地址带出去）。要给外部链接请写成文字让人自己复制";
    const rules: Array<[
        RegExp,
        string
    ]> = [
        [/\blocation\s*(\.\s*(href|assign|replace)\b|\[|=(?!=))/, "location"],
        [/\b(window|self|top|parent|globalThis)\s*\.\s*open\s*\(/, "window.open"],
        [/\b(top|parent)\s*\.\s*location\b/, "top.location"],
        [/\bdocument\s*\.\s*domain\b/, "document.domain"],
        [/target\s*=\s*["']?\s*_(top|blank|parent)\b/i, "target=_top / _blank"],
        [/<meta[^>]+http-equiv\s*=\s*["']?\s*refresh/i, "meta refresh"],
        [/\b(href|action|formaction)\s*=\s*["']?\s*(https?:)?\/\//i, "外部链接"],
    ];
    for (const [re, what] of rules)
        if (re.test(s))
            return `${path} 里有「${what}」。${why}`;
    return null;
}
export function validateManifest(raw: unknown): {
    ok: true;
    manifest: PluginManifest;
} | {
    ok: false;
    error: string;
} {
    let m: any = raw;
    if (typeof raw === "string") {
        try {
            m = JSON.parse(raw);
        }
        catch {
            return { ok: false, error: "plugin.json 不是合法 JSON" };
        }
    }
    if (!m || typeof m !== "object" || Array.isArray(m))
        return { ok: false, error: "plugin.json 要是一个对象" };
    const bad = (error: string) => ({ ok: false as const, error });
    if (typeof m.id !== "string" || !SLUG_RE.test(m.id))
        return bad("id：小写英文字母开头，只用小写字母、数字、横杠，3–40 字");
    if (m.id.startsWith("official-"))
        return bad("id 不能以 official- 开头（留给官方插件）");
    if (typeof m.version !== "string" || !SEMVER_RE.test(m.version))
        return bad("version 写成 1.0.0 这种三段数字");
    const name = i18n(m.name, 40, "name");
    if (typeof name === "string")
        return bad(name);
    const summary = i18n(m.summary, 120, "summary");
    if (typeof summary === "string")
        return bad(summary);
    const description = i18n(m.description, 2000, "description", false);
    if (typeof description === "string")
        return bad(description);
    const languages = Array.isArray(m.languages) ? m.languages.map(String) : [];
    if (!languages.length || languages.length > 40 || languages.some((l: string) => !LANG_RE.test(l)))
        return bad("languages：插件界面支持的语言列表，例 [\"zh\",\"en\"]");
    const perms = m.permissions == null ? [] : m.permissions;
    if (!Array.isArray(perms))
        return bad("permissions 要是数组");
    for (const p of perms) {
        if (LATER_PERMS.has(p))
            return bad(`权限 ${p} 第一期还不开放，先去掉`);
        if (!PERM_SET.has(p))
            return bad(`权限 ${p} 不认识；第一期能申请的只有 ${PLUGIN_PERMS.join(" / ")}`);
    }
    if (m.network != null && !(Array.isArray(m.network) && m.network.length === 0))
        return bad("network（连外部网址）第一期还不开放，先去掉");
    if (m.price != null && m.price !== "free")
        return bad("price：第一期只有免费（写 \"free\" 或不写）");
    if (m.category != null && !(PLUGIN_CATEGORIES as readonly string[]).includes(String(m.category)))
        return bad(`category 只能是 ${PLUGIN_CATEGORIES.join(" / ")}（${PLUGIN_CATEGORIES.map((c) => PLUGIN_CATEGORY_ZH[c]).join(" / ")}），不写 = other`);
    const acts = m.actions == null ? [] : m.actions;
    if (!Array.isArray(acts) || acts.length > 30)
        return bad("actions 要是数组，最多 30 个");
    const actions: PluginAction[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < acts.length; i++) {
        const a = acts[i], at = `actions[${i}]`;
        if (typeof a?.name !== "string" || !/^[a-z][a-z0-9_]{1,39}$/.test(a.name))
            return bad(`${at}.name：小写英文开头，字母数字下划线`);
        if (seen.has(a.name))
            return bad(`动作 ${a.name} 重名`);
        seen.add(a.name);
        const sm = i18n(a.summary, 200, `${at}.summary`);
        if (typeof sm === "string")
            return bad(sm);
        if (!["readonly", "write"].includes(a.mode))
            return bad(`${at}.mode 只能是 readonly 或 write`);
        const ps = a.params == null ? [] : a.params;
        if (!Array.isArray(ps) || ps.length > 12)
            return bad(`${at}.params 最多 12 个`);
        const params: ActionParam[] = [];
        const pnames = new Set<string>();
        for (const p of ps) {
            if (typeof p?.name !== "string" || !NAME_RE.test(p.name) || p.name === "now" || p.name === "today")
                return bad(`${at} 的参数名不对（英文字母数字下划线，不能叫 now / today）`);
            if (pnames.has(p.name))
                return bad(`${at} 参数 ${p.name} 重名`);
            if (!["number", "string", "date", "boolean"].includes(p.type))
                return bad(`${at} 参数 ${p.name} 的 type 只能是 number / string / date / boolean`);
            const ps2 = i18n(p.summary, 200, `${at} 参数 ${p.name} 的 summary`, false);
            if (typeof ps2 === "string")
                return bad(ps2);
            pnames.add(p.name);
            params.push({ name: p.name, type: p.type, required: p.required === true, summary: ps2 });
        }
        const de = validateDo(a.do, pnames, at);
        if (de)
            return bad(de);
        if (a.mode === "readonly" && !["get", "query"].includes(a.do.op))
            return bad(`${at} 声明 readonly，但 do.op 是 ${a.do.op}（会改数据）—— 改成 write`);
        if (a.mode === "write" && ["get", "query"].includes(a.do.op))
            return bad(`${at} 只是读数据，mode 写 readonly`);
        actions.push({ name: a.name, summary: sm, params, mode: a.mode, do: a.do });
    }
    return { ok: true, manifest: { id: m.id, version: m.version, name, summary, ...(Object.keys(description).length ? { description } : {}), languages, permissions: [...new Set(perms)] as PluginPerm[], actions, price: "free", category: pluginCategoryOf(m) } };
}
export function newPermsOf(m: PluginManifest, granted: string[]): PluginPerm[] {
    const g = new Set(granted);
    return m.permissions.filter((p) => !g.has(p));
}
export const OFFICIAL_PLUGINS: Array<{
    id: string;
    name: string;
    icon: string;
    freeOk: boolean;
}> = [
    { id: "official-html", name: "HTML", icon: "file-text", freeOk: false },
];
export type PluginTicket = {
    ws: number;
    install: number;
    plugin: string;
    version: string;
    member: number;
    exp: number;
};
const b64u = (u8: Uint8Array) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (ch) => ch.charCodeAt(0));
async function hmac(secret: string, msg: string): Promise<Uint8Array> {
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("plg|" + msg)));
}
export async function signPluginTicket(secret: string, t: Omit<PluginTicket, "exp">, now = Date.now()): Promise<string> {
    if (!secret)
        throw new Error("no ticket secret");
    const body: PluginTicket = { ...t, exp: Math.floor(now / 1000) + PLUGIN_TICKET_TTL_S };
    const p = b64u(new TextEncoder().encode(JSON.stringify([body.ws, body.install, body.plugin, body.version, body.member, body.exp])));
    return `pt1.${p}.${b64u(await hmac(secret, p))}`;
}
export async function verifyPluginTicket(secret: string, tok: string, now = Date.now(), graceS = 0): Promise<PluginTicket | null> {
    const m = /^pt1\.([A-Za-z0-9_-]{8,400})\.([A-Za-z0-9_-]{43})$/.exec(String(tok || ""));
    if (!m || !secret)
        return null;
    const want = b64u(await hmac(secret, m[1]));
    let diff = want.length ^ m[2].length;
    for (let i = 0; i < want.length; i++)
        diff |= want.charCodeAt(i) ^ m[2].charCodeAt(i);
    if (diff)
        return null;
    let a: any;
    try {
        a = JSON.parse(new TextDecoder().decode(unb64u(m[1])));
    }
    catch {
        return null;
    }
    if (!Array.isArray(a) || a.length !== 6)
        return null;
    const [ws, install, plugin, version, member, exp] = a;
    const nowS = Math.floor(now / 1000);
    if (!Number.isInteger(ws) || ws < 0 || !Number.isInteger(install) || install < 0 || !Number.isInteger(member) || member <= 0)
        return null;
    if (typeof plugin !== "string" || !/^(p_[a-z0-9]{12}|official-[a-z0-9-]{2,30})$/.test(plugin) || typeof version !== "string" || !SEMVER_RE.test(version))
        return null;
    if (!Number.isInteger(exp) || exp < nowS - Math.max(0, graceS) || exp > nowS + PLUGIN_TICKET_TTL_S + 60)
        return null;
    return { ws, install, plugin, version, member, exp };
}
export const newPluginId = () => "p_" + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
export const BRIDGE_OPS: Record<string, PluginPerm | null> = {
    "data.insert": null, "data.update": null, "data.delete": null, "data.get": null, "data.query": null,
    "me": null, "action": null,
    "data.shared.list": null, "data.shared.get": null, "data.shared.update": null,
    "share.set": null, "share.revoke": null, "share.list": null, "share.targets": null,
    "log.error": null,
    "todos.read": "todos.read", "todos.write": "todos.write", "messages.send": "messages.send",
};
export function opAllowed(op: string, manifestPerms: string[], granted: string[]): {
    ok: true;
} | {
    ok: false;
    error: string;
} {
    if (!Object.prototype.hasOwnProperty.call(BRIDGE_OPS, op))
        return { ok: false, error: "不支持的操作" };
    const need = BRIDGE_OPS[op];
    if (!need)
        return { ok: true };
    if (!manifestPerms.includes(need) || !granted.includes(need))
        return { ok: false, error: `没有「${need}」权限（主人装插件时没勾）` };
    return { ok: true };
}
export const SELF_DATA_READ_PERMS: readonly string[] = ["data.get", "data.query"];
export function defaultTicked(perm: string, official: boolean): boolean {
    if (official)
        return true;
    return SELF_DATA_READ_PERMS.includes(perm);
}
export function defaultGrantOf(perms: readonly string[], official: boolean): string[] {
    return perms.filter((p) => defaultTicked(p, official));
}
export function missingPermsOf(m: PluginManifest, granted: unknown): PluginPerm[] {
    const g = new Set(Array.isArray(granted) ? granted.map(String) : []);
    return m.permissions.filter((p) => !g.has(p));
}
export function grantFrom(m: PluginManifest, want: unknown): PluginPerm[] {
    const w = new Set(Array.isArray(want) ? want.map(String) : []);
    return m.permissions.filter((p) => w.has(p));
}
type Db = D1Database;
export type DataOpIn = {
    op: "insert";
    coll: string;
    doc: Record<string, unknown>;
    id?: string;
} | {
    op: "update";
    coll: string;
    id: string;
    set: Record<string, unknown>;
} | {
    op: "delete";
    coll: string;
    id: string;
} | {
    op: "get";
    coll: string;
    id: string;
} | {
    op: "query";
    coll: string;
    where?: Array<{
        field: string;
        cmp: string;
        value: unknown;
    }>;
    agg?: {
        fn: string;
        field?: string;
    };
    order?: {
        field: string;
        dir?: string;
    };
    limit?: number;
};
export class PluginError extends Error {
    constructor(msg: string, public status = 400) { super(msg); }
}
export type DataScope = {
    install: number;
    owner: number;
    actor?: number;
    resp?: number | null;
    delegate?: boolean;
    onlyBy?: number | null;
};
export const PLUGIN_MEMBER_MAX_DOCS = 2000;
export const PLUGIN_MEMBER_MAX_BYTES = 8 * 1024 * 1024;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const newDocId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
const RESERVED = new Set(["edited_by"]);
function cleanDoc(d: unknown): Record<string, unknown> {
    if (!d || typeof d !== "object" || Array.isArray(d))
        throw new PluginError("doc 要是对象");
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(d as any)) {
        if (!NAME_RE.test(k))
            throw new PluginError(`字段名「${k}」只用英文字母数字下划线`);
        if (isRowField(k) || RESERVED.has(k))
            throw new PluginError(`字段名 ${k} 是保留的`);
        out[k] = v;
    }
    return out;
}
function sizeOk(doc: Record<string, unknown>): {
    s: string;
    n: number;
} {
    const s = JSON.stringify(doc);
    const n = new TextEncoder().encode(s).length;
    if (n > PLUGIN_DOC_MAX_BYTES)
        throw new PluginError("一条数据超过 64KB，大的内容请存成文件", 413);
    return { s, n };
}
const FULL = `这个插件的数据存满了（最多 ${PLUGIN_MAX_DOCS} 条、${PLUGIN_MAX_DATA_BYTES / 1024 / 1024}MB），先删掉一些`;
const MEMBER_FULL = `你在这个插件里的数据存满了（每人最多 ${PLUGIN_MEMBER_MAX_DOCS} 条、${PLUGIN_MEMBER_MAX_BYTES / 1024 / 1024}MB），先删掉一些`;
const rowOut = (r: any) => (r ? { id: String(r.id), ...(() => { try {
        return JSON.parse(r.doc);
    }
    catch {
        return {};
    } })(), created_at: Number(r.created_at), updated_at: Number(r.updated_at) } : null);
const chg = (r: any) => Number(r?.meta?.changes || 0);
async function withEditors(db: Db, owner: number, rows: any[]): Promise<any[]> {
    const ids = [...new Set(rows.map((r) => Number(r?.last_editor || 0)).filter((x) => x > 0 && x !== owner))];
    const names = ids.length ? await memberNames(db, ids) : new Map<number, string>();
    return rows.map((r) => { const o: any = rowOut(r); if (o && r.last_editor && Number(r.last_editor) !== owner)
        o.edited_by = names.get(Number(r.last_editor)) || "—"; return o; });
}
function scopeOk(s: DataScope): {
    install: number;
    owner: number;
    actor: number;
    onlyBy: number | null;
} {
    if (!s || !Number.isInteger(s.install) || s.install <= 0)
        throw new PluginError("预览模式不存数据，装上以后再试", 409);
    if (!Number.isInteger(s.owner) || s.owner <= 0)
        throw new PluginError("没认出是谁的数据", 401);
    const actor = s.actor == null ? s.owner : Number(s.actor);
    if (!Number.isInteger(actor) || actor <= 0)
        throw new PluginError("没认出是谁的数据", 401);
    const onlyBy = s.onlyBy == null ? null : Number(s.onlyBy);
    if (onlyBy != null && (!Number.isInteger(onlyBy) || onlyBy <= 0))
        throw new PluginError("没认出是谁的数据", 401);
    return { install: s.install, owner: s.owner, actor, onlyBy };
}
const BY_SQL = " AND (? IS NULL OR by_member = ?)";
export async function runDataOp(db: Db, scope: DataScope, q: DataOpIn, now = Date.now(), dbFull?: () => Promise<string | null>): Promise<unknown> {
    const { install: installId, owner, actor, onlyBy } = scopeOk(scope);
    if (typeof q?.coll !== "string" || !NAME_RE.test(q.coll))
        throw new PluginError("集合名只用英文字母数字下划线，40 字内");
    if (q.op === "insert") {
        const id = q.id == null ? newDocId() : String(q.id);
        if (!ID_RE.test(id))
            throw new PluginError("id 只用字母数字 _ -，64 字内");
        const { s, n } = sizeOk(cleanDoc(q.doc));
        const full = dbFull ? await dbFull() : null;
        if (full)
            throw new PluginError(full, 507);
        const resp = scope.resp == null ? null : Number(scope.resp);
        await db.prepare("INSERT OR IGNORE INTO ws_plugin_usage (install_id, member, docs, bytes) VALUES (?, ?, 0, 0)").bind(installId, owner).run();
        const res = await db.batch([
            db.prepare("UPDATE ws_plugin_usage SET docs = docs + 1, bytes = bytes + ? WHERE install_id = ? AND member = ? AND docs < ? AND bytes + ? <= ?").bind(n, installId, owner, PLUGIN_MEMBER_MAX_DOCS, n, PLUGIN_MEMBER_MAX_BYTES),
            db.prepare("UPDATE ws_plugin_installs SET docs = docs + 1, bytes = bytes + ? WHERE id = ? AND docs < ? AND bytes + ? <= ? AND changes() = 1").bind(n, installId, PLUGIN_MAX_DOCS, n, PLUGIN_MAX_DATA_BYTES),
            db.prepare("INSERT INTO ws_plugin_data (install_id, owner_member, coll, id, doc, created_at, updated_at, last_editor, resp_member, by_member) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1 ON CONFLICT(install_id, owner_member, coll, id) DO NOTHING")
                .bind(installId, owner, q.coll, id, s, now, now, actor === owner ? null : actor, resp, actor),
        ]);
        const tookM = chg(res[0]), tookI = chg(res[1]), wrote = chg(res[2]);
        if (tookM && !wrote)
            await db.prepare("UPDATE ws_plugin_usage SET docs = MAX(0, docs - 1), bytes = MAX(0, bytes - ?) WHERE install_id = ? AND member = ?").bind(n, installId, owner).run();
        if (tookI && !wrote)
            await db.prepare("UPDATE ws_plugin_installs SET docs = MAX(0, docs - 1), bytes = MAX(0, bytes - ?) WHERE id = ?").bind(n, installId).run();
        if (!tookM)
            throw new PluginError(MEMBER_FULL, 413);
        if (!tookI)
            throw new PluginError(FULL, 413);
        if (!wrote)
            throw new PluginError("这个 id 已经有了（要改用 update）", 409);
        return { id };
    }
    const id = String((q as any).id ?? "");
    if (q.op !== "query" && !ID_RE.test(id))
        throw new PluginError("id 不对");
    if (q.op === "get") {
        const r = await db.prepare("SELECT id, doc, created_at, updated_at, last_editor FROM ws_plugin_data WHERE install_id = ? AND owner_member = ? AND coll = ? AND id = ? AND frozen_at IS NULL" + BY_SQL).bind(installId, owner, q.coll, id, onlyBy, onlyBy).first();
        return r ? (await withEditors(db, owner, [r]))[0] : null;
    }
    if (q.op === "update") {
        const cur: any = await db.prepare("SELECT doc FROM ws_plugin_data WHERE install_id = ? AND owner_member = ? AND coll = ? AND id = ? AND frozen_at IS NULL" + BY_SQL).bind(installId, owner, q.coll, id, onlyBy, onlyBy).first();
        if (!cur)
            throw new PluginError("没有这条数据", 404);
        let base: any = {};
        try {
            base = JSON.parse(cur.doc);
        }
        catch { }
        const { s, n } = sizeOk({ ...base, ...cleanDoc(q.set) });
        const delta = n - new TextEncoder().encode(String(cur.doc)).length;
        if (delta > 0) {
            const full = dbFull ? await dbFull() : null;
            if (full)
                throw new PluginError(full, 507);
        }
        await db.prepare("INSERT OR IGNORE INTO ws_plugin_usage (install_id, member, docs, bytes) VALUES (?, ?, 0, 0)").bind(installId, owner).run();
        const res = await db.batch([
            db.prepare("UPDATE ws_plugin_usage SET bytes = MAX(0, bytes + ?) WHERE install_id = ? AND member = ? AND (? <= 0 OR bytes + ? <= ?)").bind(delta, installId, owner, delta, delta, PLUGIN_MEMBER_MAX_BYTES),
            db.prepare("UPDATE ws_plugin_installs SET bytes = MAX(0, bytes + ?) WHERE id = ? AND (? <= 0 OR bytes + ? <= ?) AND changes() = 1").bind(delta, installId, delta, delta, PLUGIN_MAX_DATA_BYTES),
            db.prepare("UPDATE ws_plugin_data SET doc = ?, updated_at = ?, last_editor = ? WHERE install_id = ? AND owner_member = ? AND coll = ? AND id = ? AND doc = ? AND frozen_at IS NULL AND changes() = 1")
                .bind(s, now, actor === owner ? null : actor, installId, owner, q.coll, id, cur.doc),
        ]);
        const tookM = chg(res[0]), tookI = chg(res[1]), wrote = chg(res[2]);
        if (tookM && !wrote)
            await db.prepare("UPDATE ws_plugin_usage SET bytes = MAX(0, bytes - ?) WHERE install_id = ? AND member = ?").bind(delta, installId, owner).run();
        if (tookI && !wrote)
            await db.prepare("UPDATE ws_plugin_installs SET bytes = MAX(0, bytes - ?) WHERE id = ?").bind(delta, installId).run();
        if (!tookM)
            throw new PluginError(MEMBER_FULL, 413);
        if (!tookI)
            throw new PluginError(FULL, 413);
        if (!wrote)
            throw new PluginError("这条数据刚被改过，再试一次", 409);
        return { id };
    }
    if (q.op === "delete") {
        if (actor !== owner && scope.delegate !== true)
            throw new PluginError("共享来的数据不能删", 403);
        const r: any = await db.prepare("DELETE FROM ws_plugin_data WHERE install_id = ? AND owner_member = ? AND coll = ? AND id = ? AND frozen_at IS NULL" + BY_SQL + " RETURNING length(CAST(doc AS BLOB)) AS b").bind(installId, owner, q.coll, id, onlyBy, onlyBy).first();
        if (!r)
            return { deleted: 0 };
        const b = Number(r.b || 0);
        await db.batch([
            db.prepare("UPDATE ws_plugin_installs SET docs = MAX(0, docs - 1), bytes = MAX(0, bytes - ?) WHERE id = ?").bind(b, installId),
            db.prepare("UPDATE ws_plugin_usage SET docs = MAX(0, docs - 1), bytes = MAX(0, bytes - ?) WHERE install_id = ? AND member = ?").bind(b, installId, owner),
            db.prepare("UPDATE ws_plugin_shares SET revoked_at = ? WHERE install_id = ? AND owner_member = ? AND coll = ? AND doc_id = ? AND revoked_at IS NULL").bind(now, installId, owner, q.coll, id),
        ]);
        return { deleted: 1 };
    }
    if (q.op === "query")
        return runQuery(db, installId, owner, q, onlyBy);
    throw new PluginError("不支持的操作");
}
const fieldSql = (f: string): {
    sql: string;
    bind: unknown[];
} => (isRowField(f) ? { sql: ROW_FIELDS[f], bind: [] } : { sql: "json_extract(doc, ?)", bind: ["$." + f] });
async function runQuery(db: Db, installId: number, owner: number, q: Extract<DataOpIn, {
    op: "query";
}>, onlyBy: number | null = null): Promise<unknown> {
    const binds: unknown[] = [];
    const conds: string[] = [];
    for (const w of q.where || []) {
        if (!fieldOk(w?.field))
            throw new PluginError("筛选字段名不对");
        const cmp = String(w.cmp);
        const f = fieldSql(w.field);
        const v = w.value;
        if (v !== null && !["string", "number", "boolean"].includes(typeof v))
            throw new PluginError("筛选值只能是文字 / 数字 / true / false");
        const vv = typeof v === "boolean" ? (v ? 1 : 0) : v;
        const map: Record<string, string> = { eq: "=", neq: "!=", gt: ">", gte: ">=", lt: "<", lte: "<=" };
        if (map[cmp]) {
            conds.push(`${f.sql} ${map[cmp]} ?`);
            binds.push(...f.bind, vv);
        }
        else if (cmp === "prefix") {
            conds.push(`${f.sql} LIKE ? ESCAPE '\\'`);
            binds.push(...f.bind, String(vv ?? "").replace(/[\\%_]/g, (x) => "\\" + x) + "%");
        }
        else if (cmp === "contains") {
            conds.push(`instr(${f.sql}, ?) > 0`);
            binds.push(...f.bind, String(vv ?? ""));
        }
        else
            throw new PluginError(`筛选只能用 ${CMPS.join(" / ")}`);
    }
    if ((q.where || []).length > 10)
        throw new PluginError("筛选最多 10 条");
    const inner = "SELECT id, doc, created_at, updated_at, last_editor FROM ws_plugin_data WHERE install_id = ? AND owner_member = ? AND coll = ? AND frozen_at IS NULL" + BY_SQL + " ORDER BY updated_at DESC LIMIT " + PLUGIN_MAX_DOCS;
    const where = conds.length ? " WHERE " + conds.join(" AND ") : "";
    if (q.agg) {
        const fn = String(q.agg.fn);
        if (!AGGS.includes(fn as AggFn))
            throw new PluginError(`统计只能用 ${AGGS.join(" / ")}`);
        let expr = "count(*)", eb: unknown[] = [];
        if (fn !== "count") {
            if (!fieldOk(q.agg.field))
                throw new PluginError("统计要写 field");
            const f = fieldSql(q.agg.field!);
            expr = `${fn}(${f.sql})`;
            eb = f.bind;
        }
        const r: any = await db.prepare(`SELECT ${expr} AS v FROM (${inner})${where}`).bind(...eb, installId, owner, q.coll, onlyBy, onlyBy, ...binds).first();
        return { [fn]: r?.v == null ? (fn === "count" ? 0 : null) : Number(r.v) };
    }
    let order = " ORDER BY updated_at DESC", ob: unknown[] = [];
    if (q.order) {
        if (!fieldOk(q.order.field))
            throw new PluginError("排序字段名不对");
        const f = fieldSql(q.order.field);
        order = ` ORDER BY ${f.sql} ${q.order.dir === "asc" ? "ASC" : "DESC"}`;
        ob = f.bind;
    }
    const lim = Math.max(1, Math.min(200, Math.floor(Number(q.limit) || 50)));
    const rs = await db.prepare(`SELECT id, doc, created_at, updated_at, last_editor FROM (${inner})${where}${order} LIMIT ${lim}`).bind(installId, owner, q.coll, onlyBy, onlyBy, ...binds, ...ob).all();
    return { items: await withEditors(db, owner, (rs as any).results || []) };
}
export type PlgMember = {
    id: number;
    name: string;
    kind: string;
    status: string;
    resp: number | null;
    pluginsOk: boolean;
};
const asMember = (r: any): PlgMember | null => (r ? { id: Number(r.id), name: String(r.name || ""), kind: String(r.kind || ""), status: String(r.status || ""), resp: r.resp_member == null ? null : Number(r.resp_member), pluginsOk: Number(r.plugins_ok || 0) === 1 } : null);
export async function memberOf(db: Db, id: unknown): Promise<PlgMember | null> {
    const n = Number(id);
    if (!Number.isInteger(n) || n <= 0)
        return null;
    return asMember(await db.prepare("SELECT id, name, kind, status, resp_member, plugins_ok FROM board_members WHERE id = ?").bind(n).first());
}
export async function memberNames(db: Db, ids: number[]): Promise<Map<number, string>> {
    const out = new Map<number, string>();
    const xs = [...new Set(ids.filter((x) => Number.isInteger(x) && x > 0))].slice(0, 200);
    if (!xs.length)
        return out;
    const rs = ((await db.prepare(`SELECT id, name FROM board_members WHERE id IN (${xs.map(() => "?").join(",")})`).bind(...xs).all()) as any).results || [];
    for (const r of rs)
        out.set(Number(r.id), String(r.name || ""));
    return out;
}
export async function ownerMemberId(db: Db): Promise<number> {
    const r: any = await db.prepare("SELECT id FROM board_members WHERE kind = 'boss' ORDER BY id LIMIT 1").first();
    return Number(r?.id || 0);
}
export function isIndependentUser(who: {
    kind?: unknown;
} | null | undefined, ws: number): boolean {
    return !!who && Number(ws || 0) === 0 && who.kind === "manager";
}
export const HUMAN_KINDS: readonly string[] = ["boss", "manager", "client", "甲方", "staff"];
export const isHumanKind = (kind: unknown) => HUMAN_KINDS.includes(String(kind ?? ""));
export const HQ_AI_STAFF_IDS: readonly number[] = [9, 12, 14, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 54, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 70, 71, 83, 84, 86, 87, 90, 92, 94, 107];
export function shownAsAi(m: {
    id?: unknown;
    kind?: unknown;
} | null | undefined, ws: number): boolean {
    if (!m)
        return false;
    if (!Number(ws || 0) && m.kind === "staff" && HQ_AI_STAFF_IDS.includes(Number(m.id)))
        return true;
    return !isHumanKind(m.kind);
}
export const isAiKind = (kind: unknown) => kind === "dev";
export async function respOf(db: Db, m: PlgMember | null): Promise<number> {
    if (!m)
        return 0;
    if (!isAiKind(m.kind))
        return m.id;
    return m.resp && m.resp > 0 ? m.resp : await ownerMemberId(db);
}
export type ActingSpace = {
    owner: number;
    actor: number;
    resp: number | null;
    delegate: boolean;
    onlyBy: number | null;
    full: boolean;
};
export const RESP_GONE = "你的负责人现在不在用，插件数据暂时不能读写；请工作台主人在你的资料页换一个负责人";
export async function actingSpace(db: Db, who: {
    memberId?: unknown;
    kind?: unknown;
} | null | undefined): Promise<ActingSpace> {
    const me = Number(who?.memberId);
    if (!Number.isInteger(me) || me <= 0)
        throw new PluginError("没认出是谁的数据", 401);
    if (!isAiKind(who?.kind))
        return { owner: me, actor: me, resp: null, delegate: false, onlyBy: null, full: true };
    const ai = await memberOf(db, me);
    if (!ai || ai.status !== "active" || !isAiKind(ai.kind))
        throw new PluginError("没认出是谁的数据", 401);
    const rm = await memberOf(db, await respOf(db, ai));
    if (!rm || rm.status !== "active" || isAiKind(rm.kind) || rm.kind === "legacy")
        throw new PluginError(RESP_GONE, 403);
    const full = await respConsented(db, ai.id, rm);
    return { owner: rm.id, actor: me, resp: rm.id, delegate: true, onlyBy: full ? null : me, full };
}
async function respConsented(db: Db, aiId: number, rm: PlgMember): Promise<boolean> {
    let by: number | null;
    try {
        const r: any = await db.prepare("SELECT resp_by FROM board_members WHERE id = ?").bind(aiId).first();
        by = r?.resp_by == null ? null : Number(r.resp_by);
    }
    catch {
        return false;
    }
    if (by != null)
        return by === rm.id;
    return rm.kind === "boss";
}
export async function respConsentedOf(db: Db, aiId: number): Promise<boolean> {
    const ai = await memberOf(db, aiId);
    if (!ai || !isAiKind(ai.kind))
        return false;
    const rm = await memberOf(db, await respOf(db, ai));
    if (!rm)
        return false;
    return respConsented(db, ai.id, rm);
}
export const scopeOf = (install: number, sp: ActingSpace): DataScope => ({ install, owner: sp.owner, actor: sp.actor, resp: sp.resp, delegate: sp.delegate, onlyBy: sp.onlyBy });
async function indepOf(db: Db, ws: number, m: PlgMember): Promise<number> {
    if (isIndependentUser(m, ws))
        return m.id;
    if (isAiKind(m.kind) && m.resp) {
        const r = await memberOf(db, m.resp);
        if (r && isIndependentUser(r, ws))
            return r.id;
    }
    return 0;
}
async function ownerSideOf(db: Db, m: PlgMember): Promise<boolean> {
    if (m.kind === "boss")
        return true;
    if (!isAiKind(m.kind))
        return false;
    const r = await memberOf(db, await respOf(db, m));
    return !!r && r.kind === "boss";
}
export async function pairBlocked(db: Db, ws: number, a: PlgMember | null, b: PlgMember | null): Promise<boolean> {
    if (!a || !b)
        return true;
    const ia = await indepOf(db, ws, a), ib = await indepOf(db, ws, b);
    if (ia && ib)
        return false;
    if (ia && (await ownerSideOf(db, b)))
        return true;
    if (ib && (await ownerSideOf(db, a)))
        return true;
    return false;
}
export type Perm = "read" | "edit";
export type Access = "own" | Perm | null;
const rank = (p: unknown) => (p === "edit" ? 2 : p === "read" ? 1 : 0);
async function myGroups(db: Db, me: number): Promise<number[]> {
    return (((await db.prepare("SELECT group_id FROM board_group_members WHERE member_id = ?").bind(me).all()) as any).results || []).map((r: any) => Number(r.group_id));
}
export async function docAccess(db: Db, ws: number, install: number, owner: number, coll: string, id: string, meId: number): Promise<Access> {
    if (!Number.isInteger(owner) || owner <= 0 || !Number.isInteger(meId) || meId <= 0)
        return null;
    if (!NAME_RE.test(String(coll)) || !ID_RE.test(String(id)))
        return null;
    if (owner === meId)
        return "own";
    const row: any = await db.prepare("SELECT resp_member, frozen_at FROM ws_plugin_data WHERE install_id = ? AND owner_member = ? AND coll = ? AND id = ?").bind(install, owner, coll, id).first();
    if (!row || row.frozen_at != null)
        return null;
    const me = await memberOf(db, meId), own = await memberOf(db, owner);
    if (!me || me.status !== "active" || !own || own.status !== "active")
        return null;
    const viaAi = isAiKind(own.kind) && Number(row.resp_member || 0) === meId;
    let best = 0;
    const gs = await myGroups(db, meId);
    const rs = ((await db.prepare(`SELECT perm FROM ws_plugin_shares WHERE install_id = ? AND owner_member = ? AND coll = ? AND doc_id = ? AND revoked_at IS NULL AND ((target_kind = 'member' AND target_id = ?)${gs.length ? ` OR (target_kind = 'group' AND target_id IN (SELECT value FROM json_each(?)))` : ""})`)
        .bind(install, owner, coll, id, meId, ...(gs.length ? [JSON.stringify(gs)] : [])).all()) as any).results || [];
    for (const r of rs)
        best = Math.max(best, rank(r.perm));
    if (best && (await pairBlocked(db, ws, own, me)))
        best = 0;
    if (viaAi)
        best = 2;
    return best === 2 ? "edit" : best === 1 ? "read" : null;
}
export async function sharedList(db: Db, ws: number, install: number, coll: string, meId: number): Promise<Array<{
    owner: number;
    ownerName: string;
    perm: Perm;
    via: "share" | "ai";
    item: any;
}>> {
    if (!NAME_RE.test(String(coll)))
        throw new PluginError("集合名只用英文字母数字下划线，40 字内");
    const me = await memberOf(db, meId);
    if (!me || me.status !== "active")
        return [];
    const gs = await myGroups(db, meId);
    const cand = new Map<string, {
        owner: number;
        id: string;
        perm: number;
        via: "share" | "ai";
    }>();
    const rs = ((await db.prepare(`SELECT owner_member, doc_id, perm FROM ws_plugin_shares WHERE install_id = ? AND coll = ? AND revoked_at IS NULL AND owner_member <> ? AND ((target_kind = 'member' AND target_id = ?)${gs.length ? ` OR (target_kind = 'group' AND target_id IN (SELECT value FROM json_each(?)))` : ""}) LIMIT 400`)
        .bind(install, coll, meId, meId, ...(gs.length ? [JSON.stringify(gs)] : [])).all()) as any).results || [];
    for (const r of rs) {
        const k = r.owner_member + "|" + r.doc_id, p = rank(r.perm), c = cand.get(k);
        if (!c || p > c.perm)
            cand.set(k, { owner: Number(r.owner_member), id: String(r.doc_id), perm: p, via: "share" });
    }
    const ai = ((await db.prepare("SELECT owner_member, id FROM ws_plugin_data WHERE install_id = ? AND coll = ? AND resp_member = ? AND owner_member <> ? AND frozen_at IS NULL LIMIT 200").bind(install, coll, meId, meId).all()) as any).results || [];
    for (const r of ai) {
        const k = r.owner_member + "|" + r.id, c0 = cand.get(k);
        if (!c0 || c0.perm < 2)
            cand.set(k, { owner: Number(r.owner_member), id: String(r.id), perm: 2, via: "ai" });
    }
    const owners = new Map<number, PlgMember | null>();
    const out: Array<{
        owner: number;
        ownerName: string;
        perm: Perm;
        via: "share" | "ai";
        item: any;
    }> = [];
    for (const c of [...cand.values()].slice(0, 200)) {
        if (!owners.has(c.owner))
            owners.set(c.owner, await memberOf(db, c.owner));
        const own = owners.get(c.owner);
        if (!own || own.status !== "active")
            continue;
        if (c.via === "ai" ? !isAiKind(own.kind) : await pairBlocked(db, ws, own, me))
            continue;
        const r: any = await db.prepare("SELECT id, doc, created_at, updated_at, last_editor FROM ws_plugin_data WHERE install_id = ? AND owner_member = ? AND coll = ? AND id = ? AND frozen_at IS NULL").bind(install, c.owner, coll, c.id).first();
        if (!r)
            continue;
        out.push({ owner: c.owner, ownerName: own.name, perm: c.perm === 2 ? "edit" : "read", via: c.via, item: (await withEditors(db, c.owner, [r]))[0] });
    }
    return out.sort((a, b) => Number(b.item.updated_at) - Number(a.item.updated_at));
}
export async function shareTargets(db: Db, ws: number, meId: number): Promise<{
    members: Array<{
        id: number;
        name: string;
        ai: boolean;
    }>;
    groups: Array<{
        id: number;
        name: string;
    }>;
}> {
    const me = await memberOf(db, meId);
    if (!me)
        return { members: [], groups: [] };
    const rs = ((await db.prepare("SELECT id, name, kind, status, resp_member, plugins_ok FROM board_members WHERE status = 'active' AND id <> ? ORDER BY id LIMIT 500").bind(meId).all()) as any).results || [];
    const members: Array<{
        id: number;
        name: string;
        ai: boolean;
    }> = [];
    for (const r of rs) {
        const m = asMember(r)!;
        if (m.kind === "legacy")
            continue;
        if (await pairBlocked(db, ws, me, m))
            continue;
        members.push({ id: m.id, name: m.name, ai: isAiKind(m.kind) });
    }
    const gs = ((await db.prepare("SELECT g.id, g.name FROM board_groups g JOIN board_group_members gm ON gm.group_id = g.id WHERE gm.member_id = ? ORDER BY g.id LIMIT 500").bind(meId).all()) as any).results || [];
    return { members, groups: gs.map((g: any) => ({ id: Number(g.id), name: String(g.name || "") })) };
}
export async function shareSet(db: Db, ws: number, install: number, meId: number, a: {
    coll: unknown;
    id: unknown;
    kind: unknown;
    target: unknown;
    perm: unknown;
}, now = Date.now()): Promise<{
    ok: true;
}> {
    const coll = String(a?.coll ?? ""), id = String(a?.id ?? ""), kind = String(a?.kind ?? ""), target = Number(a?.target), perm = String(a?.perm ?? "");
    if (!NAME_RE.test(coll) || !ID_RE.test(id))
        throw new PluginError("要说共享哪一条");
    if (kind !== "member" && kind !== "group")
        throw new PluginError("共享给成员（member）还是群（group）");
    if (perm !== "read" && perm !== "edit")
        throw new PluginError("权限只有「只能看」（read）和「能编辑」（edit）");
    if (!Number.isInteger(target) || target <= 0)
        throw new PluginError("共享给谁");
    const row: any = await db.prepare("SELECT 1 x FROM ws_plugin_data WHERE install_id = ? AND owner_member = ? AND coll = ? AND id = ? AND frozen_at IS NULL").bind(install, meId, coll, id).first();
    if (!row)
        throw new PluginError("只能共享你自己的数据", 403);
    const t = await shareTargets(db, ws, meId);
    if (kind === "member" ? !t.members.some((m) => m.id === target) : !t.groups.some((g) => g.id === target))
        throw new PluginError("不能共享给这个对象", 403);
    await db.prepare("INSERT INTO ws_plugin_shares (install_id, owner_member, coll, doc_id, target_kind, target_id, perm, created_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL) ON CONFLICT(install_id, owner_member, coll, doc_id, target_kind, target_id) DO UPDATE SET perm = excluded.perm, created_at = excluded.created_at, revoked_at = NULL")
        .bind(install, meId, coll, id, kind, target, perm, now).run();
    await pluginAudit(db, meId, "share", meId, { install, coll, id, kind, target, perm }, now);
    return { ok: true };
}
export async function shareRevoke(db: Db, install: number, meId: number, a: {
    coll: unknown;
    id: unknown;
    kind?: unknown;
    target?: unknown;
}, now = Date.now()): Promise<{
    revoked: number;
}> {
    const coll = String(a?.coll ?? ""), id = String(a?.id ?? "");
    if (!NAME_RE.test(coll) || !ID_RE.test(id))
        throw new PluginError("要说收回哪一条");
    const one = a?.kind != null;
    if (one && a.kind !== "member" && a.kind !== "group")
        throw new PluginError("成员（member）还是群（group）");
    const r = one
        ? await db.prepare("UPDATE ws_plugin_shares SET revoked_at = ? WHERE install_id = ? AND owner_member = ? AND coll = ? AND doc_id = ? AND target_kind = ? AND target_id = ? AND revoked_at IS NULL").bind(now, install, meId, coll, id, String(a.kind), Number(a.target)).run()
        : await db.prepare("UPDATE ws_plugin_shares SET revoked_at = ? WHERE install_id = ? AND owner_member = ? AND coll = ? AND doc_id = ? AND revoked_at IS NULL").bind(now, install, meId, coll, id).run();
    const n = chg(r);
    if (n)
        await pluginAudit(db, meId, "unshare", meId, { install, coll, id, kind: one ? a.kind : "all", target: one ? Number(a.target) : null, n }, now);
    return { revoked: n };
}
export async function shareListDoc(db: Db, install: number, meId: number, coll: unknown, id: unknown): Promise<Array<{
    kind: string;
    target: number;
    name: string;
    perm: Perm;
}>> {
    if (!NAME_RE.test(String(coll ?? "")) || !ID_RE.test(String(id ?? "")))
        throw new PluginError("要说哪一条");
    const rs = ((await db.prepare("SELECT s.target_kind, s.target_id, s.perm, CASE WHEN s.target_kind = 'member' THEN m.name ELSE g.name END AS name FROM ws_plugin_shares s LEFT JOIN board_members m ON s.target_kind = 'member' AND m.id = s.target_id LEFT JOIN board_groups g ON s.target_kind = 'group' AND g.id = s.target_id WHERE s.install_id = ? AND s.owner_member = ? AND s.coll = ? AND s.doc_id = ? AND s.revoked_at IS NULL ORDER BY s.created_at")
        .bind(install, meId, String(coll), String(id)).all()) as any).results || [];
    return rs.map((r: any) => ({ kind: String(r.target_kind), target: Number(r.target_id), name: String(r.name || "—"), perm: r.perm === "edit" ? "edit" : "read" }));
}
export async function pluginAudit(db: Db, actor: number | null, action: string, member: number | null, detail: unknown, now = Date.now()): Promise<void> {
    await db.prepare("INSERT INTO ws_plugin_audit (at, actor, action, member, detail) VALUES (?, ?, ?, ?, ?)").bind(now, actor, action, member, JSON.stringify(detail ?? null).slice(0, 2000)).run();
}
export async function pluginMemberRemoved(db: Db, ws: number, memberId: number, actor: number | null, now = Date.now(), mode: "remove" | "disable" = "remove"): Promise<{
    mode: "transfer" | "frozen" | "revoked" | "none";
    rows: number;
    shares: number;
    diary?: number;
}> {
    const m = await memberOf(db, memberId);
    if (!m || m.kind === "boss")
        return { mode: "none", rows: 0, shares: 0 };
    const sr = await db.prepare("UPDATE ws_plugin_shares SET revoked_at = ? WHERE revoked_at IS NULL AND (owner_member = ? OR (target_kind = 'member' AND target_id = ?))").bind(now, memberId, memberId).run();
    const shares = chg(sr);
    const D = await import("./boardDiary");
    const diary = isAiKind(m.kind) ? 0 : await D.diaryFreeze(db as any, memberId, now);
    const diaryTot = isAiKind(m.kind) ? 0 : await D.diaryFrozenCount(db as any, memberId);
    const frozenRow = (n: number) => db.prepare("INSERT INTO ws_plugin_frozen (member, frozen_at, rows) VALUES (?, ?, ?) ON CONFLICT(member) DO UPDATE SET rows = excluded.rows, deleted_at = NULL").bind(memberId, now, n).run();
    if (diary)
        await pluginAudit(db, actor, "member_diary_frozen", memberId, { diary, mode }, now);
    if (isIndependentUser(m, ws)) {
        const rows = chg(await db.prepare("UPDATE ws_plugin_data SET frozen_at = ? WHERE frozen_at IS NULL AND (owner_member = ? OR resp_member = ?)").bind(now, memberId, memberId).run());
        const tot: any = await db.prepare("SELECT count(*) n FROM ws_plugin_data WHERE frozen_at IS NOT NULL AND (owner_member = ? OR resp_member = ?)").bind(memberId, memberId).first();
        await db.prepare("DELETE FROM ws_plugin_usage WHERE member = ?").bind(memberId).run();
        if (Number(tot?.n || 0) + diaryTot > 0)
            await frozenRow(Number(tot?.n || 0) + diaryTot);
        if (mode === "remove") {
            const ais = ((await db.prepare("SELECT id FROM board_members WHERE kind = 'dev' AND resp_member = ?").bind(memberId).all()) as any).results || [];
            for (const a of ais)
                await setRespRaw(db, Number(a.id), null, actor, now, "independent_removed", 0);
        }
        if (rows || shares)
            await pluginAudit(db, actor, mode === "remove" ? "member_removed_frozen" : "member_disabled_frozen", memberId, { rows, shares }, now);
        return { mode: "frozen", rows, shares, diary };
    }
    if (diaryTot > 0)
        await frozenRow(diaryTot);
    if (mode === "disable") {
        if (shares)
            await pluginAudit(db, actor, "member_disabled_unshared", memberId, { shares }, now);
        return { mode: "revoked", rows: 0, shares, diary };
    }
    const boss = await ownerMemberId(db);
    const indep = isAiKind(m.kind) ? await indepOf(db, ws, m) : 0;
    const to = indep || boss;
    if (!to || to === memberId)
        return { mode: "none", rows: 0, shares, diary };
    const toM = indep ? await memberOf(db, indep) : null;
    const freeze = !!toM && toM.status !== "active";
    const a = chg(await db.prepare("UPDATE OR IGNORE ws_plugin_data SET owner_member = ?, last_editor = NULL, frozen_at = ? WHERE owner_member = ? AND frozen_at IS NULL").bind(to, freeze ? now : null, memberId).run());
    let b = 0;
    const left = ((await db.prepare("SELECT install_id, coll, id FROM ws_plugin_data WHERE owner_member = ? AND frozen_at IS NULL LIMIT 5000").bind(memberId).all()) as any).results || [];
    for (const r of left) {
        const nid = (String(r.id).slice(0, 48) + "_m" + memberId).slice(0, 64);
        b += chg(await db.prepare("UPDATE OR IGNORE ws_plugin_data SET owner_member = ?, id = ?, last_editor = NULL, frozen_at = ? WHERE install_id = ? AND owner_member = ? AND coll = ? AND id = ?").bind(to, nid, freeze ? now : null, r.install_id, memberId, r.coll, r.id).run());
    }
    if (freeze && a + b)
        await db.prepare("UPDATE ws_plugin_frozen SET rows = (SELECT count(*) FROM ws_plugin_data WHERE frozen_at IS NOT NULL AND (owner_member = ? OR resp_member = ?)) WHERE member = ?").bind(to, to, to).run();
    const us = ((await db.prepare("SELECT install_id, docs, bytes FROM ws_plugin_usage WHERE member = ?").bind(memberId).all()) as any).results || [];
    for (const u of us) {
        await db.batch([
            db.prepare("INSERT INTO ws_plugin_usage (install_id, member, docs, bytes) VALUES (?, ?, ?, ?) ON CONFLICT(install_id, member) DO UPDATE SET docs = docs + excluded.docs, bytes = bytes + excluded.bytes").bind(u.install_id, to, Number(u.docs || 0), Number(u.bytes || 0)),
            db.prepare("DELETE FROM ws_plugin_usage WHERE install_id = ? AND member = ?").bind(u.install_id, memberId),
        ]);
    }
    const resp = boss ? chg(await db.prepare("UPDATE ws_plugin_data SET resp_member = ? WHERE resp_member = ? AND frozen_at IS NULL").bind(boss, memberId).run()) : 0;
    const ais = ((await db.prepare("SELECT id FROM board_members WHERE kind = 'dev' AND resp_member = ?").bind(memberId).all()) as any).results || [];
    for (const x of ais)
        await setRespRaw(db, Number(x.id), null, actor, now, "resp_removed", 0);
    if (a + b || resp || shares || ais.length)
        await pluginAudit(db, actor, "member_removed_transfer", memberId, { to, rows: a + b, renamed: b, frozen: freeze, aiRows: resp, shares }, now);
    return { mode: "transfer", rows: a + b, shares, diary };
}
export async function pluginMemberRestored(db: Db, memberId: number, actor: number | null, now = Date.now()): Promise<number> {
    const m = await memberOf(db, memberId);
    if (!m || m.status !== "active")
        return 0;
    const n = chg(await db.prepare("UPDATE ws_plugin_data SET frozen_at = NULL WHERE frozen_at IS NOT NULL AND (owner_member = ? OR resp_member = ?)").bind(memberId, memberId).run())
        + await (await import("./boardDiary")).diaryUnfreeze(db as any, memberId);
    const had = chg(await db.prepare("DELETE FROM ws_plugin_frozen WHERE member = ?").bind(memberId).run());
    if (n)
        await db.prepare("INSERT OR REPLACE INTO ws_plugin_usage (install_id, member, docs, bytes) SELECT install_id, owner_member, count(*), sum(length(CAST(doc AS BLOB))) FROM ws_plugin_data WHERE owner_member = ? GROUP BY install_id, owner_member").bind(memberId).run();
    await db.prepare("UPDATE ws_plugin_frozen_links SET used_at = ? WHERE member = ? AND used_at IS NULL").bind(now, memberId).run();
    if (n || had)
        await pluginAudit(db, actor, "member_restored_unfrozen", memberId, { rows: n }, now);
    return n;
}
export async function pluginSweepMembers(db: Db, ws: number, now = Date.now()): Promise<Array<{
    member: number;
    mode: string;
    rows: number;
    diary?: number;
}>> {
    const out: Array<{
        member: number;
        mode: string;
        rows: number;
        diary?: number;
    }> = [];
    const rs = ((await db.prepare(`SELECT m.id, m.status FROM board_members m WHERE m.status IN ('revoked', 'disabled') AND m.kind <> 'boss' AND (
      EXISTS (SELECT 1 FROM ws_plugin_shares s WHERE s.owner_member = m.id AND s.revoked_at IS NULL)
      OR EXISTS (SELECT 1 FROM ws_plugin_shares t WHERE t.target_kind = 'member' AND t.target_id = m.id AND t.revoked_at IS NULL)
      OR ((m.status = 'revoked' OR m.kind = 'manager') AND EXISTS (SELECT 1 FROM ws_plugin_usage u WHERE u.member = m.id AND u.docs > 0))
    ) LIMIT 5`).all()) as any).results || [];
    for (const r of rs) {
        const x = await pluginMemberRemoved(db, ws, Number(r.id), null, now, r.status === "revoked" ? "remove" : "disable");
        out.push({ member: Number(r.id), mode: x.mode, rows: x.rows, diary: x.diary || 0 });
    }
    for (const r of await (await import("./boardDiary")).diaryUnfrozenGone(db as any)) {
        if (out.some((o) => o.member === r.id))
            continue;
        const x = await pluginMemberRemoved(db, ws, r.id, null, now, r.status === "revoked" ? "remove" : "disable");
        out.push({ member: r.id, mode: x.mode, rows: x.rows, diary: x.diary || 0 });
    }
    const back = ((await db.prepare("SELECT f.member FROM ws_plugin_frozen f JOIN board_members m ON m.id = f.member WHERE m.status = 'active' LIMIT 5").all()) as any).results || [];
    for (const r of back)
        out.push({ member: Number(r.member), mode: "restored", rows: await pluginMemberRestored(db, Number(r.member), null, now) });
    return out;
}
async function setRespRaw(db: Db, aiId: number, resp: number | null, actor: number | null, now: number, why: string, by: number): Promise<void> {
    const cur = await memberOf(db, aiId);
    await db.prepare("UPDATE board_members SET resp_member = ? WHERE id = ?").bind(resp, aiId).run();
    try {
        await db.prepare("UPDATE board_members SET resp_by = ? WHERE id = ?").bind(Number.isInteger(by) && by > 0 ? by : 0, aiId).run();
    }
    catch { }
    await pluginAudit(db, actor, "resp_change", aiId, { from: cur?.resp ?? null, to: resp, why }, now);
    await butlerRepend(db, aiId, cur?.resp ?? null, resp, actor, now, why);
}
async function butlerRepend(db: Db, aiId: number, from: number | null, to: number | null, actor: number | null, now: number, why: string): Promise<void> {
    const owner = await ownerMemberId(db);
    const eff = (x: number | null) => (x && x > 0 ? x : owner);
    if (eff(from) === eff(to))
        return;
    try {
        const rs = ((await db.prepare("SELECT butler_id FROM ws_butler_ai WHERE member_id = ? AND status = 'active'").bind(aiId).all()) as any).results || [];
        if (!rs.length)
            return;
        await db.prepare("UPDATE ws_butler_ai SET status = 'pending', approved_at = NULL, approved_by = NULL WHERE member_id = ? AND status = 'active'").bind(aiId).run();
        for (const r of rs)
            await db.prepare("INSERT INTO ws_butler_audit (at, actor, action, butler_id, member_id, detail) VALUES (?, ?, 'resp_changed_repend', ?, ?, ?)")
                .bind(now, actor, Number(r.butler_id), aiId, `${eff(from)}→${eff(to)} ${why}`.slice(0, 300)).run();
    }
    catch { }
}
export async function setResponsible(db: Db, ws: number, actorId: number, aiId: unknown, respId: unknown, now = Date.now()): Promise<{
    ai: number;
    resp: number;
}> {
    const ai = await memberOf(db, aiId);
    if (!ai || ai.status !== "active" || !isAiKind(ai.kind))
        throw new PluginError("只能给 AI 成员设负责人", 400);
    const actor = await memberOf(db, actorId);
    if (!actor)
        throw new PluginError("钥匙不对", 401);
    const cur = await memberOf(db, await respOf(db, ai));
    const consent = !!cur && actor.id === cur.id && Number(respId) === cur.id;
    if (!consent) {
        if (cur && isIndependentUser(cur, ws)) {
            if (actor.id !== cur.id)
                throw new PluginError("这个 AI 归独立用户负责，只有她本人能改负责人", 403);
        }
        else if (actor.kind !== "boss")
            throw new PluginError("只有工作台主人能改 AI 的负责人", 403);
    }
    const to = await memberOf(db, respId);
    if (!to || to.status !== "active" || isAiKind(to.kind) || to.kind === "legacy")
        throw new PluginError("负责人要是在用的真人成员", 400);
    if (to.id === (cur?.id ?? 0)) {
        if (actor.id === to.id) {
            let by: number | null = null;
            try {
                const r: any = await db.prepare("SELECT resp_by FROM board_members WHERE id = ?").bind(ai.id).first();
                by = r?.resp_by == null ? null : Number(r.resp_by);
            }
            catch { }
            if (by !== to.id)
                await setRespRaw(db, ai.id, to.id, actor.id, now, "consent", actor.id);
        }
        return { ai: ai.id, resp: to.id };
    }
    if (cur && ((isIndependentUser(cur, ws) && to.kind === "boss") || (cur.kind === "boss" && isIndependentUser(to, ws))))
        throw new PluginError("独立用户和工作台主人之间任何数据都不共享：AI 的负责人不能从独立用户改成工作台主人，也不能从主人改成独立用户", 403);
    if (isIndependentUser(to, ws) && actor.id !== to.id)
        throw new PluginError("独立用户的 AI 只能是她自己的：别人不能把 AI 的负责人设成独立用户", 403);
    await setRespRaw(db, ai.id, to.id, actor.id, now, "manual", actor.id);
    return { ai: ai.id, resp: to.id };
}
export const FROZEN_LINK_TTL_S = 30 * 86400;
export type FrozenLink = {
    ws: number;
    member: number;
    act: "d" | "x";
    nonce: string;
    exp: number;
};
async function hmacFz(secret: string, msg: string): Promise<Uint8Array> {
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("plgfz|" + msg)));
}
export async function signFrozenLink(secret: string, t: FrozenLink): Promise<string> {
    if (!secret)
        throw new Error("no ticket secret");
    const p = b64u(new TextEncoder().encode(JSON.stringify([t.ws, t.member, t.act, t.nonce, t.exp])));
    return `pf1.${p}.${b64u(await hmacFz(secret, p))}`;
}
export async function verifyFrozenLink(secret: string, tok: string, now = Date.now()): Promise<FrozenLink | null> {
    const m = /^pf1\.([A-Za-z0-9_-]{8,400})\.([A-Za-z0-9_-]{43})$/.exec(String(tok || ""));
    if (!m || !secret)
        return null;
    const want = b64u(await hmacFz(secret, m[1]));
    let diff = want.length ^ m[2].length;
    for (let i = 0; i < want.length; i++)
        diff |= want.charCodeAt(i) ^ m[2].charCodeAt(i);
    if (diff)
        return null;
    let a: any;
    try {
        a = JSON.parse(new TextDecoder().decode(unb64u(m[1])));
    }
    catch {
        return null;
    }
    if (!Array.isArray(a) || a.length !== 5)
        return null;
    const [ws, member, act, nonce, exp] = a;
    if (!Number.isInteger(ws) || ws < 0 || !Number.isInteger(member) || member <= 0 || (act !== "d" && act !== "x") || typeof nonce !== "string" || !/^[a-z0-9]{24}$/.test(nonce))
        return null;
    if (!Number.isInteger(exp) || exp < Math.floor(now / 1000))
        return null;
    return { ws, member, act, nonce, exp };
}
export async function issueFrozenLinks(db: Db, secret: string, ws: number, member: number, now = Date.now()): Promise<{
    download: string;
    del: string;
}> {
    await db.prepare("UPDATE ws_plugin_frozen_links SET used_at = ? WHERE member = ? AND used_at IS NULL").bind(now, member).run();
    const exp = Math.floor(now / 1000) + FROZEN_LINK_TTL_S;
    const out: any = {};
    for (const act of ["d", "x"] as const) {
        const nonce = newDocId() + newDocId();
        await db.prepare("INSERT INTO ws_plugin_frozen_links (nonce, member, action, exp, created_at) VALUES (?, ?, ?, ?, ?)").bind(nonce, member, act, exp, now).run();
        out[act === "d" ? "download" : "del"] = await signFrozenLink(secret, { ws, member, act, nonce, exp });
    }
    return out;
}
export async function frozenLinkLive(db: Db, t: FrozenLink, now = Date.now()): Promise<boolean> {
    const r: any = await db.prepare("SELECT 1 x FROM ws_plugin_frozen_links WHERE nonce = ? AND member = ? AND action = ? AND used_at IS NULL AND exp >= ?").bind(t.nonce, t.member, t.act, Math.floor(now / 1000)).first();
    return !!r;
}
export async function consumeFrozenLink(db: Db, t: FrozenLink, now = Date.now()): Promise<boolean> {
    return chg(await db.prepare("UPDATE ws_plugin_frozen_links SET used_at = ? WHERE nonce = ? AND member = ? AND action = ? AND used_at IS NULL AND exp >= ?").bind(now, t.nonce, t.member, t.act, Math.floor(now / 1000)).run()) === 1;
}
export async function frozenExport(db: Db, member: number): Promise<Array<{
    install: number;
    plugin: string;
    coll: string;
    id: string;
    doc: unknown;
    created_at: number;
    updated_at: number;
    by_ai?: number;
}>> {
    const rs = ((await db.prepare("SELECT d.install_id, i.plugin_id, d.owner_member, d.coll, d.id, d.doc, d.created_at, d.updated_at FROM ws_plugin_data d LEFT JOIN ws_plugin_installs i ON i.id = d.install_id WHERE d.frozen_at IS NOT NULL AND (d.owner_member = ? OR d.resp_member = ?) ORDER BY d.install_id, d.coll, d.id LIMIT 20000").bind(member, member).all()) as any).results || [];
    return rs.map((r: any) => ({ install: Number(r.install_id), plugin: String(r.plugin_id || ""), coll: String(r.coll), id: String(r.id), doc: (() => { try {
            return JSON.parse(r.doc);
        }
        catch {
            return null;
        } })(), created_at: Number(r.created_at), updated_at: Number(r.updated_at), ...(Number(r.owner_member) !== member ? { by_ai: Number(r.owner_member) } : {}) }));
}
export async function frozenDelete(db: Db, member: number, now = Date.now()): Promise<number> {
    const per = ((await db.prepare("SELECT install_id, count(*) n, sum(length(CAST(doc AS BLOB))) b FROM ws_plugin_data WHERE frozen_at IS NOT NULL AND (owner_member = ? OR resp_member = ?) GROUP BY install_id").bind(member, member).all()) as any).results || [];
    const n = chg(await db.prepare("DELETE FROM ws_plugin_data WHERE frozen_at IS NOT NULL AND (owner_member = ? OR resp_member = ?)").bind(member, member).run());
    for (const p of per)
        await db.prepare("UPDATE ws_plugin_installs SET docs = MAX(0, docs - ?), bytes = MAX(0, bytes - ?) WHERE id = ?").bind(Number(p.n || 0), Number(p.b || 0), p.install_id).run();
    await db.prepare("UPDATE ws_plugin_frozen SET deleted_at = ?, rows = 0 WHERE member = ?").bind(now, member).run();
    await db.prepare("UPDATE ws_plugin_frozen_links SET used_at = ? WHERE member = ? AND used_at IS NULL").bind(now, member).run();
    await pluginAudit(db, member, "frozen_deleted_by_user", member, { rows: n }, now);
    return n;
}
export function coerceArgs(a: PluginAction, args: unknown): Record<string, unknown> {
    const inA = args && typeof args === "object" && !Array.isArray(args) ? (args as Record<string, unknown>) : {};
    const out: Record<string, unknown> = {};
    for (const p of a.params) {
        const v = inA[p.name];
        if (v == null || v === "") {
            if (p.required)
                throw new PluginError(`缺参数 ${p.name}`);
            continue;
        }
        if (p.type === "number") {
            const n = typeof v === "number" ? v : Number(v);
            if (!Number.isFinite(n))
                throw new PluginError(`${p.name} 要是数字`);
            out[p.name] = n;
        }
        else if (p.type === "boolean") {
            if (typeof v !== "boolean")
                throw new PluginError(`${p.name} 要是 true / false`);
            out[p.name] = v;
        }
        else if (p.type === "date") {
            const s = String(v);
            if (!/^\d{4}-\d{2}(-\d{2})?$/.test(s))
                throw new PluginError(`${p.name} 写成 2026-10-12 或 2026-10`);
            out[p.name] = s;
        }
        else {
            const s = String(v);
            if (s.length > 2000)
                throw new PluginError(`${p.name} 超过 2000 字`);
            out[p.name] = s;
        }
    }
    return out;
}
function resolve(e: Expr | undefined, args: Record<string, unknown>, now: number): unknown {
    if (typeof e === "string" && e.startsWith("$")) {
        const n = e.slice(1);
        if (n === "now")
            return new Date(now).toISOString();
        if (n === "today")
            return new Date(now).toISOString().slice(0, 10);
        return args[n];
    }
    return e;
}
export async function runAction(db: Db, scope: DataScope, m: PluginManifest, name: string, args: unknown, now = Date.now(), dbFull?: () => Promise<string | null>): Promise<unknown> {
    const a = m.actions.find((x) => x.name === name);
    if (!a)
        throw new PluginError(`这个插件没有动作 ${name}`, 404);
    const v = coerceArgs(a, args);
    const d = a.do;
    if (!d)
        throw new PluginError(`动作 ${name} 不能这样调`, 400);
    const objOf = (o: Record<string, Expr>) => { const r: Record<string, unknown> = {}; for (const [k, e] of Object.entries(o)) {
        const x = resolve(e, v, now);
        if (x !== undefined)
            r[k] = x;
    } return r; };
    if (d.op === "insert")
        return runDataOp(db, scope, { op: "insert", coll: d.coll, doc: objOf(d.doc) }, now, dbFull);
    if (d.op === "update")
        return runDataOp(db, scope, { op: "update", coll: d.coll, id: String(resolve(d.id, v, now) ?? ""), set: objOf(d.set) }, now, dbFull);
    if (d.op === "delete")
        return runDataOp(db, scope, { op: "delete", coll: d.coll, id: String(resolve(d.id, v, now) ?? "") }, now);
    if (d.op === "get")
        return runDataOp(db, scope, { op: "get", coll: d.coll, id: String(resolve(d.id, v, now) ?? "") }, now);
    const where = (d.where || []).flatMap((w) => { const x = resolve(w.value, v, now); return x === undefined ? [] : [{ field: w.field, cmp: w.cmp, value: x }]; });
    const lim = resolve(d.limit as Expr, v, now);
    return runDataOp(db, scope, { op: "query", coll: d.coll, where, agg: d.agg, order: d.order, limit: lim == null ? undefined : Number(lim) }, now);
}
export const actionToolDesc = (m: PluginManifest, a: PluginAction, lang: string) => (`[插件 ${pickText(m.name, lang)}] ` + pickText(a.summary, lang) + (a.mode === "write" ? "（会改插件里的数据）" : "")).replace(/[\r\n<>]+/g, " ").slice(0, 300);
export const actionToolDescBare = (m: PluginManifest, a: PluginAction, lang: string) => (`[插件 ${pickText(m.name, lang).slice(0, 60)}] 动作 ${a.name}` + (a.mode === "write" ? "（会改插件里的数据）" : "")).replace(/[\r\n<>]+/g, " ").slice(0, 300);
export async function pluginRateHit(db: Db, installId: number, now = Date.now()): Promise<boolean> {
    const win = Math.floor(now / 60000);
    const r: any = await db.prepare("INSERT INTO ws_plugin_rate (install_id, win, hits) VALUES (?, ?, 1) ON CONFLICT(install_id, win) DO UPDATE SET hits = hits + 1 RETURNING hits").bind(installId, win).first();
    if (Number(r?.hits || 0) === 1)
        await db.prepare("DELETE FROM ws_plugin_rate WHERE install_id = ? AND win < ?").bind(installId, win - 1).run();
    return Number(r?.hits || 0) <= PLUGIN_CALLS_PER_MIN;
}
export async function pluginMoveAiRows(db: Db, install: number, now = Date.now()): Promise<{
    moved: number;
    renamed: number;
    skipped: number;
} | null> {
    let flag: any;
    try {
        flag = await db.prepare("SELECT ai_moved_at FROM ws_plugin_installs WHERE id = ?").bind(install).first();
    }
    catch {
        return null;
    }
    if (!flag || flag.ai_moved_at != null)
        return null;
    const ais = ((await db.prepare("SELECT DISTINCT d.owner_member AS ai FROM ws_plugin_data d JOIN board_members m ON m.id = d.owner_member WHERE d.install_id = ? AND m.kind = 'dev' AND d.frozen_at IS NULL LIMIT 200").bind(install).all()) as any).results || [];
    let moved = 0, renamed = 0, skipped = 0;
    for (const x of ais) {
        const aiId = Number(x.ai);
        const ai = await memberOf(db, aiId);
        if (!ai)
            continue;
        const groups = ((await db.prepare("SELECT resp_member, count(*) n FROM ws_plugin_data WHERE install_id = ? AND owner_member = ? AND frozen_at IS NULL GROUP BY resp_member").bind(install, aiId).all()) as any).results || [];
        const touched = new Set<number>([aiId]);
        let a = 0, b = 0;
        for (const g of groups) {
            const rowResp = g.resp_member == null ? null : Number(g.resp_member);
            const to = await memberOf(db, rowResp ?? (await respOf(db, ai)));
            if (!to || to.status !== "active" || isAiKind(to.kind) || to.kind === "legacy" || to.id === aiId) {
                skipped += Number(g.n || 0);
                continue;
            }
            touched.add(to.id);
            const a1 = chg(await db.prepare("UPDATE OR IGNORE ws_plugin_data SET owner_member = ?, last_editor = COALESCE(last_editor, ?), by_member = COALESCE(by_member, ?) WHERE install_id = ? AND owner_member = ? AND frozen_at IS NULL AND resp_member IS ?").bind(to.id, aiId, aiId, install, aiId, rowResp).run());
            let b1 = 0;
            const left = ((await db.prepare("SELECT coll, id FROM ws_plugin_data WHERE install_id = ? AND owner_member = ? AND frozen_at IS NULL AND resp_member IS ? LIMIT 5000").bind(install, aiId, rowResp).all()) as any).results || [];
            for (const r of left) {
                const nid = (String(r.id).slice(0, 48) + "_a" + aiId).slice(0, 64);
                const n = chg(await db.prepare("UPDATE OR IGNORE ws_plugin_data SET owner_member = ?, id = ?, last_editor = COALESCE(last_editor, ?), by_member = COALESCE(by_member, ?) WHERE install_id = ? AND owner_member = ? AND coll = ? AND id = ?").bind(to.id, nid, aiId, aiId, install, aiId, r.coll, r.id).run());
                if (n)
                    b1 += n;
                else
                    skipped++;
            }
            if (a1 + b1)
                await pluginAudit(db, null, "ai_rows_to_resp", aiId, { install, to: to.id, rows: a1 + b1, renamed: b1 }, now);
            a += a1;
            b += b1;
        }
        if (!(a + b))
            continue;
        moved += a + b;
        renamed += b;
        await db.prepare("UPDATE ws_plugin_shares SET revoked_at = ? WHERE install_id = ? AND owner_member = ? AND revoked_at IS NULL AND NOT EXISTS (SELECT 1 FROM ws_plugin_data d WHERE d.install_id = ws_plugin_shares.install_id AND d.owner_member = ws_plugin_shares.owner_member AND d.coll = ws_plugin_shares.coll AND d.id = ws_plugin_shares.doc_id)").bind(now, install, aiId).run();
        const ids = [...touched];
        const ph = ids.map(() => "?").join(",");
        await db.batch([
            db.prepare(`DELETE FROM ws_plugin_usage WHERE install_id = ? AND member IN (${ph})`).bind(install, ...ids),
            db.prepare(`INSERT INTO ws_plugin_usage (install_id, member, docs, bytes) SELECT install_id, owner_member, count(*), COALESCE(sum(length(CAST(doc AS BLOB))), 0) FROM ws_plugin_data WHERE install_id = ? AND owner_member IN (${ph}) AND frozen_at IS NULL GROUP BY install_id, owner_member`).bind(install, ...ids),
        ]);
    }
    await db.prepare("UPDATE ws_plugin_installs SET ai_moved_at = ? WHERE id = ? AND ai_moved_at IS NULL").bind(now, install).run();
    return { moved, renamed, skipped };
}
export const PLUGIN_ERR_PER_MIN = 20;
export const PLUGIN_ERR_KEEP = 200;
export function cleanErrText(v: unknown, max: number): string {
    return String(v ?? "")
        .replace(/pt1\.[A-Za-z0-9_.-]+/g, "pt1.…")
        .replace(/\/t\/[^/\s"'<>]+\//g, "/")
        .replace(/((?:https?|wss?|blob):\/\/[^\s?#"'<>]*)[?#][^\s"'<>]*/gi, "$1")
        .replace(/\b(bk|bs)_[A-Za-z0-9_-]{6,}/g, "$1_…")
        .replace(/[^\s@<>"'()]+@[^\s@<>"'()]+\.[A-Za-z]{2,}/g, "…@…")
        .replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
}
export async function pluginLogError(db: Db, install: number, member: number, version: string, a: any, now = Date.now()): Promise<{
    stored: boolean;
}> {
    if (!Number.isInteger(install) || install <= 0 || !Number.isInteger(member) || member <= 0)
        return { stored: false };
    const kind = ["error", "rejection", "report"].includes(String(a?.kind)) ? String(a.kind) : "error";
    const msg = cleanErrText(a?.msg, 300);
    if (!msg)
        return { stored: false };
    const src = cleanErrText(a?.src, 160) || null;
    const stack = cleanErrText(a?.stack, 600);
    const line = Math.max(0, Math.min(1e7, Math.floor(Number(a?.line) || 0)));
    const r: any = await db.prepare("SELECT count(*) n FROM ws_plugin_errors WHERE install_id = ? AND at >= ?").bind(install, now - 60000).first();
    if (Number(r?.n || 0) >= PLUGIN_ERR_PER_MIN)
        return { stored: false };
    await db.prepare("INSERT INTO ws_plugin_errors (install_id, member, at, kind, msg, src, line, stack, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(install, member, now, kind, msg, src, line || null, stack || null, String(version || "").slice(0, 20)).run();
    await db.prepare("DELETE FROM ws_plugin_errors WHERE install_id = ? AND at < (SELECT at FROM ws_plugin_errors WHERE install_id = ? ORDER BY at DESC LIMIT 1 OFFSET ?)").bind(install, install, PLUGIN_ERR_KEEP - 1).run();
    return { stored: true };
}
export type PluginErrRow = {
    at: number;
    kind: string;
    msg: string;
    src: string | null;
    line: number | null;
    stack: string | null;
    version: string;
};
export async function pluginErrors(db: Db, install: number, members: number[], limit = 50, sinceMs = 0): Promise<PluginErrRow[]> {
    const xs = [...new Set(members.filter((x) => Number.isInteger(x) && x > 0))].slice(0, 5);
    if (!xs.length)
        return [];
    const lim = Math.max(1, Math.min(PLUGIN_ERR_KEEP, Math.floor(Number(limit) || 50)));
    const rs = ((await db.prepare(`SELECT at, kind, msg, src, line, stack, version FROM ws_plugin_errors WHERE install_id = ? AND member IN (${xs.map(() => "?").join(",")}) AND at >= ? ORDER BY at DESC LIMIT ${lim}`).bind(install, ...xs, Math.max(0, Number(sinceMs) || 0)).all()) as any).results || [];
    return rs.map((r: any) => ({ at: Number(r.at), kind: String(r.kind), msg: String(r.msg), src: r.src == null ? null : String(r.src), line: r.line == null ? null : Number(r.line), stack: r.stack == null ? null : String(r.stack), version: String(r.version || "") }));
}
export function forbiddenApiProblem(path: string, text: string): string | null {
    const s = String(text || "");
    const rules: Array<[
        RegExp,
        string,
        string
    ]> = [
        [/\b(localStorage|sessionStorage|indexedDB)\b/, "本机存储（localStorage / sessionStorage / indexedDB）", "插件页在沙箱里，没有本机存储，一用就报错、数据也存不下来。存数据一律用 dlx.data.insert / update / query（存在工作台里，换设备也在）"],
        [/\bdocument\s*\.\s*cookie\b/, "document.cookie", "插件页没有 cookie。存数据用 dlx.data"],
        [/\b(fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(|\bnew\s+(XMLHttpRequest|WebSocket|EventSource)\b|\bnavigator\s*\.\s*sendBeacon\b/, "联网（fetch / XMLHttpRequest / WebSocket）", "插件页不能联网（connect-src 'none'）。读写数据用 dlx.data，工作台的待办 / 发消息用 dlx.todos / dlx.messages"],
        [/\beval\s*\(|\bnew\s+Function\s*\(|\bset(Timeout|Interval)\s*\(\s*["'`]/, "eval / new Function / 字符串定时器", "插件页不许动态执行代码（CSP 没有 unsafe-eval），会直接报错。把代码写成普通函数"],
        [/\bimport\s*\(\s*["'`]\s*(https?:)?\/\/|\bimportScripts\s*\(/, "动态加载外部脚本", "插件只能加载自己包里的 .js（script-src 'self'）"],
        [/<(script|link|img|iframe)\b[^>]*\b(src|href)\s*=\s*["']?\s*(https?:)?\/\//i, "从外部网址加载文件", "插件只能用自己包里的文件（脚本、样式、图片都放进插件包，用相对路径）"],
    ];
    for (const [re, what, why] of rules)
        if (re.test(s))
            return `${path} 里用了「${what}」。${why}`;
    return null;
}
export function sdkProblem(files: Array<{
    path: string;
    text: string;
}>): string | null {
    const usesDlx = files.some((f) => /\.(js|mjs|html?)$/i.test(f.path) && /\bdlx\s*\./.test(f.text));
    if (!usesDlx)
        return null;
    const idx = files.find((f) => f.path === "index.html");
    if (idx && /<script\b[^>]*\bsrc\s*=\s*["']?\/?sdk\.js/i.test(idx.text))
        return null;
    return "index.html 没加载插件 SDK：在 app.js 之前加一行 <script src=\"/sdk.js\"></script>（不然 window.dlx 不存在，一打开就报错）";
}
export function declaredColls(m: PluginManifest, files: Array<{
    path: string;
    text: string;
}>): string[] {
    const out = new Set<string>();
    for (const a of m.actions || [])
        if (a.do && NAME_RE.test(a.do.coll))
            out.add(a.do.coll);
    const re = /\bdata\s*\.\s*(?:insert|update|remove|get|query)\s*\(\s*["'`]([A-Za-z_][A-Za-z0-9_]{0,39})["'`]/g;
    for (const f of files) {
        if (!/\.(js|mjs|html?)$/i.test(f.path))
            continue;
        for (const x of f.text.matchAll(re))
            out.add(x[1]);
        for (const x of f.text.matchAll(/\b(?:const|let|var)\s+[A-Z_]*COLL[A-Z_]*\s*=\s*["'`]([A-Za-z_][A-Za-z0-9_]{0,39})["'`]/g))
            out.add(x[1]);
    }
    return [...out].slice(0, 8);
}
export function sampleArgs(a: PluginAction, now = Date.now()): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const p of a.params)
        out[p.name] = p.type === "number" ? 1 : p.type === "boolean" ? true : p.type === "date" ? new Date(now).toISOString().slice(0, 10) : "selfcheck";
    return out;
}
export const WS_PLUGIN_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_plugin_installs (id INTEGER PRIMARY KEY AUTOINCREMENT, plugin_id TEXT NOT NULL, version TEXT NOT NULL, granted_json TEXT NOT NULL DEFAULT '[]', pending_version TEXT, installed_by INTEGER, installed_at INTEGER NOT NULL, uninstalled_at INTEGER, docs INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0)",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_installs_plugin ON ws_plugin_installs(plugin_id, uninstalled_at)",
    "CREATE TABLE IF NOT EXISTS ws_plugin_data (install_id INTEGER NOT NULL, coll TEXT NOT NULL, id TEXT NOT NULL, doc TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (install_id, coll, id)) WITHOUT ROWID",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_data_upd ON ws_plugin_data(install_id, coll, updated_at)",
    "CREATE TABLE IF NOT EXISTS ws_plugin_rate (install_id INTEGER NOT NULL, win INTEGER NOT NULL, hits INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (install_id, win)) WITHOUT ROWID",
    "ALTER TABLE board_messages ADD COLUMN via_plugin INTEGER",
    "ALTER TABLE board_todos ADD COLUMN via_plugin INTEGER",
].join(";\n") + ";";
export const WS_PLUGIN_F5_SCHEMA = [
    "ALTER TABLE ws_plugin_data RENAME TO ws_plugin_data_bak_2739",
    "DROP INDEX IF EXISTS idx_ws_plugin_data_upd",
    "CREATE TABLE ws_plugin_data (install_id INTEGER NOT NULL, owner_member INTEGER NOT NULL, coll TEXT NOT NULL, id TEXT NOT NULL, doc TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, last_editor INTEGER, resp_member INTEGER, frozen_at INTEGER, PRIMARY KEY (install_id, owner_member, coll, id)) WITHOUT ROWID",
    "INSERT INTO ws_plugin_data (install_id, owner_member, coll, id, doc, created_at, updated_at) SELECT d.install_id, COALESCE((SELECT i.installed_by FROM ws_plugin_installs i WHERE i.id = d.install_id), (SELECT m.id FROM board_members m WHERE m.kind = 'boss' ORDER BY m.id LIMIT 1), 0), d.coll, d.id, d.doc, d.created_at, d.updated_at FROM ws_plugin_data_bak_2739 d",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_data_own ON ws_plugin_data(install_id, owner_member, coll, updated_at)",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_data_resp ON ws_plugin_data(install_id, coll, resp_member) WHERE resp_member IS NOT NULL",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_data_frozen ON ws_plugin_data(owner_member, frozen_at) WHERE frozen_at IS NOT NULL",
    "CREATE TABLE IF NOT EXISTS ws_plugin_usage (install_id INTEGER NOT NULL, member INTEGER NOT NULL, docs INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (install_id, member)) WITHOUT ROWID",
    "INSERT OR REPLACE INTO ws_plugin_usage (install_id, member, docs, bytes) SELECT install_id, owner_member, count(*), sum(length(CAST(doc AS BLOB))) FROM ws_plugin_data GROUP BY install_id, owner_member",
    "CREATE TABLE IF NOT EXISTS ws_plugin_shares (install_id INTEGER NOT NULL, owner_member INTEGER NOT NULL, coll TEXT NOT NULL, doc_id TEXT NOT NULL, target_kind TEXT NOT NULL, target_id INTEGER NOT NULL, perm TEXT NOT NULL, created_at INTEGER NOT NULL, revoked_at INTEGER, PRIMARY KEY (install_id, owner_member, coll, doc_id, target_kind, target_id)) WITHOUT ROWID",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_shares_target ON ws_plugin_shares(target_kind, target_id, install_id, coll, revoked_at)",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_shares_owner ON ws_plugin_shares(owner_member, revoked_at)",
    "CREATE TABLE IF NOT EXISTS ws_plugin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor INTEGER, action TEXT NOT NULL, member INTEGER, detail TEXT)",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_audit_member ON ws_plugin_audit(member, at)",
    "CREATE TABLE IF NOT EXISTS ws_plugin_frozen (member INTEGER PRIMARY KEY, frozen_at INTEGER NOT NULL, rows INTEGER NOT NULL DEFAULT 0, email TEXT, deleted_at INTEGER, mailed_at INTEGER)",
    "CREATE TABLE IF NOT EXISTS ws_plugin_frozen_links (nonce TEXT PRIMARY KEY, member INTEGER NOT NULL, action TEXT NOT NULL, exp INTEGER NOT NULL, created_at INTEGER NOT NULL, used_at INTEGER) WITHOUT ROWID",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_frozen_links_member ON ws_plugin_frozen_links(member, used_at)",
    "ALTER TABLE board_members ADD COLUMN resp_member INTEGER",
    "ALTER TABLE board_members ADD COLUMN plugins_ok INTEGER",
    "UPDATE board_members SET resp_member = (SELECT b.id FROM board_members b WHERE b.kind = 'boss' ORDER BY b.id LIMIT 1) WHERE kind = 'dev' AND resp_member IS NULL",
].join(";\n") + ";";
export const WS_PLUGIN_2795_SCHEMA = [
    "ALTER TABLE ws_plugin_installs ADD COLUMN ai_moved_at INTEGER",
    "ALTER TABLE ws_plugin_installs ADD COLUMN verified_ver TEXT",
    "ALTER TABLE ws_plugin_installs ADD COLUMN verified_at INTEGER",
    "ALTER TABLE ws_plugin_data ADD COLUMN by_member INTEGER",
    "ALTER TABLE board_members ADD COLUMN resp_by INTEGER",
    "UPDATE board_members SET resp_by = 0 WHERE kind = 'dev' AND resp_by IS NULL AND id IN (SELECT member FROM ws_plugin_audit WHERE action = 'resp_change')",
    "CREATE TABLE IF NOT EXISTS ws_plugin_errors (id INTEGER PRIMARY KEY AUTOINCREMENT, install_id INTEGER NOT NULL, member INTEGER NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, msg TEXT NOT NULL, src TEXT, line INTEGER, stack TEXT, version TEXT)",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_errors_at ON ws_plugin_errors(install_id, at)",
    "CREATE INDEX IF NOT EXISTS idx_ws_plugin_errors_member ON ws_plugin_errors(install_id, member, at)",
].join(";\n") + ";";
