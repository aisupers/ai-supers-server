import { docsCan, type DocsWho } from "./boardDocs";
export const TP_STAGES = ["idea", "picked", "script", "record", "edit", "review", "cover", "publish", "retro", "dropped"] as const;
export type TpStage = (typeof TP_STAGES)[number];
export const TP_LINES = ["ip", "promo", "help", "other"] as const;
export const TP_RETRO_LINKS = ["topic", "hook", "middle", "title", "ending", "cta"] as const;
export const TP_WINDOWS = ["24h", "7d", "other"] as const;
export const TP_WRITERS = [10, 84, 76, 89] as const;
export const TP_METRIC_KEYS = ["views", "likes", "comments", "shares", "saves", "follows", "dms", "deals"] as const;
export const TP_MAX_FILES = 20;
export const TP_MAX_REFS = 20;
export const TP_MAX_SHOTS = 6;
export const TP_MAX_METRICS = 200;
export const TP_LIST_LIMIT = 500;
export const TP_CAPS = { title: 120, source: 1000, why_us: 300, core: 200, series: 60, retro_goal: 300, retro_actual: 300, retro_next: 300, note: 500 } as const;
export type TpWho = DocsWho & {
    name?: string;
};
export type TpGate = {
    code: 0 | 401 | 403 | 404;
    write: boolean;
};
export function tpGate(gWs: unknown, who: TpWho | null | undefined): TpGate {
    if (gWs || (who && who.ws))
        return { code: 404, write: false };
    if (!who || who.memberId == null)
        return { code: 401, write: false };
    if (!docsCan(who))
        return { code: 403, write: false };
    return { code: 0, write: tpCanWrite(who) };
}
export function tpCanWrite(who: TpWho | null | undefined): boolean {
    if (!who || !docsCan(who))
        return false;
    return who.kind === "boss" || (TP_WRITERS as readonly number[]).includes(Number(who.memberId));
}
export const tpClean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, n);
type Row = Record<string, any>;
export type TpRef = {
    ch: string;
    id: string;
    name: string;
};
export interface TpCtx {
    db: D1Database;
    who: TpWho;
    canSee: (ch: string) => boolean;
    canSeeRow: (row: {
        channel?: string | null;
        created_at?: number | null;
    }) => Promise<boolean>;
    head: (ch: string, id: string) => Promise<{
        name: string;
    } | null>;
    revOk: boolean;
    agentSee: (row: Row) => boolean;
    platforms: readonly string[];
    agentPlatforms?: readonly string[];
    now: () => number;
}
export type TpRes = {
    status: number;
    body: any;
};
const ok = (body: any): TpRes => ({ status: 200, body });
const err = (status: number, error: string): TpRes => ({ status, body: { error } });
export async function tpRefs(ctx: TpCtx, v: unknown, max: number): Promise<TpRef[] | string> {
    if (v == null || v === "")
        return [];
    if (!Array.isArray(v))
        return "文件要是 [{ch, id}] 列表";
    if (v.length > max)
        return `最多挂 ${max} 个文件`;
    const out: TpRef[] = [];
    for (const m of v as any[]) {
        const ch = String(m?.ch || ""), id = String(m?.id || "");
        if (!ch || !id || id.includes("/") || id.length > 300 || !ctx.canSee(ch))
            return "文件要是你看得见的群文件：{ch, id}";
        const h = await ctx.head(ch, id).catch(() => null);
        if (!h)
            return `群文件里没有这个文件：${id}`;
        if (!out.some((x) => x.ch === ch && x.id === id))
            out.push({ ch, id, name: tpClean(h.name || id.split("__").pop(), 200) });
    }
    return out;
}
export type TpVideoRef = {
    url: string;
    platform: string | null;
    account: string | null;
    title: string | null;
    posted_at: number | null;
    views: number | null;
    likes: number | null;
    breakdown: string | null;
    source_ref_id: number | null;
};
export function tpVideoRefs(v: unknown): TpVideoRef[] | string {
    if (v == null || v === "")
        return [];
    if (!Array.isArray(v))
        return "refs 要是列表";
    if (v.length > TP_MAX_REFS)
        return `对标视频最多 ${TP_MAX_REFS} 条`;
    const out: TpVideoRef[] = [];
    const n = (x: unknown, k: string): number | null | string => {
        if (x == null || x === "")
            return null;
        const y = Number(x);
        return Number.isInteger(y) && y >= 0 && y <= 1e13 ? y : `对标视频的 ${k} 要是 0 或正整数`;
    };
    for (const r of v as any[]) {
        if (!r || typeof r !== "object")
            return "对标视频每一条要是 {url, …}";
        const url = String(r.url ?? "").trim();
        if (!url || url.length > 1000 || !/^https?:\/\/[^\s]+$/i.test(url))
            return "对标视频的链接要是 http(s) 开头、1000 字以内";
        const nums: Record<string, number | null> = {};
        for (const k of ["posted_at", "views", "likes", "source_ref_id"]) {
            const y = n(r[k], k);
            if (typeof y === "string")
                return y;
            nums[k] = y;
        }
        if (nums.source_ref_id === 0)
            nums.source_ref_id = null;
        out.push({
            url, platform: tpClean(r.platform, 40) || null, account: tpClean(r.account, 100) || null, title: tpClean(r.title, 200) || null,
            posted_at: nums.posted_at, views: nums.views, likes: nums.likes, breakdown: tpClean(r.breakdown, 2000) || null, source_ref_id: nums.source_ref_id,
        });
    }
    return out;
}
const parseJsonArr = (s: unknown): any[] => { try {
    const j = JSON.parse(String(s || "[]"));
    return Array.isArray(j) ? j : [];
}
catch {
    return [];
} };
const parseRefs = (s: unknown): TpRef[] => { try {
    const j = JSON.parse(String(s || "[]"));
    return Array.isArray(j) ? j : [];
}
catch {
    return [];
} };
const TEXT_FIELDS: Record<string, keyof typeof TP_CAPS> = { title: "title", source: "source", whyUs: "why_us", core: "core", series: "series", retroGoal: "retro_goal", retroActual: "retro_actual", retroNext: "retro_next" };
async function tpFields(ctx: TpCtx, b: Row, creating: boolean): Promise<Record<string, any> | string> {
    const set: Record<string, any> = {};
    const has = (k: string) => Object.prototype.hasOwnProperty.call(b, k);
    for (const [k, col] of Object.entries(TEXT_FIELDS))
        if (has(k))
            set[col] = tpClean(b[k], TP_CAPS[col]) || null;
    if ((creating || has("title")) && !set.title)
        return "选题要有一句话标题";
    if (has("line")) {
        if (!(TP_LINES as readonly string[]).includes(String(b.line)))
            return "line 只能是：" + TP_LINES.join(" / ");
        set.line = String(b.line);
    }
    if (has("retroLink")) {
        const v = String(b.retroLink ?? "");
        if (v && !(TP_RETRO_LINKS as readonly string[]).includes(v))
            return "retroLink 只能是：" + TP_RETRO_LINKS.join(" / ");
        set.retro_link = v || null;
    }
    if (has("priority")) {
        const p = Number(b.priority);
        if (!Number.isInteger(p) || p < 0 || p > 3)
            return "priority 只能是 0–3";
        set.priority = p;
    }
    if (has("planAt")) {
        const v = b.planAt;
        if (v == null || v === "")
            set.plan_at = null;
        else {
            const n = Number(v);
            if (!Number.isFinite(n) || n < 0 || n > 4102444800000)
                return "planAt 要是毫秒时间";
            set.plan_at = Math.floor(n);
        }
    }
    if (has("ownerId")) {
        const v = b.ownerId;
        if (v == null || v === "") {
            set.owner_member_id = null;
            set.owner_name = null;
        }
        else {
            const m: any = await ctx.db.prepare("SELECT id, name FROM board_members WHERE id = ?").bind(Number(v)).first().catch(() => null);
            if (!m)
                return "没有这个负责人";
            set.owner_member_id = Number(m.id);
            set.owner_name = tpClean(m.name, 60);
        }
    }
    if (has("files")) {
        const f = await tpRefs(ctx, b.files, TP_MAX_FILES);
        if (typeof f === "string")
            return f;
        set.files = f.length ? JSON.stringify(f) : null;
    }
    if (has("refs")) {
        const r = tpVideoRefs(b.refs);
        if (typeof r === "string")
            return r;
        set.refs = r.length ? JSON.stringify(r) : null;
    }
    return set;
}
async function topicRow(db: D1Database, id: number): Promise<Row | null> {
    if (!Number.isInteger(id) || id <= 0)
        return null;
    return ((await db.prepare("SELECT * FROM board_topics WHERE id = ? AND status = 'active'").bind(id).first().catch(() => null)) as Row) || null;
}
export const TP_EDITORS = [76, 89] as const;
export const TP_XM = 84, TP_SEC = 10;
export type TpNext = {
    label: string;
    boss: boolean;
    ids: number[];
};
export function tpNext(t: {
    stage?: string;
    rev?: {
        pending?: number;
    };
    pp?: {
        all?: number;
        published?: number;
        pending?: number;
    };
}): TpNext {
    const r = t.rev || {}, p = t.pp || {};
    const B = (label: string): TpNext => ({ label, boss: true, ids: [] });
    const M = (label: string, ids: readonly number[]): TpNext => ({ label, boss: false, ids: [...ids] });
    switch (t.stage) {
        case "idea": return B("老板挑");
        case "picked": return M("秘书出稿", [TP_SEC]);
        case "script": return B("老板看稿");
        case "record": return B("老板录");
        case "edit": return M("剪辑", TP_EDITORS);
        case "review": return r.pending ? B("老板审片") : M("剪辑改", TP_EDITORS);
        case "cover": return M("剪辑出封面", TP_EDITORS);
        case "publish":
            if (Number(p.pending || 0) > 0)
                return B("老板点「可以发」");
            return Number(p.all || 0) > Number(p.published || 0) ? M("运营 AI发", [TP_XM]) : M("运营 AI出发布卡", [TP_XM]);
        case "retro": return M("运营 AI填数", [TP_XM]);
        default: return M("—", []);
    }
}
export type TpTodo = "review" | "prepub" | "shoot";
export function tpBossTodo(t: {
    stage?: string;
    rev?: {
        pending?: number;
    };
    pp?: {
        pending?: number;
    };
}): TpTodo[] {
    if (t.stage === "dropped")
        return [];
    const out: TpTodo[] = [];
    if (Number(t.rev?.pending || 0) > 0)
        out.push("review");
    if (Number(t.pp?.pending || 0) > 0)
        out.push("prepub");
    if (t.stage === "idea")
        out.push("shoot");
    return out;
}
export function tpMine(t: {
    stage?: string;
    owner_member_id?: number | null;
    next?: TpNext;
}, who: {
    memberId?: number | null;
    kind?: string;
} | null | undefined): boolean {
    if (!who || who.memberId == null || t.stage === "dropped")
        return false;
    if (t.owner_member_id != null && Number(t.owner_member_id) === Number(who.memberId))
        return true;
    const n = t.next || tpNext(t as any);
    return who.kind === "boss" ? n.boss : n.ids.includes(Number(who.memberId));
}
function firstImg(s: unknown): string | null {
    for (const x of parseJsonArr(s))
        if (x && typeof x.id === "string" && x.id)
            return x.id;
    return null;
}
export async function tpList(ctx: TpCtx, owner?: number | null): Promise<TpRes> {
    const cols = "id, title, series, line, stage, owner_member_id, owner_name, plan_at, priority, core, source, created_name, created_at, updated_at";
    const r = owner
        ? await ctx.db.prepare(`SELECT ${cols} FROM board_topics WHERE owner_member_id = ? AND status = 'active' ORDER BY updated_at DESC LIMIT ${TP_LIST_LIMIT}`).bind(owner).all()
        : await ctx.db.prepare(`SELECT ${cols} FROM board_topics WHERE status = 'active' ORDER BY updated_at DESC LIMIT ${TP_LIST_LIMIT}`).all();
    const topics: Row[] = ((r.results || []) as Row[]).map((t) => ({
        ...t, core: t.core ? String(t.core).slice(0, 80) : null, source: t.source ? String(t.source).slice(0, 80) : null,
        rev: { pending: 0, approved: 0, rejected: 0 }, pp: { all: 0, published: 0, pending: 0 }, metrics: 0, thumb: null, revPend: null, pps: [],
    }));
    if (topics.length) {
        const ids = JSON.stringify(topics.map((t) => Number(t.id)));
        const by = new Map<number, any>(topics.map((t) => [Number(t.id), t]));
        const cnt = async (sql: string) => (((await ctx.db.prepare(sql).bind(ids).all().catch(() => ({ results: [] as Row[] }))).results || []) as Row[]);
        const see = (ch: unknown) => ctx.revOk && !!ch && ctx.canSee(String(ch));
        for (const x of await cnt("SELECT topic_id, status, COUNT(*) n FROM board_reviews WHERE topic_id IN (SELECT value FROM json_each(?)) GROUP BY topic_id, status")) {
            const t = by.get(Number(x.topic_id));
            if (t && x.status in t.rev)
                t.rev[x.status] += Number(x.n);
        }
        for (const x of await cnt("SELECT topic_id, status, COUNT(*) n FROM board_prepubs WHERE topic_id IN (SELECT value FROM json_each(?)) GROUP BY topic_id, status")) {
            const t = by.get(Number(x.topic_id));
            if (t) {
                t.pp.all += Number(x.n);
                if (x.status === "published")
                    t.pp.published += Number(x.n);
            }
        }
        for (const x of await cnt("SELECT topic_id, COUNT(*) n FROM board_post_metrics WHERE topic_id IN (SELECT value FROM json_each(?)) GROUP BY topic_id")) {
            const t = by.get(Number(x.topic_id));
            if (t)
                t.metrics = Number(x.n);
        }
        for (const x of await cnt("SELECT id, topic_id, channel, cover_file_id, images, status, version, submitted_name, created_at FROM board_reviews WHERE topic_id IN (SELECT value FROM json_each(?)) ORDER BY id DESC")) {
            const t = by.get(Number(x.topic_id));
            if (!t || !see(x.channel))
                continue;
            const img = x.cover_file_id ? String(x.cover_file_id) : firstImg(x.images);
            if (!t.thumb && img)
                t.thumb = { ch: String(x.channel), id: img };
            if (!t.revPend && x.status === "pending")
                t.revPend = { id: Number(x.id), version: Number(x.version || 1), by: x.submitted_name || null, at: x.created_at };
        }
        const lastM = new Map<string, Row>();
        for (const x of await cnt("SELECT topic_id, platform, MAX(id) id, win, views, likes, comments, shares, created_at FROM board_post_metrics WHERE topic_id IN (SELECT value FROM json_each(?)) GROUP BY topic_id, platform"))
            lastM.set(x.topic_id + "|" + x.platform, x);
        for (const x of await cnt("SELECT id, topic_id, channel, platform, status, pub_url, title, submitted_name, created_at FROM board_prepubs WHERE topic_id IN (SELECT value FROM json_each(?)) ORDER BY id DESC")) {
            const t = by.get(Number(x.topic_id));
            if (!t || t.pps.some((p: Row) => p.platform === x.platform))
                continue;
            if (x.status === "pending")
                t.pp.pending++;
            if (!see(x.channel)) {
                t.pps.push({ platform: x.platform, hidden: true });
                continue;
            }
            const m = lastM.get(x.topic_id + "|" + x.platform);
            t.pps.push({
                id: Number(x.id), platform: x.platform, status: x.status, url: x.pub_url || null, title: x.title, by: x.submitted_name || null, at: x.created_at,
                m: m ? { win: m.win, views: m.views, likes: m.likes, comments: m.comments, shares: m.shares, at: m.created_at } : null,
            });
        }
        for (const t of topics)
            t.pps = t.pps.filter((p: Row) => !p.hidden);
    }
    for (const t of topics) {
        t.next = tpNext(t);
        t.todo = tpBossTodo(t);
    }
    return ok({ topics, stages: TP_STAGES, canWrite: tpCanWrite(ctx.who), me: ctx.who.memberId ?? null });
}
export async function tpDetail(ctx: TpCtx, id: number): Promise<TpRes> {
    const t = await topicRow(ctx.db, id);
    if (!t)
        return err(404, "没有这个选题");
    const hidden = { reviews: 0, prepubs: 0, jobs: 0, files: 0 };
    const all = async (sql: string) => (((await ctx.db.prepare(sql).bind(id).all().catch(() => ({ results: [] as Row[] }))).results || []) as Row[]);
    const reviews: Row[] = [];
    for (const x of await all("SELECT id, channel, title, version, status, stage, created_at, submitted_name, decided_name, decided_at, (images IS NOT NULL) cov FROM board_reviews WHERE topic_id = ? ORDER BY id DESC LIMIT 100")) {
        if (ctx.revOk && (await ctx.canSeeRow(x)))
            reviews.push(x);
        else
            hidden.reviews++;
    }
    const prepubs: Row[] = [];
    for (const x of await all("SELECT id, channel, platform, kind, title, version, status, schedule_at, pub_url, pub_at, created_at, submitted_name FROM board_prepubs WHERE topic_id = ? ORDER BY id DESC LIMIT 100")) {
        if (ctx.revOk && (await ctx.canSeeRow(x)))
            prepubs.push(x);
        else
            hidden.prepubs++;
    }
    const jobs: Row[] = [];
    for (const x of await all("SELECT id, member_id, member_name, kind, input, status, saved, created_at FROM board_agent_jobs WHERE topic_id = ? ORDER BY id DESC LIMIT 100")) {
        if (!ctx.agentSee(x)) {
            hidden.jobs++;
            continue;
        }
        let topic = "";
        try {
            topic = tpClean(JSON.parse(String(x.input || "{}")).topic, 120);
        }
        catch { }
        jobs.push({ id: x.id, member_name: x.member_name, kind: x.kind, status: x.status, saved: x.saved, created_at: x.created_at, topic });
    }
    const seeRef = (f: TpRef) => { if (ctx.canSee(f.ch))
        return true; hidden.files++; return false; };
    const metrics = (await all("SELECT * FROM board_post_metrics WHERE topic_id = ? ORDER BY created_at, id LIMIT " + TP_MAX_METRICS))
        .map((m) => ({ ...m, shot: parseRefs(m.shot).filter((f) => ctx.canSee(f.ch)) }));
    const files = parseRefs(t.files).filter(seeRef);
    const assets = t.asset_folder ? await (await import("./boardTopicAssets")).tpaAssetsList(ctx.db, id) : [];
    return ok({ topic: { ...t, files, refs: parseJsonArr(t.refs) }, reviews, prepubs, jobs, metrics, assets, hidden, canWrite: tpCanWrite(ctx.who), revOk: ctx.revOk });
}
const ATTACH: Record<string, {
    table: string;
    cols: string;
}> = {
    review: { table: "board_reviews", cols: "id, channel, created_at, topic_id" },
    prepub: { table: "board_prepubs", cols: "id, channel, created_at, topic_id" },
    agent: { table: "board_agent_jobs", cols: "id, member_id, topic_id" },
};
async function visibleTarget(ctx: TpCtx, kind: string, id: number): Promise<Row | null> {
    const a = ATTACH[kind];
    if (!a || !Number.isInteger(id) || id <= 0)
        return null;
    const row: any = await ctx.db.prepare(`SELECT ${a.cols} FROM ${a.table} WHERE id = ?`).bind(id).first().catch(() => null);
    if (!row)
        return null;
    if (kind === "agent")
        return ctx.agentSee(row) ? row : null;
    return ctx.revOk && (await ctx.canSeeRow(row)) ? row : null;
}
function num(v: unknown): number | null | undefined {
    if (v == null || v === "")
        return null;
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 && n <= 1e12 ? n : undefined;
}
export async function tpPost(ctx: TpCtx, b: Row): Promise<TpRes> {
    if (!tpCanWrite(ctx.who))
        return err(403, "自媒体页你只能看，改要找老板 / 秘书 / 运营 AI / 视频 AI / 秦朗");
    const db = ctx.db, now = ctx.now(), who = ctx.who;
    const act = String(b?.action || "");
    if (act === "create") {
        const f = await tpFields(ctx, b, true);
        if (typeof f === "string")
            return err(400, f);
        const stage = b?.stage == null || b.stage === "" ? "idea" : String(b.stage);
        if (!(TP_STAGES as readonly string[]).includes(stage))
            return err(400, "stage 只能是：" + TP_STAGES.join(" / "));
        const row: Record<string, any> = { line: "ip", priority: 0, ...f, stage, created_by: who.memberId, created_name: tpClean(who.name, 60) || null, created_at: now, updated_at: now, status: "active" };
        const cols = Object.keys(row);
        const r: any = await db.prepare(`INSERT INTO board_topics (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).bind(...cols.map((k) => row[k])).run();
        return ok({ ok: true, id: Number(r?.meta?.last_row_id || 0) });
    }
    if (act === "update" || act === "stage" || act === "delete") {
        const id = Number(b?.id);
        const t = await topicRow(db, id);
        if (!t)
            return err(404, "没有这个选题");
        let set: Record<string, any>;
        if (act === "update") {
            const f = await tpFields(ctx, b, false);
            if (typeof f === "string")
                return err(400, f);
            if (!Object.keys(f).length)
                return err(400, "没有要改的字段");
            set = f;
        }
        else if (act === "stage") {
            const st = String(b?.stage || "");
            if (!(TP_STAGES as readonly string[]).includes(st))
                return err(400, "stage 只能是：" + TP_STAGES.join(" / "));
            set = { stage: st };
        }
        else
            set = { status: "deleted" };
        set.updated_at = now;
        const cols = Object.keys(set);
        await db.prepare(`UPDATE board_topics SET ${cols.map((k) => k + " = ?").join(", ")} WHERE id = ? AND status = 'active'`).bind(...cols.map((k) => set[k]), id).run();
        if (act === "delete") {
            await db.batch(Object.values(ATTACH).map((a) => db.prepare(`UPDATE ${a.table} SET topic_id = NULL WHERE topic_id = ?`).bind(id)));
        }
        return ok({ ok: true, id });
    }
    if (act === "attach") {
        const kind = String(b?.kind || "");
        if (!ATTACH[kind])
            return err(400, "kind 只能是 review / prepub / agent");
        const topicId = Number(b?.topicId), tid = Number(b?.targetId);
        const t = await topicRow(db, topicId);
        if (!t)
            return err(404, "没有这个选题");
        const row = await visibleTarget(ctx, kind, tid);
        if (!row)
            return err(404, kind === "review" ? "没有这条审片（或你看不到）" : kind === "prepub" ? "没有这张发布卡（或你看不到）" : "没有这条智能体任务（或你看不到）");
        const table = ATTACH[kind].table;
        if (b?.detach) {
            if (Number(row.topic_id) !== topicId)
                return err(400, "这一条没挂在这个选题上");
            await db.prepare(`UPDATE ${table} SET topic_id = NULL WHERE id = ? AND topic_id = ?`).bind(tid, topicId).run();
        }
        else {
            let cur = row.topic_id == null ? null : Number(row.topic_id);
            if (cur != null && cur !== topicId && !(await topicRow(db, cur)))
                cur = null;
            if (cur != null && cur !== topicId)
                return err(409, `这一条已经挂在选题 #${cur} 上了，先在那边摘下再挂过来`);
            const was = row.topic_id == null ? null : Number(row.topic_id);
            await db.prepare(`UPDATE ${table} SET topic_id = ? WHERE id = ? AND (topic_id IS NULL OR topic_id = ? OR topic_id = ?)`).bind(topicId, tid, topicId, was ?? topicId).run();
        }
        await db.prepare("UPDATE board_topics SET updated_at = ? WHERE id = ?").bind(now, topicId).run();
        return ok({ ok: true });
    }
    if (act === "metric_add") {
        const topicId = Number(b?.topicId);
        const t = await topicRow(db, topicId);
        if (!t)
            return err(404, "没有这个选题");
        const platform = String(b?.platform || "");
        if (platform !== "other" && !ctx.platforms.includes(platform))
            return err(400, "platform 只能是：" + [...ctx.platforms, "other"].join(" / "));
        const win = String(b?.window || b?.win || "other");
        if (!(TP_WINDOWS as readonly string[]).includes(win))
            return err(400, "window 只能是：" + TP_WINDOWS.join(" / "));
        const vals: Record<string, number | null> = {};
        for (const k of TP_METRIC_KEYS) {
            const v = num(b?.[k]);
            if (v === undefined)
                return err(400, `${k} 要是 0 或正整数`);
            vals[k] = v;
        }
        if (TP_METRIC_KEYS.every((k) => vals[k] == null))
            return err(400, "至少填一个数");
        let prepubId: number | null = null;
        if (b?.prepubId != null && b.prepubId !== "") {
            const p = await visibleTarget(ctx, "prepub", Number(b.prepubId));
            if (!p)
                return err(404, "没有这张发布卡（或你看不到）");
            prepubId = Number(p.id);
        }
        const shot = await tpRefs(ctx, b?.shot, TP_MAX_SHOTS);
        if (typeof shot === "string")
            return err(400, "截图：" + shot);
        const n: any = await db.prepare("SELECT COUNT(*) n FROM board_post_metrics WHERE topic_id = ?").bind(topicId).first();
        if (Number(n?.n || 0) >= TP_MAX_METRICS)
            return err(400, `一个选题最多 ${TP_MAX_METRICS} 条数据`);
        const r: any = await db.prepare(`INSERT INTO board_post_metrics (topic_id, prepub_id, platform, win, ${TP_METRIC_KEYS.join(", ")}, shot, note, filled_by, filled_name, created_at) VALUES (?, ?, ?, ?, ${TP_METRIC_KEYS.map(() => "?").join(", ")}, ?, ?, ?, ?, ?)`)
            .bind(topicId, prepubId, platform, win, ...TP_METRIC_KEYS.map((k) => vals[k]), shot.length ? JSON.stringify(shot) : null, tpClean(b?.note, TP_CAPS.note) || null, who.memberId, tpClean(who.name, 60) || null, now).run();
        await db.prepare("UPDATE board_topics SET updated_at = ? WHERE id = ?").bind(now, topicId).run();
        return ok({ ok: true, id: Number(r?.meta?.last_row_id || 0) });
    }
    if (act === "metric_del") {
        const id = Number(b?.id);
        const m: any = Number.isInteger(id) && id > 0 ? await db.prepare("SELECT id, topic_id FROM board_post_metrics WHERE id = ?").bind(id).first().catch(() => null) : null;
        if (!m || !(await topicRow(db, Number(m.topic_id))))
            return err(404, "没有这条数据");
        await db.prepare("DELETE FROM board_post_metrics WHERE id = ?").bind(id).run();
        return ok({ ok: true });
    }
    if (act === "shoot") {
        const id = Number(b?.id);
        const t = await topicRow(db, id);
        if (!t)
            return err(404, "没有这个选题");
        if (t.stage === "dropped")
            return err(400, "这个选题已放弃，先换回「选题库」再拍");
        const plats = ctx.agentPlatforms && ctx.agentPlatforms.length ? ctx.agentPlatforms : ["抖音"];
        const hasPlatform = b?.platform != null && b.platform !== "";
        const platform = hasPlatform ? String(b.platform) : null;
        if (hasPlatform && !plats.includes(platform!))
            return err(400, "发在哪只能是：" + plats.join(" / "));
        const n: any = await db.prepare("SELECT COUNT(*) n FROM board_agent_jobs WHERE member_id = ? AND created_at > ?").bind(who.memberId, now - 3600000).first();
        if (Number(n?.n || 0) >= 20)
            return err(429, "一小时最多生成 20 条，歇一会儿再来");
        const refs = parseJsonArr(t.refs).slice(0, 3);
        const topic = [t.title, t.core ? "内核：" + t.core : "", t.series ? "系列：" + t.series : "", t.source ? "对标：" + t.source : ""].filter(Boolean).join("；").slice(0, 500);
        const input = {
            topic, platform, structure: "智能推荐", duration: platform && ["小红书图文", "知乎", "公众号长文"].includes(platform) ? null : 90, persona: "林老师（演示角色）· 知识付费",
            from: "tp_shoot", topicTitle: t.title, core: t.core || null, whyUs: t.why_us || null,
            refs: refs.map((r: any) => ({ url: r.url, platform: r.platform, account: r.account, title: r.title, views: r.views, likes: r.likes, breakdown: r.breakdown })),
        };
        if (t.stage === "idea")
            await db.prepare("UPDATE board_topics SET stage = 'picked', updated_at = ? WHERE id = ? AND stage = 'idea'").bind(now, id).run();
        else
            await db.prepare("UPDATE board_topics SET updated_at = ? WHERE id = ?").bind(now, id).run();
        const r: any = await db.prepare("INSERT INTO board_agent_jobs (member_id, member_name, kind, parent_id, input, status, created_at, updated_at, topic_id) VALUES (?, ?, 'gen', NULL, ?, 'queued', ?, ?, ?)")
            .bind(who.memberId, tpClean(who.name, 60) || null, JSON.stringify(input), now, now, id).run();
        const assets = await import("./boardTopicAssets");
        const prep = await assets.tpaAssetsQueue(db, t, now).catch(() => null);
        return ok({ ok: true, id, jobId: Number(r?.meta?.last_row_id || 0), assetFolder: prep?.folder || t.asset_folder || null });
    }
    return err(400, "action 只能是 create / update / stage / delete / attach / metric_add / metric_del / shoot");
}
export async function tpLinkTopic(db: D1Database, who: TpWho, v: unknown): Promise<number | null | string> {
    if (v == null || v === "" || v === 0)
        return null;
    const id = Number(v);
    if (!tpCanWrite(who))
        return "你不能把它挂到选题上（选题只有老板 / 秘书 / 运营 AI / 视频 AI / 秦朗能改）";
    if (!(await topicRow(db, id)))
        return "没有这个选题";
    return id;
}
export async function tpAdvanceOnApprove(db: D1Database, topicId: unknown, now: number): Promise<boolean> {
    const id = Number(topicId);
    if (!Number.isInteger(id) || id <= 0)
        return false;
    const r: any = await db.prepare("UPDATE board_topics SET stage = 'cover', updated_at = ? WHERE id = ? AND stage = 'review' AND status = 'active'").bind(now, id).run();
    return Number(r?.meta?.changes || 0) > 0;
}
