import { seal, unseal, AI_PRESETS, type AiCfg } from "./wsAiMember";
import type { PlanCap, PlanMember } from "./wsAiPlan";
export type Capability = "translate" | "summarize" | "title" | "transcribe" | "image_generate";
export const CAPABILITIES: Capability[] = ["translate", "transcribe", "summarize", "title", "image_generate"];
export const CAP_KIND: Record<Capability, "text" | "audio" | "image"> = { translate: "text", summarize: "text", title: "text", transcribe: "audio", image_generate: "image" };
const TEXT_CAPS: Capability[] = ["translate", "summarize", "title"];
export function isCapability(x: unknown): x is Capability { return CAPABILITIES.includes(x as Capability); }
export const VENDOR_CAPS: Record<string, Capability[]> = {
    groq: ["translate", "summarize", "title", "transcribe"],
    openai: ["translate", "summarize", "title", "transcribe", "image_generate"],
    siliconflow: ["translate", "summarize", "title", "transcribe"],
    deepseek: TEXT_CAPS,
    gemini: ["translate", "summarize", "title", "image_generate"],
};
export function vendorCaps(vendor: string): Capability[] {
    return VENDOR_CAPS[vendor] || (AI_PRESETS[vendor] ? TEXT_CAPS : []);
}
export const AUDIO_MODEL: Record<string, string> = {
    groq: "whisper-large-v3-turbo",
    openai: "gpt-4o-mini-transcribe",
    siliconflow: "FunAudioLLM/SenseVoiceSmall",
};
export const VENDOR_INFO: Record<string, {
    keyUrl: string;
    free: boolean;
}> = {
    groq: { keyUrl: "https://console.groq.com/keys", free: true },
    siliconflow: { keyUrl: "https://cloud.siliconflow.cn/account/ak", free: true },
    openai: { keyUrl: "https://platform.openai.com/api-keys", free: false },
    deepseek: { keyUrl: "https://platform.deepseek.com/api_keys", free: false },
    gemini: { keyUrl: "https://aistudio.google.com/apikey", free: false },
};
export const IMAGE_MODEL: Record<string, string> = {
    openai: "gpt-image-1",
    gemini: "gemini-nano-banana-2.1",
};
const IMAGE_URL: Record<string, string> = {
    openai: "https://api.openai.com/v1/images/generations",
    gemini: "https://generativelanguage.googleapis.com/v1beta/interactions",
};
export type ImageTarget = {
    vendor: "openai" | "gemini";
    url: string;
    model: string;
    key: string;
};
export function imageTargetOf(cfg: AiCfg | null): ImageTarget | null {
    if (!cfg || !IMAGE_MODEL[cfg.vendor] || !IMAGE_URL[cfg.vendor])
        return null;
    return { vendor: cfg.vendor as "openai" | "gemini", url: IMAGE_URL[cfg.vendor], model: IMAGE_MODEL[cfg.vendor], key: cfg.apiKey };
}
export function imageVendors(): string[] { return Object.keys(IMAGE_MODEL); }
export type Price = {
    free: true;
} | {
    free?: false;
    perMin: number;
} | {
    free?: false;
    in: number;
    out: number;
    peak?: boolean;
} | {
    free?: false;
    perImage: number;
    size?: string;
} | {
    free?: false;
    in: number;
    out: number;
    image: true;
};
export const AUDIO_PRICE: Record<string, Price> = {
    "groq:whisper-large-v3-turbo": { perMin: 0.04 / 60 },
    "openai:gpt-4o-mini-transcribe": { perMin: 0.003 },
    "siliconflow:FunAudioLLM/SenseVoiceSmall": { free: true },
};
export const IMAGE_PRICE: Record<string, Price> = {
    "gemini:gemini-nano-banana-2.1": { perImage: 0.0504, size: "2K" },
    "openai:gpt-image-1": { in: 5, out: 40, image: true },
};
export const TEXT_PRICE: Record<string, Price> = {
    "openai:gpt-4.1-mini": { in: 0.4, out: 1.6 },
    "siliconflow:tencent/Hunyuan-MT-7B": { free: true },
    "deepseek:deepseek-flash": { in: 0.3, out: 1.2, peak: true },
};
export function priceOf(vendor: string, model: string, cap: Capability): Price | null {
    if (cap === "transcribe") {
        const m = AUDIO_MODEL[vendor];
        return m ? AUDIO_PRICE[`${vendor}:${m}`] || null : null;
    }
    if (cap === "image_generate") {
        const m = IMAGE_MODEL[vendor];
        return m ? IMAGE_PRICE[`${vendor}:${m}`] || null : null;
    }
    return TEXT_PRICE[`${vendor}:${model}`] || null;
}
export function priceRank(p: Price | null): number {
    if (!p)
        return Infinity;
    if ((p as any).free)
        return 0;
    if ("perMin" in p)
        return p.perMin;
    if ("perImage" in p)
        return p.perImage;
    if ("image" in p)
        return 1e6 + p.in + p.out;
    if ("in" in p)
        return p.in + p.out;
    return Infinity;
}
export const AI_KEYS_MAX = 20;
const LEGACY_CFG = "ws_own_llm";
export type AiKeyRow = {
    id: number;
    vendor: string;
    proto: string;
    base_url: string;
    model: string;
    key_enc: string;
    key_tail: string | null;
    label: string | null;
    legacy: number;
    created_at: number;
    updated_at: number;
};
export type AiKeyInfo = {
    id: number;
    vendor: string;
    label: string;
    model: string;
    tail: string;
    caps: Capability[];
    updatedAt: number;
};
async function rows(wdb: D1Database): Promise<AiKeyRow[]> {
    const r: any = await wdb.prepare("SELECT id, vendor, proto, base_url, model, key_enc, key_tail, label, legacy, created_at, updated_at FROM ws_ai_keys WHERE id > 0 ORDER BY id LIMIT ?").bind(AI_KEYS_MAX * 2).all().catch(() => null);
    return ((r?.results || []) as AiKeyRow[]);
}
function cfgOf(r: {
    vendor: string;
    proto: string;
    base_url: string;
    model: string;
}, apiKey: string): AiCfg {
    return { vendor: String(r.vendor), proto: r.proto === "anthropic" ? "anthropic" : "openai", baseUrl: String(r.base_url), model: String(r.model), apiKey };
}
const tailOf = (k: string) => String(k || "").slice(-4);
export async function listAiKeys(env: any, wdb: D1Database): Promise<AiKeyInfo[]> {
    const out: AiKeyInfo[] = [];
    for (const r of await rows(wdb)) {
        let tail = r.key_tail || "";
        if (!tail) {
            try {
                tail = tailOf(await unseal(env, r.key_enc));
                await wdb.prepare("UPDATE ws_ai_keys SET key_tail = ? WHERE id = ?").bind(tail, r.id).run();
            }
            catch {
                tail = "";
            }
        }
        out.push({ id: Number(r.id), vendor: String(r.vendor), label: String(r.label || ""), model: String(r.model), tail, caps: vendorCaps(String(r.vendor)), updatedAt: Number(r.updated_at) || 0 });
    }
    return out;
}
export function cleanLabel(x: unknown): string { return String(x ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 30); }
export async function addAiKey(env: any, wdb: D1Database, cfg: AiCfg, label?: unknown): Promise<{
    id: number;
} | {
    error: string;
}> {
    if ((await rows(wdb)).length >= AI_KEYS_MAX)
        return { error: `最多绑 ${AI_KEYS_MAX} 把钥匙，先删掉不用的` };
    const now = Date.now();
    const r = await wdb.prepare("INSERT INTO ws_ai_keys (vendor, proto, base_url, model, key_enc, key_tail, label, legacy, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)")
        .bind(cfg.vendor, cfg.proto, cfg.baseUrl, cfg.model, await seal(env, cfg.apiKey), tailOf(cfg.apiKey), cleanLabel(label) || null, now, now).run();
    return { id: Number((r as any)?.meta?.last_row_id || 0) };
}
export async function relabelAiKey(wdb: D1Database, id: number, label: unknown): Promise<boolean> {
    const r = await wdb.prepare("UPDATE ws_ai_keys SET label = ?, updated_at = ? WHERE id = ?").bind(cleanLabel(label) || null, Date.now(), id).run();
    return Number((r as any)?.meta?.changes || 0) > 0;
}
export async function deleteAiKey(wdb: D1Database, id: number): Promise<boolean> {
    const r: any = await wdb.prepare("SELECT id, legacy FROM ws_ai_keys WHERE id = ?").bind(id).first().catch(() => null);
    if (!r)
        return false;
    const st = [wdb.prepare("DELETE FROM ws_ai_capmap WHERE key_id = ?").bind(id), wdb.prepare("DELETE FROM ws_ai_keys WHERE id = ?").bind(id)];
    if (Number(r.legacy) === 1)
        st.push(wdb.prepare("DELETE FROM board_config WHERE k = ?").bind(LEGACY_CFG));
    await wdb.batch(st);
    return true;
}
export async function setCapChoice(wdb: D1Database, cap: Capability, keyId: number | null): Promise<{
    ok: true;
} | {
    error: string;
}> {
    if (keyId == null) {
        await wdb.prepare("DELETE FROM ws_ai_capmap WHERE capability = ?").bind(cap).run();
        return { ok: true };
    }
    const r: any = await wdb.prepare("SELECT vendor FROM ws_ai_keys WHERE id = ?").bind(keyId).first().catch(() => null);
    if (!r)
        return { error: "这把钥匙已经删了" };
    if (!vendorCaps(String(r.vendor)).includes(cap))
        return { error: "这家做不了这件事" };
    await wdb.prepare("INSERT INTO ws_ai_capmap (capability, key_id, plan_member, updated_at) VALUES (?, ?, NULL, ?) ON CONFLICT(capability) DO UPDATE SET key_id = excluded.key_id, plan_member = NULL, updated_at = excluded.updated_at").bind(cap, keyId, Date.now()).run()
        .catch(() => wdb.prepare("INSERT INTO ws_ai_capmap (capability, key_id, updated_at) VALUES (?, ?, ?) ON CONFLICT(capability) DO UPDATE SET key_id = excluded.key_id, updated_at = excluded.updated_at").bind(cap, keyId, Date.now()).run());
    return { ok: true };
}
export async function setCapPlan(c: {
    env: any;
    wdb: D1Database;
    ws: number;
}, cap: Capability, memberId: number): Promise<{
    ok: true;
} | {
    error: string;
}> {
    const P = await import("./wsAiPlan");
    const m = (await P.planMembers(c)).find((x) => x.memberId === memberId);
    if (!m || !P.usable(m, cap as PlanCap))
        return { error: "这个套餐现在用不了（不在线或没测过能做这件事）" };
    await c.wdb.prepare("INSERT INTO ws_ai_capmap (capability, key_id, plan_member, updated_at) VALUES (?, NULL, ?, ?) ON CONFLICT(capability) DO UPDATE SET key_id = NULL, plan_member = excluded.plan_member, updated_at = excluded.updated_at").bind(cap, memberId, Date.now()).run();
    return { ok: true };
}
async function capRow(wdb: D1Database, cap: string): Promise<{
    key: number | null;
    plan: number | null;
}> {
    const r: any = await wdb.prepare("SELECT key_id, plan_member FROM ws_ai_capmap WHERE capability = ?").bind(cap).first()
        .catch(() => wdb.prepare("SELECT key_id FROM ws_ai_capmap WHERE capability = ?").bind(cap).first().catch(() => null));
    return { key: r?.key_id == null ? null : Number(r.key_id), plan: r?.plan_member == null ? null : Number(r.plan_member) };
}
async function plansFor(c: {
    env: any;
    wdb: D1Database;
    ws: number;
    now?: () => number;
}, cap: string, skip: number[] = []): Promise<PlanMember[]> {
    const row = await capRow(c.wdb, cap);
    if (row.key != null && row.plan == null)
        return [];
    const P = await import("./wsAiPlan");
    const ranked = P.rankPlans(await P.planMembers(c), cap as PlanCap, await P.planOrder(c.wdb)).filter((m) => !skip.includes(m.memberId));
    const i = row.plan == null ? -1 : ranked.findIndex((m) => m.memberId === row.plan);
    return i > 0 ? [ranked[i], ...ranked.slice(0, i), ...ranked.slice(i + 1)] : ranked;
}
export function rankFor<T extends {
    id: number;
    vendor: string;
    model: string;
}>(keys: T[], cap: Capability): T[] {
    return keys.filter((k) => vendorCaps(k.vendor).includes(cap))
        .map((k) => ({ k, p: priceRank(priceOf(k.vendor, k.model, cap)) }))
        .sort((a, b) => (a.p - b.p) || (a.k.id - b.k.id)).map((x) => x.k);
}
export type PlanOpt = {
    memberId: number;
    label: string;
    kind: string;
    stale: boolean;
    testedAt: number;
};
export async function capOverview(env: any, wdb: D1Database, opts: {
    ws?: number | null;
    now?: () => number;
} = {}): Promise<Array<{
    cap: Capability;
    chosen: number | null;
    using: number | null;
    options: Array<{
        id: number;
        price: Price | null;
    }>;
    plans: PlanOpt[];
    chosenPlan: number | null;
    usingPlan: number | null;
    planNo: Array<{
        label: string;
        error: string;
        testedAt: number;
    }>;
    planUntested: string[];
}>> {
    const keys = await listAiKeys(env, wdb);
    const P = await import("./wsAiPlan");
    const ctx = { env, wdb, ws: Number(opts.ws || 0), now: opts.now };
    const members = ctx.ws > 0 ? await P.planMembers(ctx) : [];
    const out = [];
    for (const cap of CAPABILITIES) {
        const ranked = rankFor(keys, cap);
        const row = await capRow(wdb, cap);
        const chosen = row.key;
        const valid = chosen != null && ranked.some((k) => k.id === chosen) ? chosen : null;
        const plans = ctx.ws > 0 ? await plansFor(ctx, cap) : [];
        const allPlans = ctx.ws > 0 ? P.rankPlans(members, cap as PlanCap, await P.planOrder(wdb)) : [];
        const keyPicked = row.key != null && row.plan == null && valid != null;
        out.push({ cap, chosen: valid, using: valid ?? (ranked[0]?.id ?? null), options: ranked.map((k) => ({ id: k.id, price: priceOf(k.vendor, k.model, cap) })),
            plans: allPlans.map((m) => ({ memberId: m.memberId, label: P.planLabel(m), kind: m.kind, stale: !!m.caps[cap as PlanCap]?.stale, testedAt: m.caps[cap as PlanCap]?.testedAt || 0 })),
            chosenPlan: row.plan != null && allPlans.some((m) => m.memberId === row.plan) ? row.plan : null,
            usingPlan: keyPicked ? null : (plans[0]?.memberId ?? null),
            planNo: members.filter((m) => m.caps[cap as PlanCap] && !m.caps[cap as PlanCap]!.ok).map((m) => ({ label: P.planLabel(m), error: m.caps[cap as PlanCap]!.error, testedAt: m.caps[cap as PlanCap]!.testedAt })),
            planUntested: members.filter((m) => !m.caps[cap as PlanCap]).map((m) => P.planLabel(m)) });
    }
    return out;
}
export async function planOverview(env: any, wdb: D1Database, ws: number): Promise<{
    members: Array<Omit<PlanMember, "caps"> & {
        label: string;
        caps: PlanMember["caps"];
    }>;
    order: number[];
    hasAi: boolean;
    capList: readonly string[];
}> {
    const P = await import("./wsAiPlan");
    const ms = ws > 0 ? await P.planMembers({ env, wdb, ws }) : [];
    return { members: ms.map((m) => ({ ...m, label: P.planLabel(m) })), order: await P.planOrder(wdb), hasAi: await P.hasAiMember(wdb), capList: P.PLAN_CAPS };
}
export async function probeKeys(env: any, wdb: D1Database, fetchImpl: typeof fetch = fetch): Promise<Array<{
    id: number;
    vendor: string;
    label: string;
    ok: boolean;
    error: string;
}>> {
    const out = [];
    for (const r of await rows(wdb)) {
        let ok = false, error = "";
        try {
            const cfg = cfgOf(r, await unseal(env, r.key_enc));
            const url = `${cfg.baseUrl.replace(/\/+$/, "")}/models`;
            const headers: Record<string, string> = cfg.proto === "anthropic" ? { "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01" } : { authorization: `Bearer ${cfg.apiKey}` };
            const ac = new AbortController();
            const tm = setTimeout(() => ac.abort(), 8000);
            try {
                const res = await fetchImpl(url, { method: "GET", headers, signal: ac.signal });
                ok = res.ok;
                if (!ok)
                    error = res.status === 401 || res.status === 403 ? `钥匙不对或没权限（${res.status}）` : `连不上（${res.status}）`;
            }
            finally {
                clearTimeout(tm);
            }
        }
        catch (e: any) {
            error = e?.name === "AbortError" ? "8 秒没响应" : `连不上：${String(e?.message || e).slice(0, 120)}`;
        }
        out.push({ id: Number(r.id), vendor: String(r.vendor), label: String(r.label || ""), ok, error });
    }
    return out;
}
export type AudioTarget = {
    url: string;
    model: string;
    key: string;
};
export type KeyPick = {
    type: "key";
    id: number | null;
    cfg: AiCfg;
    audio: AudioTarget | null;
    image?: ImageTarget | null;
} | {
    type: "hq";
} | {
    type: "plan";
    memberId: number;
    label: string;
    kind: string;
    stale: boolean;
} | null;
export function audioTargetOf(cfg: AiCfg | null): AudioTarget | null {
    const m = cfg ? AUDIO_MODEL[cfg.vendor] : "";
    return cfg && m ? { url: `${cfg.baseUrl.replace(/\/+$/, "")}/audio/transcriptions`, model: m, key: cfg.apiKey } : null;
}
export async function keyForCapability(env: any, wdb: D1Database, cap: Capability | PlanCap, opts: {
    ws: number | null | undefined;
    canWait?: boolean;
    skipPlans?: number[];
    now?: () => number;
}): Promise<KeyPick> {
    if (!opts.ws) {
        if (cap === "transcribe")
            return { type: "hq" };
        if (cap !== "image_generate" || !opts.canWait)
            return null;
        const p = (await plansFor({ env, wdb, ws: 0, now: opts.now }, cap, opts.skipPlans || []))[0];
        return p ? { type: "plan", memberId: p.memberId, label: (await import("./wsAiPlan")).planLabel(p), kind: p.kind, stale: !!p.caps[cap as PlanCap]?.stale } : null;
    }
    if (opts.canWait) {
        const p = (await plansFor({ env, wdb, ws: Number(opts.ws), now: opts.now }, cap, opts.skipPlans || []))[0];
        if (p)
            return { type: "plan", memberId: p.memberId, label: (await import("./wsAiPlan")).planLabel(p), kind: p.kind, stale: !!p.caps[cap as PlanCap]?.stale };
    }
    if (!isCapability(cap))
        return null;
    const all = await rows(wdb);
    const ranked = rankFor(all.map((r) => ({ ...r, id: Number(r.id), vendor: String(r.vendor), model: String(r.model) })), cap);
    const chosen = (await capRow(wdb, cap)).key;
    const order = chosen != null && ranked.some((r) => r.id === chosen) ? [ranked.find((r) => r.id === chosen)!, ...ranked.filter((r) => r.id !== chosen)] : ranked;
    for (const r of order) {
        try {
            const cfg = cfgOf(r, await unseal(env, r.key_enc));
            return { type: "key", id: r.id, cfg, audio: cap === "transcribe" ? audioTargetOf(cfg) : null, ...(cap === "image_generate" ? { image: imageTargetOf(cfg) } : {}) };
        }
        catch { }
    }
    const m: any = await wdb.prepare("SELECT a.vendor, a.proto, a.base_url, a.model, a.llm_key_enc FROM ws_ai_members a JOIN board_members m ON m.id = a.member_id WHERE m.status = 'active' AND a.llm_key_enc IS NOT NULL AND a.llm_key_enc <> '' ORDER BY a.updated_at DESC LIMIT 1").first().catch(() => null);
    if (!m || !vendorCaps(String(m.vendor)).includes(cap))
        return ossServerKey(env, cap);
    try {
        const cfg = cfgOf(m, await unseal(env, String(m.llm_key_enc)));
        return { type: "key", id: null, cfg, audio: cap === "transcribe" ? audioTargetOf(cfg) : null, ...(cap === "image_generate" ? { image: imageTargetOf(cfg) } : {}) };
    }
    catch {
        return null;
    }
}
declare const __OSS__: boolean | undefined;
function ossServerKey(env: any, cap: Capability): KeyPick {
    ;
    const a = env?.OSS_AI;
    if (!a || !a.apiKey)
        return null;
    const vendor = a.proto === "anthropic" ? "claude" : a.official ? "openai" : "custom";
    if (!(vendor === "custom" ? TEXT_CAPS : vendorCaps(vendor)).includes(cap))
        return null;
    const cfg: AiCfg = { vendor, proto: a.proto, baseUrl: a.baseUrl, model: a.model, apiKey: a.apiKey };
    return { type: "key", id: null, cfg, audio: cap === "transcribe" ? audioTargetOf(cfg) : null, ...(cap === "image_generate" ? { image: imageTargetOf(cfg) } : {}) };
}
export function pickCfg(p: KeyPick): AiCfg | null { return p && p.type === "key" ? p.cfg : null; }
export function pickAudio(p: KeyPick): AudioTarget | null { return p && p.type === "key" ? p.audio : null; }
export function pickImage(p: KeyPick): ImageTarget | null { return p && p.type === "key" ? p.image || null : null; }
export function keyLabel(p: KeyPick): string {
    if (!p || p.type !== "key")
        return "";
    return AI_PRESETS[p.cfg.vendor]?.label || p.cfg.vendor;
}
export async function startCapability(env: any, wdb: D1Database, ws: number, cap: Capability | PlanCap, input: {
    inputFile?: unknown;
    params?: unknown;
    by?: number | null;
    noPlan?: boolean;
}, now?: () => number): Promise<{
    type: "task";
    task: number;
    plan: string;
} | {
    type: "key";
    pick: KeyPick;
    note: string;
} | {
    type: "none";
}> {
    if (input.noPlan) {
        const k = await keyForCapability(env, wdb, cap, { ws });
        return k ? { type: "key", pick: k, note: "" } : { type: "none" };
    }
    const P = await import("./wsAiPlan");
    const skip: number[] = [];
    for (let i = 0; i < 5; i++) {
        const p = await keyForCapability(env, wdb, cap, { ws, canWait: true, skipPlans: skip, now });
        if (!p)
            return { type: "none" };
        if (p.type !== "plan")
            return { type: "key", pick: p, note: "" };
        const m = (await P.planMembers({ env, wdb, ws, now })).find((x) => x.memberId === p.memberId)!;
        const task = await P.createTask(wdb, { memberId: p.memberId, cap: cap as PlanCap, inputFile: input.inputFile, params: input.params, by: input.by ?? null, now: now ? now() : Date.now() });
        const w = await P.wakeForTask({ env, wdb, ws, now }, m, task, cap as PlanCap, input.by ?? null);
        if (w.woke)
            return { type: "task", task, plan: p.label };
        await wdb.prepare("UPDATE ws_ai_tasks SET status = 'expired' WHERE id = ?").bind(task).run();
        skip.push(p.memberId);
    }
    const k = await keyForCapability(env, wdb, cap, { ws });
    return k ? { type: "key", pick: k, note: "" } : { type: "none" };
}
export async function finishCapability(env: any, wdb: D1Database, ws: number, cap: Capability | PlanCap, task: number, now?: () => number): Promise<{
    type: "pending";
} | {
    type: "done";
    text: string | null;
    file: number | null;
    via: string;
} | {
    type: "key";
    pick: KeyPick;
    note: string;
} | {
    type: "none";
    note: string;
}> {
    const P = await import("./wsAiPlan");
    const s = await P.settleTask({ env, wdb, ws, now }, task);
    if (s.state === "pending")
        return { type: "pending" };
    if (s.state === "done")
        return { type: "done", text: s.text, file: s.file, via: s.via };
    const k = await keyForCapability(env, wdb, cap, { ws });
    if (!k)
        return { type: "none", note: P.fallbackNote("", { reason: s.reason, plan: s.plan, error: s.error }).replace(/^这次用的是「」钥匙，因为/, "没有能用的钥匙，而且") };
    return { type: "key", pick: k, note: P.fallbackNote(keyLabel(k), { reason: s.reason, plan: s.plan, error: s.error }) };
}
