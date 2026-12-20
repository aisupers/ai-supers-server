export const TTS_VOICES = ["shimmer", "nova", "coral", "sage", "ballad", "alloy", "echo", "onyx", "ash", "verse", "fable"] as const;
export const TTS_MAX_CHARS = 1500;
export const TTS_DAILY_MAX = 300;
export const TTS_MODEL = "gpt-4o-mini-tts";
export const TTS_INSTRUCTIONS = "用自然、清楚的语气朗读；中文用标准普通话，英文用自然英语。";
export function ttsVoiceOk(v: unknown): v is (typeof TTS_VOICES)[number] {
    return typeof v === "string" && (TTS_VOICES as readonly string[]).includes(v);
}
export function ttsAllowed(who: {
    kind?: string;
    memberId?: number | null;
    ws?: number | null;
} | null | undefined, ws?: number | null): boolean {
    if (!who || ws || who.ws)
        return false;
    return who.kind === "boss" || who.memberId === 10;
}
export function ttsText(raw: string): string {
    let s = String(raw || "");
    s = s.split("\n").filter((l) => !l.trim().startsWith("↩")).join("\n");
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
    s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
    s = s.replace(/```[\s\S]*?```/g, " ");
    s = s.replace(/(https?:\/\/|www\.)[^\s<>"'，。！？、；：）】」]+/gi, "");
    s = s.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "");
    s = s.replace(/[*_~`|#>]+/g, "");
    s = s.replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
    return s.length > TTS_MAX_CHARS ? s.slice(0, TTS_MAX_CHARS) : s;
}
export async function ttsKey(voice: string, text: string): Promise<string> {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(voice + "|" + text));
    return "board/tts/" + [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("") + ".mp3";
}
export const TTS_KEY_RE = /^board\/tts\/[0-9a-f]{64}\.mp3$/;
