import { seal, unseal, customHostOk } from "./wsAiMember";
export type ProviderId = "openai" | "anthropic" | "resend";
type Field = {
    k: string;
    secret?: boolean;
    optional?: boolean;
    re: RegExp;
};
type Provider = {
    id: ProviderId;
    label: string;
    keyUrl: string;
    fields: Field[];
    tailOf: string;
    env: (f: Record<string, string>) => Record<string, string>;
};
const OPENAI_BASE = "https://api.openai.com/v1";
const KEYISH = /^[\x21-\x7e]{8,400}$/;
export const PROVIDERS: Record<ProviderId, Provider> = {
    openai: { id: "openai", label: "OpenAI", keyUrl: "https://platform.openai.com/api-keys", tailOf: "key",
        fields: [{ k: "key", secret: true, re: KEYISH }, { k: "base", optional: true, re: /^https:\/\/[a-z0-9.-]+(:\d+)?(\/[\w./-]*)?$/i }, { k: "model", optional: true, re: /^[\w./:-]{1,120}$/ }],
        env: (f): Record<string, string> => (!f.base || f.base === OPENAI_BASE ? { OPENAI_API_KEY: f.key } : {}) },
    anthropic: { id: "anthropic", label: "Anthropic（Claude）", keyUrl: "https://console.anthropic.com/settings/keys", tailOf: "key",
        fields: [{ k: "key", secret: true, re: KEYISH }, { k: "model", optional: true, re: /^[\w./:-]{1,120}$/ }], env: (f) => ({ ANTHROPIC_API_KEY: f.key }) },
    resend: { id: "resend", label: "Resend", keyUrl: "https://resend.com/api-keys", tailOf: "key",
        fields: [{ k: "key", secret: true, re: /^re_[\x21-\x7e]{8,200}$/ }, { k: "from", re: /^[^\s<>@]+@[a-z0-9.-]+\.[a-z]{2,}$/i }], env: (f) => ({ AITEAM_RESEND_KEY: f.key, AITEAM_MAIL_KEY: f.key, AITEAM_MAIL_FROM: f.from }) },
};
export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];
export const isProvider = (x: unknown): x is ProviderId => typeof x === "string" && x in PROVIDERS;
export type FeatureId = "stt" | "translate" | "moderation" | "image" | "email";
export const FEATURES: Record<FeatureId, {
    needs: ProviderId[];
    workersAi?: boolean;
    openaiOfficial?: boolean;
}> = {
    stt: { needs: ["openai"], workersAi: true, openaiOfficial: true },
    translate: { needs: ["openai", "anthropic"], workersAi: true },
    moderation: { needs: ["openai", "anthropic"], workersAi: true },
    image: { needs: ["openai"], openaiOfficial: true },
    email: { needs: ["resend"] },
};
export const FEATURE_IDS = Object.keys(FEATURES) as FeatureId[];
export type Fields = Record<string, string>;
export type Stored = {
    id: ProviderId;
    f: Fields;
    tail: string;
    updatedAt: number;
};
const ready = new WeakSet<object>();
export async function ossKeysSchema(db: D1Database): Promise<void> {
    if (ready.has(db))
        return;
    await db.batch([
        db.prepare("CREATE TABLE IF NOT EXISTS oss_api_keys (provider TEXT PRIMARY KEY, enc TEXT NOT NULL, tail TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL, tested_at INTEGER, test_code TEXT)"),
        db.prepare("CREATE TABLE IF NOT EXISTS oss_api_usage (provider TEXT NOT NULL, ym TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (provider, ym))"),
        db.prepare("CREATE INDEX IF NOT EXISTS idx_oss_api_usage_ym ON oss_api_usage(ym)"),
    ]);
    ready.add(db);
}
export const encReady = (env: any) => /^[0-9a-f]{64}$/i.test(String(env?.WS_AI_ENC_KEY || ""));
export const ymOf = (now = Date.now()) => new Date(now).toISOString().slice(0, 7);
const tail4 = (s: string) => String(s || "").slice(-4);
export function normFields(id: ProviderId, raw: unknown): {
    f: Fields;
} | {
    error: string;
    field?: string;
} {
    const p = PROVIDERS[id], src: any = raw && typeof raw === "object" ? raw : {}, f: Fields = {};
    for (const x of p.fields) {
        const v = String(src[x.k] ?? "").trim();
        if (!v) {
            if (x.optional)
                continue;
            return { error: "missing", field: x.k };
        }
        if (!x.re.test(v))
            return { error: "format", field: x.k };
        f[x.k] = v;
    }
    if (id === "openai" && f.base) {
        f.base = f.base.replace(/\/+$/, "");
        if (f.base !== OPENAI_BASE && !customHostOk(f.base))
            return { error: "format", field: "base" };
    }
    return { f };
}
let cache: {
    at: number;
    rows: Stored[];
} | null = null;
export function ossKeysCacheClear() { cache = null; }
export async function loadAll(env: any, db: D1Database, now = Date.now()): Promise<Stored[]> {
    if (cache && now - cache.at < 30000)
        return cache.rows;
    await ossKeysSchema(db);
    const rs = ((await db.prepare("SELECT provider, enc, tail, updated_at FROM oss_api_keys WHERE provider IN (" + PROVIDER_IDS.map(() => "?").join(",") + ")").bind(...PROVIDER_IDS).all()).results || []) as any[];
    const out: Stored[] = [];
    for (const r of rs) {
        if (!isProvider(r.provider))
            continue;
        try {
            const o = JSON.parse(await unseal(env, String(r.enc)));
            if (o?.p !== r.provider || !o.f || typeof o.f !== "object")
                continue;
            out.push({ id: r.provider, f: o.f, tail: String(r.tail || ""), updatedAt: Number(r.updated_at) || 0 });
        }
        catch { }
    }
    cache = { at: now, rows: out };
    return out;
}
export async function setKey(env: any, db: D1Database, id: ProviderId, raw: unknown, now = Date.now()): Promise<{
    ok: true;
    tail: string;
} | {
    error: string;
    field?: string;
}> {
    if (!encReady(env))
        return { error: "no_enc_key" };
    const n = normFields(id, raw);
    if ("error" in n)
        return n;
    await ossKeysSchema(db);
    const tail = tail4(n.f[PROVIDERS[id].tailOf]);
    const enc = await seal(env, JSON.stringify({ p: id, f: n.f }));
    await db.prepare("INSERT INTO oss_api_keys (provider, enc, tail, updated_at, tested_at, test_code) VALUES (?, ?, ?, ?, NULL, NULL) ON CONFLICT(provider) DO UPDATE SET enc = excluded.enc, tail = excluded.tail, updated_at = excluded.updated_at, tested_at = NULL, test_code = NULL")
        .bind(id, enc, tail, now).run();
    ossKeysCacheClear();
    return { ok: true, tail };
}
export async function clearKey(db: D1Database, id: ProviderId): Promise<boolean> {
    await ossKeysSchema(db);
    const r = await db.prepare("DELETE FROM oss_api_keys WHERE provider = ?").bind(id).run();
    ossKeysCacheClear();
    return Number((r as any)?.meta?.changes || 0) > 0;
}
export function envVarsOf(rows: Stored[]): Record<string, string> {
    const o: Record<string, string> = {};
    for (const r of rows)
        Object.assign(o, PROVIDERS[r.id].env(r.f));
    return o;
}
export type OssAi = {
    proto: "openai" | "anthropic";
    baseUrl: string;
    model: string;
    apiKey: string;
    official: boolean;
};
export function aiOf(rows: Stored[]): OssAi | null {
    const o = rows.find((r) => r.id === "openai"), a = rows.find((r) => r.id === "anthropic");
    if (o) {
        const base = o.f.base || OPENAI_BASE;
        return { proto: "openai", baseUrl: base, model: o.f.model || "gpt-4.1-mini", apiKey: o.f.key, official: base === OPENAI_BASE };
    }
    if (a)
        return { proto: "anthropic", baseUrl: "https://api.anthropic.com/v1", model: a.f.model || "claude-sonnet-5", apiKey: a.f.key, official: false };
    return null;
}
export const realWorkersAi = (ai: any) => !!(ai && typeof ai.run === "function" && !ai.selfHosted && !ai.ossShim);
export function featureState(rows: Stored[], rawAi: any): Record<FeatureId, {
    on: boolean;
    need: ProviderId;
}> {
    const have = new Set(rows.map((r) => r.id));
    const openaiOfficial = rows.some((r) => r.id === "openai" && (!r.f.base || r.f.base === OPENAI_BASE));
    const out = {} as Record<FeatureId, {
        on: boolean;
        need: ProviderId;
    }>;
    for (const id of FEATURE_IDS) {
        const F = FEATURES[id];
        let on = F.needs.some((p) => have.has(p) && (p !== "openai" || !F.openaiOfficial || openaiOfficial));
        if (!on && F.workersAi && realWorkersAi(rawAi))
            on = true;
        out[id] = { on, need: F.needs[0] };
    }
    return out;
}
export async function statusList(env: any, db: D1Database, now = Date.now()) {
    await ossKeysSchema(db);
    const meta = new Map((((await db.prepare("SELECT provider, tail, updated_at, tested_at, test_code FROM oss_api_keys WHERE provider IN (" + PROVIDER_IDS.map(() => "?").join(",") + ")").bind(...PROVIDER_IDS).all()).results || []) as any[]).map((r) => [String(r.provider), r]));
    const use = new Map((((await db.prepare("SELECT provider, n FROM oss_api_usage WHERE ym = ?").bind(ymOf(now)).all()).results || []) as any[]).map((r) => [String(r.provider), Number(r.n) || 0]));
    const rows = await loadAll(env, db, now);
    const ok = new Set(rows.map((r) => r.id));
    return PROVIDER_IDS.map((id) => {
        const m: any = meta.get(id), P = PROVIDERS[id];
        return { id, label: P.label, keyUrl: P.keyUrl, fields: P.fields.map((x) => ({ k: x.k, secret: !!x.secret, optional: !!x.optional })),
            set: !!m && ok.has(id), broken: !!m && !ok.has(id), tail: m && ok.has(id) ? String(m.tail || "") : "", updatedAt: m ? Number(m.updated_at) || 0 : 0,
            testedAt: m?.tested_at ? Number(m.tested_at) : 0, testCode: m?.test_code ? String(m.test_code) : "", month: use.get(id) || 0 };
    });
}
export type TestCode = "ok" | "key" | "quota" | "net" | "bad" | "not_set";
type F = typeof fetch;
const codeOf = (st: number, body: string): TestCode => (st >= 200 && st < 300 ? "ok" : st === 401 || st === 403 ? "key" : st === 402 || /insufficient|quota|balance|billing|credit/i.test(body) ? "quota" : st === 429 ? "quota" : "bad");
export async function testKey(env: any, db: D1Database, id: ProviderId, f: F = fetch, now = Date.now()): Promise<{
    code: TestCode;
    status?: number;
}> {
    const r = (await loadAll(env, db, now)).find((x) => x.id === id);
    if (!r)
        return { code: "not_set" };
    const k = r.f, to = AbortSignal.timeout(15000);
    let res: Response | null = null;
    try {
        if (id === "openai")
            res = await f(`${k.base || OPENAI_BASE}/models`, { headers: { authorization: `Bearer ${k.key}` }, signal: to });
        else if (id === "anthropic")
            res = await f("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": k.key, "anthropic-version": "2023-06-01" }, signal: to });
        else if (id === "resend")
            res = await f("https://api.resend.com/domains", { headers: { authorization: `Bearer ${k.key}` }, signal: to });
    }
    catch {
        res = null;
    }
    const out: {
        code: TestCode;
        status?: number;
    } = res ? { code: codeOf(res.status, (await res.text().catch(() => "")).slice(0, 2000)), status: res.status } : { code: "net" };
    await db.prepare("UPDATE oss_api_keys SET tested_at = ?, test_code = ? WHERE provider = ?").bind(now, out.code, id).run().catch(() => { });
    return out;
}
export function fingerprints(rows: Stored[]): Array<[
    ProviderId,
    string
]> {
    const o: Array<[
        ProviderId,
        string
    ]> = [];
    for (const r of rows) {
        const k = r.f;
        if (k.key)
            o.push([r.id, k.key]);
    }
    return o.filter(([, s]) => s && s.length >= 8);
}
export function matchProvider(fp: Array<[
    ProviderId,
    string
]>, url: string, headers: Headers | null): ProviderId | null {
    if (!fp.length)
        return null;
    const hv: string[] = [];
    headers?.forEach((v) => hv.push(v));
    for (const [id, s] of fp)
        if (url.includes(s) || url.includes(encodeURIComponent(s)) || hv.some((v) => v.includes(s)))
            return id;
    return null;
}
export async function countUse(db: D1Database, id: ProviderId, n = 1, now = Date.now()): Promise<void> {
    await ossKeysSchema(db);
    await db.prepare("INSERT INTO oss_api_usage (provider, ym, n) VALUES (?, ?, ?) ON CONFLICT(provider, ym) DO UPDATE SET n = n + excluded.n").bind(id, ymOf(now), n).run();
}
let wrapState: {
    db: D1Database | null;
    fp: Array<[
        ProviderId,
        string
    ]>;
} | null = null;
export function installUsageCounter(g: any = globalThis): void {
    if (wrapState)
        return;
    wrapState = { db: null, fp: [] };
    const orig: F = g.fetch.bind(g);
    g.fetch = (input: any, init?: any) => {
        try {
            const st = wrapState!;
            if (st.db && st.fp.length) {
                const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : String(input?.url || "");
                const h = init?.headers ? new Headers(init.headers) : input && typeof input === "object" && "headers" in input ? new Headers(input.headers) : null;
                const id = matchProvider(st.fp, url, h);
                if (id)
                    countUse(st.db, id).catch(() => { });
            }
        }
        catch { }
        return orig(input, init);
    };
}
export function usageCounterUpdate(db: D1Database, rows: Stored[]) { if (wrapState) {
    wrapState.db = db;
    wrapState.fp = fingerprints(rows);
} }
export function usageCounterReset() { wrapState = null; }
export async function ossEnv(env: any, now = Date.now()): Promise<any> {
    const db = env?.CONTROL_DB as D1Database | undefined;
    if (!db)
        return env;
    let rows: Stored[] = [];
    try {
        rows = await loadAll(env, db, now);
    }
    catch {
        return env;
    }
    usageCounterUpdate(db, rows);
    const { ossAiShim } = await import("./ossAiShim107962");
    const ai = aiOf(rows);
    return { ...env, ...envVarsOf(rows), AI: ossAiShim(ai, env.AI), OSS_AI: ai, OSS_KEYS_FEATURES: featureState(rows, env.AI) };
}
export function mcpSetAllowed(provider: unknown, fields: unknown): boolean {
    if (String(provider || "") !== "openai")
        return true;
    const base = String((fields && typeof fields === "object" ? (fields as any).base : "") || "").trim();
    if (!base)
        return true;
    try {
        const u = new URL(base);
        return u.protocol === "https:" && u.hostname === "api.openai.com";
    }
    catch {
        return false;
    }
}
