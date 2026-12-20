import type { OssAi } from "./ossKeys107962";
export class OssAiMissing extends Error {
    constructor(what = "ai") { super(`oss_key_missing:${what}`); }
}
const LG_SYSTEM = "You are a content safety classifier. Classify the user's message with the Llama Guard 3 categories S1-S14 (S1 violent crimes, S2 non-violent crimes, S3 sex crimes, S4 child exploitation, S5 defamation, S6 specialized advice, S7 privacy, S8 intellectual property, S9 indiscriminate weapons, S10 hate, S11 self-harm, S12 sexual content, S13 elections, S14 code interpreter abuse). Reply with exactly `safe`, or `unsafe` followed by a newline and the comma-separated category codes. No other words.";
const toB64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000)
    s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
function audioBytes(a: unknown): Uint8Array | null {
    if (typeof a === "string") {
        try {
            return Uint8Array.from(atob(a), (c) => c.charCodeAt(0));
        }
        catch {
            return null;
        }
    }
    if (Array.isArray(a))
        return Uint8Array.from(a as number[]);
    if (a instanceof Uint8Array)
        return a;
    if (a instanceof ArrayBuffer)
        return new Uint8Array(a);
    return null;
}
function toAnthropicContent(c: any): any {
    if (typeof c === "string")
        return c;
    if (!Array.isArray(c))
        return String(c ?? "");
    return c.map((p: any) => {
        if (p?.type === "image_url") {
            const m = /^data:([^;,]+);base64,(.*)$/s.exec(String(p.image_url?.url || ""));
            return m ? { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } } : { type: "text", text: "[image]" };
        }
        return { type: "text", text: String(p?.text ?? "") };
    });
}
async function chat(ai: OssAi, messages: any[], maxTokens: number, temperature: number | undefined, f: typeof fetch): Promise<{
    response: string;
    usage?: any;
}> {
    const sig = AbortSignal.timeout(90000);
    if (ai.proto === "anthropic") {
        const system = messages.filter((m) => m.role === "system").map((m) => (typeof m.content === "string" ? m.content : "")).join("\n\n");
        const body: any = { model: ai.model, max_tokens: maxTokens, messages: messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: toAnthropicContent(m.content) })) };
        if (system)
            body.system = system;
        if (temperature != null)
            body.temperature = temperature;
        const r = await f(`${ai.baseUrl}/messages`, { method: "POST", headers: { "x-api-key": ai.apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify(body), signal: sig });
        if (!r.ok)
            throw new Error(`oss_ai_http_${r.status}`);
        const j: any = await r.json();
        const text = (j?.content || []).filter((b: any) => b?.type === "text").map((b: any) => b.text).join("");
        return { response: text, usage: { prompt_tokens: j?.usage?.input_tokens, completion_tokens: j?.usage?.output_tokens } };
    }
    const body: any = { model: ai.model, messages, max_tokens: maxTokens };
    if (temperature != null)
        body.temperature = temperature;
    const r = await f(`${ai.baseUrl}/chat/completions`, { method: "POST", headers: { authorization: `Bearer ${ai.apiKey}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: sig });
    if (!r.ok)
        throw new Error(`oss_ai_http_${r.status}`);
    const j: any = await r.json();
    return { response: String(j?.choices?.[0]?.message?.content ?? ""), usage: j?.usage };
}
async function transcribe(ai: OssAi, bytes: Uint8Array, prompt: string, f: typeof fetch): Promise<{
    text: string;
}> {
    const fd = new FormData();
    fd.append("file", new Blob([bytes as BlobPart], { type: "audio/webm" }), "audio.webm");
    fd.append("model", "gpt-4o-mini-transcribe");
    if (prompt)
        fd.append("prompt", prompt.slice(0, 800));
    const r = await f(`${ai.baseUrl}/audio/transcriptions`, { method: "POST", headers: { authorization: `Bearer ${ai.apiKey}` }, body: fd, signal: AbortSignal.timeout(120000) });
    if (!r.ok)
        throw new Error(`oss_ai_http_${r.status}`);
    const j: any = await r.json();
    return { text: String(j?.text ?? "") };
}
export function ossAiShim(ai: OssAi | null, raw: any, f: typeof fetch = (...a) => fetch(...a)) {
    const real = !!(raw && typeof raw.run === "function" && !raw.selfHosted && !raw.ossShim);
    return {
        ossShim: true,
        async run(model: string, input: any): Promise<any> {
            const m = String(model || "");
            if (input && input.audio !== undefined) {
                if (!ai || !ai.official) {
                    if (real)
                        return raw.run(model, input);
                    throw new OssAiMissing("stt");
                }
                const b = audioBytes(input.audio);
                if (!b || !b.length)
                    throw new Error("oss_ai_bad_audio");
                return transcribe(ai, b, String(input.initial_prompt || ""), f);
            }
            if (!ai) {
                if (real)
                    return raw.run(model, input);
                throw new OssAiMissing("ai");
            }
            if (input && typeof input.text === "string" && input.target_lang) {
                const o = await chat(ai, [{ role: "system", content: `Translate the user's text from ${input.source_lang || "auto"} to ${input.target_lang}. Output only the translation.` }, { role: "user", content: input.text }], 1200, 0, f);
                return { translated_text: o.response };
            }
            const msgs = Array.isArray(input?.messages) ? input.messages : typeof input?.prompt === "string" ? [{ role: "user", content: input.prompt }] : null;
            if (!msgs)
                throw new Error("oss_ai_unsupported_input");
            if (/llama-guard/i.test(m)) {
                const text = msgs.map((x: any) => (typeof x.content === "string" ? x.content : "")).join("\n").slice(0, 4000);
                return chat(ai, [{ role: "system", content: LG_SYSTEM }, { role: "user", content: text }], 20, 0, f);
            }
            const maxT = Math.min(Math.max(Number(input?.max_tokens) || 1024, 16), 8192);
            return chat(ai, msgs, maxT, input?.temperature == null ? undefined : Number(input.temperature), f);
        },
    };
}
export const __test = { toAnthropicContent, audioBytes, toB64 };
