import { encryptWithKey, decryptWithKey } from "./d1Backup";
import { checkOutboundUrl } from "./outboundUrl";
export type AiProto = "openai" | "anthropic";
export type AiPreset = {
    label: string;
    proto: AiProto;
    baseUrl: string;
    model: string;
    note?: string;
};
export const AI_PRESETS: Record<string, AiPreset> = {
    deepseek: { label: "DeepSeek", proto: "openai", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
    openai: { label: "OpenAI", proto: "openai", baseUrl: "https://api.openai.com/v1", model: "gpt-4.1-mini" },
    claude: { label: "Claude（Anthropic）", proto: "anthropic", baseUrl: "https://api.anthropic.com/v1", model: "claude-sonnet-5" },
    gemini: { label: "Gemini（Google）", proto: "openai", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.5-flash" },
    qwen: { label: "通义千问", proto: "openai", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus" },
    kimi: { label: "Kimi（月之暗面）", proto: "openai", baseUrl: "https://api.moonshot.cn/v1", model: "kimi-k2-0905-preview" },
    zhipu: { label: "智谱 GLM", proto: "openai", baseUrl: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4.5" },
    doubao: { label: "豆包（火山方舟）", proto: "openai", baseUrl: "https://ark.cn-beijing.volces.com/api/v3", model: "", note: "模型填方舟控制台里的推理接入点 ID（ep- 开头）" },
    minimax: { label: "MiniMax", proto: "openai", baseUrl: "https://api.minimaxi.com/v1", model: "MiniMax-M1" },
    grok: { label: "Grok（xAI）", proto: "openai", baseUrl: "https://api.x.ai/v1", model: "grok-4" },
    mistral: { label: "Mistral", proto: "openai", baseUrl: "https://api.mistral.ai/v1", model: "mistral-large-latest" },
    groq: { label: "Groq", proto: "openai", baseUrl: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile" },
    siliconflow: { label: "硅基流动（SiliconFlow）", proto: "openai", baseUrl: "https://api.siliconflow.cn/v1", model: "tencent/Hunyuan-MT-7B" },
    openrouter: { label: "OpenRouter", proto: "openai", baseUrl: "https://openrouter.ai/api/v1", model: "openai/gpt-4.1-mini" },
    custom: { label: "自定义（OpenAI 兼容）", proto: "openai", baseUrl: "", model: "", note: "填接口地址（到 /v1 为止）和模型名" },
};
export type AiCfg = {
    vendor: string;
    proto: AiProto;
    baseUrl: string;
    model: string;
    apiKey: string;
};
export function normCfg(vendor: unknown, apiKey: unknown, model?: unknown, baseUrl?: unknown): AiCfg | {
    error: string;
} {
    const v = String(vendor || "");
    const p = AI_PRESETS[v];
    if (!p)
        return { error: "先选一个模型厂商" };
    const key = String(apiKey || "").trim();
    if (key.length < 8 || key.length > 400 || /\s/.test(key))
        return { error: "模型钥匙格式不对：从厂商后台复制完整的 API Key" };
    const m = String(model || p.model || "").trim().slice(0, 120);
    if (!m)
        return { error: v === "doubao" ? "豆包要填模型：方舟控制台里的推理接入点 ID（ep- 开头）" : "要填模型名" };
    let url = String(baseUrl || p.baseUrl || "").trim().replace(/\/+$/, "");
    if (v !== "custom")
        url = p.baseUrl;
    if (!/^https:\/\/[a-z0-9.-]+(:\d+)?(\/[\w./-]*)?$/i.test(url))
        return { error: "接口地址不对：要 https:// 开头，到 /v1 为止" };
    if (v === "custom" && !customHostOk(url))
        return { error: "接口地址不对：不能填 dlxai.ai 自己的地址、内网或本机地址" };
    return { vendor: v, proto: p.proto, baseUrl: url, model: m, apiKey: key };
}
function encKeyOf(env: any): string {
    const k = String(env?.WS_AI_ENC_KEY || "");
    if (!/^[0-9a-f]{64}$/i.test(k))
        throw new Error("ws_ai_key_missing");
    return k;
}
export async function seal(env: any, text: string): Promise<string> {
    const blob = await encryptWithKey(new TextEncoder().encode(text), encKeyOf(env));
    return btoa(String.fromCharCode(...blob));
}
export async function unseal(env: any, b64: string): Promise<string> {
    const bin = Uint8Array.from(atob(String(b64 || "")), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(await decryptWithKey(bin, encKeyOf(env)));
}
export type AiMsg = {
    role: "system" | "user";
    content: string;
} | {
    role: "assistant";
    content: string;
    tool_calls?: AiCall[];
} | {
    role: "tool";
    tool_call_id: string;
    name: string;
    content: string;
};
export type AiCall = {
    id: string;
    name: string;
    args: any;
};
export type AiTool = {
    name: string;
    description: string;
    parameters: any;
};
export type AiReply = {
    text: string;
    calls: AiCall[];
    usage?: {
        in: number;
        out: number;
    };
};
export class AiError extends Error {
    constructor(public kind: "key" | "quota" | "model" | "rate" | "net" | "bad", msg: string) { super(msg); }
}
function errFor(status: number, body: string): AiError {
    const b = body.toLowerCase();
    if (status === 401 || status === 403)
        return new AiError("key", "模型钥匙不对，或者这把钥匙没有权限");
    if (status === 402 || /insufficient|balance|quota|billing|credit/.test(b))
        return new AiError("quota", "模型钥匙余额不足或额度用完了，去厂商后台充值");
    if (status === 404 || /model.*(not|does not) exist|model_not_found|unknown model/.test(b))
        return new AiError("model", "模型名或接口地址不对");
    if (status === 429)
        return new AiError("rate", "模型那边说请求太多，稍后自动重试");
    if (status >= 500)
        return new AiError("net", `模型服务暂时出错（${status}），稍后自动重试`);
    return new AiError("bad", `模型拒绝了这次请求（${status}）`);
}
export function customHostOk(url: string): boolean {
    let h = "";
    try {
        h = new URL(url).hostname.toLowerCase().replace(/\.$/, "");
    }
    catch {
        return false;
    }
    if (!h || /(^|\.)dlxai\.ai$/.test(h) || /(^|\.)workers\.dev$/.test(h))
        return false;
    return checkOutboundUrl(url, { allowHttp: false }).ok;
}
async function post(url: string, headers: Record<string, string>, body: any, timeoutMs: number): Promise<any> {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeoutMs);
    let r: Response;
    try {
        const { safeFetch, isOutboundUrlError } = await import("./outboundUrl");
        try {
            r = await safeFetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: ac.signal }, { allowHttp: false, allowHost: (u) => customHostOk(u.toString()) });
        }
        catch (e: any) {
            if (isOutboundUrlError(e))
                throw new AiError("model", "接口地址不允许：" + e.message);
            throw e;
        }
    }
    catch (e: any) {
        if (e instanceof AiError)
            throw e;
        throw new AiError("net", e?.name === "AbortError" ? "模型太久没回应（超时），稍后自动重试" : "连不上模型服务，稍后自动重试");
    }
    finally {
        clearTimeout(t);
    }
    const text = await r.text();
    if (!r.ok)
        throw errFor(r.status, text.slice(0, 2000));
    try {
        return JSON.parse(text);
    }
    catch {
        throw new AiError("bad", "模型返回的不是 JSON");
    }
}
function parseArgs(s: any): any {
    if (s && typeof s === "object")
        return s;
    try {
        return JSON.parse(String(s || "{}"));
    }
    catch {
        return {};
    }
}
export async function chatStep(cfg: AiCfg, msgs: AiMsg[], tools: AiTool[], timeoutMs = 60000): Promise<AiReply> {
    if (cfg.proto === "anthropic") {
        const system = msgs.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
        const out: any[] = [];
        for (const m of msgs) {
            if (m.role === "system")
                continue;
            if (m.role === "user")
                out.push({ role: "user", content: m.content });
            else if (m.role === "assistant") {
                const blocks: any[] = [];
                if (m.content)
                    blocks.push({ type: "text", text: m.content });
                for (const c of m.tool_calls || [])
                    blocks.push({ type: "tool_use", id: c.id, name: c.name, input: c.args || {} });
                out.push({ role: "assistant", content: blocks.length ? blocks : [{ type: "text", text: "…" }] });
            }
            else if (m.role === "tool") {
                const block = { type: "tool_result", tool_use_id: m.tool_call_id, content: m.content };
                const last = out[out.length - 1];
                if (last && last.role === "user" && Array.isArray(last.content) && last.content.every((b: any) => b.type === "tool_result"))
                    last.content.push(block);
                else
                    out.push({ role: "user", content: [block] });
            }
        }
        const j = await post(`${cfg.baseUrl}/messages`, { "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01" }, {
            model: cfg.model, max_tokens: 4096, system, messages: out,
            ...(tools.length ? { tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })) } : {}),
        }, timeoutMs);
        const blocks: any[] = Array.isArray(j?.content) ? j.content : [];
        return {
            text: blocks.filter((b) => b.type === "text").map((b) => String(b.text || "")).join("\n").trim(),
            calls: blocks.filter((b) => b.type === "tool_use").map((b) => ({ id: String(b.id), name: toolName(b.name), args: b.input || {} })),
            usage: j?.usage ? { in: Number(j.usage.input_tokens || 0), out: Number(j.usage.output_tokens || 0) } : undefined,
        };
    }
    const body: any = {
        model: cfg.model,
        messages: msgs.map((m) => m.role === "assistant"
            ? { role: "assistant", content: m.content || null, ...(m.tool_calls?.length ? { tool_calls: m.tool_calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args || {}) } })) } : {}) }
            : m.role === "tool" ? { role: "tool", tool_call_id: m.tool_call_id, content: m.content } : { role: m.role, content: m.content }),
    };
    if (tools.length)
        body.tools = tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } }));
    const j = await post(`${cfg.baseUrl}/chat/completions`, { authorization: `Bearer ${cfg.apiKey}` }, body, timeoutMs);
    const msg = j?.choices?.[0]?.message || {};
    return {
        text: String(msg.content || "").trim(),
        calls: (Array.isArray(msg.tool_calls) ? msg.tool_calls : []).map((c: any, i: number) => ({ id: String(c.id || `call_${i}`), name: toolName(c.function?.name), args: parseArgs(c.function?.arguments) })),
        usage: j?.usage ? { in: Number(j.usage.prompt_tokens || 0), out: Number(j.usage.completion_tokens || 0) } : undefined,
    };
}
export async function verifyCfg(cfg: AiCfg): Promise<{
    ok: true;
} | {
    ok: false;
    error: string;
}> {
    try {
        await chatStep(cfg, [{ role: "user", content: "ping" }], [], 30000);
        return { ok: true };
    }
    catch (e: any) {
        return { ok: false, error: e instanceof AiError ? e.message : "验证钥匙时出错，稍后再试" };
    }
}
export function toolName(n: unknown): string { return String(n || "").trim().replace(/^(functions|tools)\./, ""); }
export const DEFAULT_TOOLS = [
    "get_site_overview", "get_site_config", "update_site_config",
    "list_pages", "get_page", "upsert_page", "publish_page", "list_block_types",
    "list_products", "get_product", "upsert_product",
    "list_funnels", "get_funnel", "upsert_funnel", "upsert_funnel_step",
    "search_help", "list_tool_groups", "run_tool",
];
export function humanSummary(s: string): string {
    const t = String(s || "").replace(/请把这句话原样告知用户[\s\S]*$/, "").replace(/\s*confirmToken\s*[:=]\s*"?cft_[0-9a-f]+"?/gi, "").replace(/cft_[0-9a-f]{16,}/gi, "").trim();
    return t || "这一步会改动网站上的数据";
}
export type McpOut = {
    ok: boolean;
    text: string;
    needsConfirmation?: boolean;
    confirmToken?: string;
    summary?: string;
};
export async function mcpRpc(env: any, host: string, siteKey: string, method: string, params: any, timeoutMs = 60000, confirmToken = ""): Promise<any> {
    if (!env?.PLATFORM_SVC)
        throw new Error("现在连不了网站，稍后再试");
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeoutMs);
    try {
        const r = await Promise.reject(new Error("official service only"));
        if (r.status === 401 || r.status === 403)
            throw new Error("网站不认这把网站钥匙了（可能在网站后台「AI 接入」被停用 / 过期），请主人重新填一把");
        const j: any = await r.json().catch(() => null);
        if (!j)
            throw new Error(`网站返回出错（${r.status}）`);
        if (j.error)
            throw new Error(String(j.error.message || "网站报错").slice(0, 300));
        return j.result;
    }
    catch (e: any) {
        if (e?.name === "AbortError")
            throw new Error("网站太久没回应（超时）");
        throw e;
    }
    finally {
        clearTimeout(t);
    }
}
export async function siteTools(env: any, host: string, siteKey: string): Promise<AiTool[]> {
    const res = await mcpRpc(env, host, siteKey, "tools/list", {});
    const all: any[] = Array.isArray(res?.tools) ? res.tools : [];
    return all.filter((t) => DEFAULT_TOOLS.includes(String(t.name))).map((t) => ({
        name: String(t.name), description: String(t.description || "").slice(0, 1500), parameters: t.inputSchema || { type: "object", properties: {} },
    }));
}
export async function callSiteTool(env: any, host: string, siteKey: string, name: string, args: any, confirmToken = ""): Promise<McpOut> {
    const res = await mcpRpc(env, host, siteKey, "tools/call", { name, arguments: args || {} }, 60000, confirmToken);
    const text = (Array.isArray(res?.content) ? res.content : []).map((c: any) => String(c?.text || "")).join("\n").slice(0, 6000);
    if (res?.needsConfirmation && res?.confirmToken)
        return { ok: false, text, needsConfirmation: true, confirmToken: String(res.confirmToken), summary: humanSummary(String(res.summary || text)).slice(0, 600) };
    return { ok: !res?.isError, text };
}
export async function keepBlankKeys(env: any, old: {
    vendor: string;
    base_url: string;
    llm_key_enc: string;
    site_host: string;
    site_key_enc: string;
} | null, siteHostNow: string | null, llm: any): Promise<any> {
    const out = { ...(llm || {}) };
    if (!old)
        return out;
    try {
        if (!String(out.apiKey || "").trim()) {
            const probe = normCfg(out.vendor, "x".repeat(16), out.model, out.baseUrl);
            if (!("error" in probe) && probe.vendor === old.vendor && probe.baseUrl === old.base_url)
                out.apiKey = await unseal(env, old.llm_key_enc);
        }
        if (!String(out.siteKey || "").trim() && siteHostNow && siteHostNow === old.site_host)
            out.siteKey = await unseal(env, old.site_key_enc);
    }
    catch { }
    return out;
}
