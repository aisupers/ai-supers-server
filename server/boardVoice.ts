import type { AudioTarget } from "./wsAiCapability";
export const VOICE_FAIL_NOTE = "（没转出文字）";
export const VOICE_UNCLEAR_NOTE = "（没听清，请再录一次）";
export const VOICE_UNCLEAR = "\u0000unclear";
const PROMPT_OPENAI = "以下是普通话口语，可能夹着英文产品名，用简体中文和标点。";
const PROMPT_WHISPER = "以下是普通话的句子，使用简体中文和标点。";
const norm = (t: string) => String(t || "").replace(/[\s\p{P}\p{S}]/gu, "");
export function isPromptEcho(text: string): boolean {
    const t = norm(text);
    if (!t)
        return false;
    return [PROMPT_OPENAI, PROMPT_WHISPER].some((p) => { const q = norm(p); return t.includes(q) || (t.length >= 6 && q.includes(t)); });
}
export function voicePlaceholderSecs(content: string): number | null {
    const m = String(content || "").trim().match(/^\[语音 (\d{1,3})″\]$/);
    return m ? Number(m[1]) : null;
}
export function voiceContent(secs: number, text: string | null | undefined): string {
    if (text === VOICE_UNCLEAR)
        return `[语音 ${secs}″]${VOICE_UNCLEAR_NOTE}`;
    const t = String(text || "").replace(/\s+/g, " ").trim();
    return t ? `[语音 ${secs}″] ${t}` : `[语音 ${secs}″]${VOICE_FAIL_NOTE}`;
}
export const VOICE_MAX_BYTES = 4 * 1024 * 1024;
export const WHISPER_NEURONS_PER_MIN = 46.4;
export function voiceNeurons(bytes: number, secs: number): number {
    const mins = Math.max(Math.max(0, Number(bytes) || 0) / 2000 / 60, Math.max(0, Number(secs) || 0) / 60, 1 / 60);
    return mins * WHISPER_NEURONS_PER_MIN;
}
export function pickAudio(atts: any[]): {
    key: string;
    type: string;
} | null {
    for (const a of atts || []) {
        if (a && typeof a.key === "string" && String(a.type || "").startsWith("audio/"))
            return { key: a.key, type: String(a.type) };
    }
    return null;
}
function toBase64(buf: ArrayBuffer): string {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
        s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
}
export async function transcribeVoice(ai: any, bucket: any, key: string, timeoutMs = 12000, openaiKey = "", opts: {
    own?: AudioTarget | null;
    noCf?: boolean;
} = {}): Promise<string | null> {
    if (!bucket || !key || (!ai && !opts.own))
        return null;
    const run = async (): Promise<string | null> => {
        const obj = await bucket.get(key);
        if (!obj)
            return null;
        const buf: ArrayBuffer = await obj.arrayBuffer();
        if (!buf.byteLength || buf.byteLength > 15 * 1024 * 1024)
            return null;
        if (opts.own) {
            try {
                const ext = (key.match(/\.(m4a|mp4|webm|ogg|mp3|wav)$/i)?.[1] || "webm").toLowerCase();
                const mime = ext === "m4a" || ext === "mp4" ? "audio/mp4" : ext === "ogg" ? "audio/ogg" : ext === "mp3" ? "audio/mpeg" : ext === "wav" ? "audio/wav" : "audio/webm";
                const fd = new FormData();
                fd.append("file", new Blob([buf], { type: mime }), "voice." + (ext === "mp4" ? "m4a" : ext));
                fd.append("model", opts.own.model);
                const r = await fetch(opts.own.url, { method: "POST", headers: { Authorization: "Bearer " + opts.own.key }, body: fd });
                if (r.ok) {
                    const j: any = await r.json();
                    const t = String(j?.text || "").trim();
                    if (t)
                        return isPromptEcho(t) ? VOICE_UNCLEAR : t;
                }
            }
            catch { }
            if (opts.noCf)
                return null;
        }
        if (opts.noCf || !ai)
            return null;
        try {
            const r: any = await ai.run("@cf/openai/whisper-large-v3-turbo", {
                audio: toBase64(buf),
                initial_prompt: PROMPT_WHISPER,
            });
            const t = String(r?.text || "").trim();
            if (t)
                return isPromptEcho(t) ? VOICE_UNCLEAR : t;
        }
        catch { }
        try {
            const r: any = await ai.run("@cf/openai/whisper", { audio: [...new Uint8Array(buf)] });
            const t = String(r?.text || "").trim();
            if (t)
                return isPromptEcho(t) ? VOICE_UNCLEAR : t;
        }
        catch { }
        if (openaiKey) {
            try {
                const ext = (key.match(/\.(m4a|mp4|webm|ogg|mp3|wav)$/i)?.[1] || "webm").toLowerCase();
                const mime = ext === "m4a" || ext === "mp4" ? "audio/mp4" : ext === "ogg" ? "audio/ogg" : ext === "mp3" ? "audio/mpeg" : ext === "wav" ? "audio/wav" : "audio/webm";
                const fd = new FormData();
                fd.append("file", new Blob([buf], { type: mime }), "voice." + (ext === "mp4" ? "m4a" : ext));
                fd.append("model", "gpt-4o-transcribe");
                fd.append("prompt", PROMPT_OPENAI);
                const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: "Bearer " + openaiKey }, body: fd });
                if (r.ok) {
                    const j: any = await r.json();
                    const t = String(j?.text || "").trim();
                    if (t)
                        return isPromptEcho(t) ? VOICE_UNCLEAR : t;
                }
            }
            catch { }
        }
        return null;
    };
    return Promise.race([
        run().catch(() => null),
        new Promise<null>((res) => setTimeout(() => res(null), timeoutMs)),
    ]);
}
