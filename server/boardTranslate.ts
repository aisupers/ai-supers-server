export const TR_LANGS: Array<[
    string,
    string
]> = [
    ["zh", "中文"], ["en", "English"], ["es", "Español"], ["ja", "日本語"], ["ko", "한국어"],
    ["fr", "Français"], ["de", "Deutsch"], ["pt", "Português"], ["ru", "Русский"], ["ar", "العربية"], ["vi", "Tiếng Việt"],
];
export const TR_LANG_CODES = new Set(TR_LANGS.map((x) => x[0]));
export const AI_FREE_NEURONS = 10000;
export const AI_ALERT_AT = 8000;
export const AI_PRICE_PER_K = 0.011;
export const M2M_NEURONS_PER_M = 31050;
export const TR_MAX_CHARS = 2000;
export const TR_MAX_IDS = 20;
export function detectLang(text: string, sure = false): string {
    let t = String(text || "");
    t = t.replace(/```[\s\S]*?(```|$)/g, " ").replace(/`[^`\n]*`/g, " ").replace(/https?:\/\/\S+/gi, " ").replace(/www\.\S+/gi, " ").replace(/[@＠]\S+/g, " ");
    let han = 0, kana = 0, hangul = 0, arabic = 0, cyr = 0, latin = 0;
    for (const ch of t) {
        const c = ch.codePointAt(0) || 0;
        if ((c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3400 && c <= 0x4dbf) || (c >= 0xf900 && c <= 0xfaff))
            han++;
        else if ((c >= 0x3040 && c <= 0x30ff) || (c >= 0x31f0 && c <= 0x31ff))
            kana++;
        else if ((c >= 0xac00 && c <= 0xd7af) || (c >= 0x1100 && c <= 0x11ff) || (c >= 0x3130 && c <= 0x318f))
            hangul++;
        else if (c >= 0x0600 && c <= 0x06ff)
            arabic++;
        else if (c >= 0x0400 && c <= 0x04ff)
            cyr++;
        else if ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || (c >= 0xc0 && c <= 0x24f) || (c >= 0x1e00 && c <= 0x1eff))
            latin++;
    }
    const cjk = han + kana + hangul;
    if (cjk + arabic + cyr < 2 && latin < 4)
        return "";
    if (kana >= 2 && (kana + han) * 3 >= latin)
        return "ja";
    if (hangul >= 2 && hangul * 3 >= latin)
        return "ko";
    if (han >= 2 && han * 3 >= latin)
        return "zh";
    if (arabic >= 2 && arabic >= latin)
        return "ar";
    if (cyr >= 2 && cyr >= latin)
        return "ru";
    if (latin < 4)
        return han ? "zh" : "";
    const low = t.toLowerCase();
    if ((low.match(/[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/g) || []).length >= 2)
        return "vi";
    if (/[ñ¿¡]/.test(low))
        return "es";
    const words = low.match(/[a-zà-ÿ']+/g) || [];
    const lists: Array<[
        string,
        string
    ]> = [
        ["en", " the and is are you to of it that this for with have be not was what can will do i we my on in "],
        ["es", " el la los las que de y es en un una por para con no se lo su muy pero como está gracias hola necesito quiero ayuda precio cuánto cuanto cuesta tengo puedo hay buenas buenos tardes días dias favor también tambien "],
        ["fr", " le la les des est et un une que qui pour pas dans ce je vous nous avec sur merci bonjour c'est "],
        ["de", " der die das und ist nicht ich du wir ein eine zu mit auf für den dem sie es danke bitte "],
        ["pt", " o a os as que de e é em um uma não para com por muito obrigado você está isso "],
    ];
    let best = "en", bestN = 0;
    for (const L of lists) {
        let n = 0;
        for (const w of words)
            if (L[1].indexOf(" " + w + " ") >= 0)
                n++;
        if (n > bestN) {
            best = L[0];
            bestN = n;
        }
    }
    return sure && bestN === 0 ? "" : best;
}
export function detectLangSure(text: string): string { return detectLang(text, true); }
export function needsTranslation(text: string, my: string): boolean {
    const d = detectLang(text);
    return !!d && d !== my;
}
export function estTokens(s: string): number {
    let cjk = 0, other = 0;
    for (const ch of String(s || "")) {
        const c = ch.codePointAt(0) || 0;
        if ((c >= 0x3040 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7af) || (c >= 0xf900 && c <= 0xfaff))
            cjk++;
        else
            other++;
    }
    return Math.ceil(cjk * 1.3 + other / 3);
}
export function estimateNeurons(input: string, output: string): number {
    return ((estTokens(input) + estTokens(output)) * M2M_NEURONS_PER_M) / 1e6;
}
export const AI_DAILY_HARD_CAP = 50000;
export const WS_DAILY_CAP = 5000;
export const TR_RATE_PER_MIN = 30;
export const TR_FORCE_RATE_PER_MIN = 10;
export async function neuronsUsedToday(home: D1Database, now = Date.now()): Promise<number> {
    try {
        const r: any = await home.prepare("SELECT v FROM board_config WHERE k = ?").bind(neuronDayKey(now)).first();
        const n = Number(r?.v || 0);
        return Number.isFinite(n) ? n : 0;
    }
    catch {
        return 0;
    }
}
export function trCapAllows(usedToday: number, isBoss: boolean, cap = AI_DAILY_HARD_CAP): boolean {
    return isBoss || usedToday < cap;
}
export function wsNeuronDayKey(ws: number, now = Date.now()): string {
    return `ai_neurons_ws:${ws}:` + new Date(now).toISOString().slice(0, 10);
}
export async function wsNeuronsUsedToday(home: D1Database, ws: number, now = Date.now()): Promise<number> {
    try {
        const r: any = await home.prepare("SELECT v FROM board_config WHERE k = ?").bind(wsNeuronDayKey(ws, now)).first();
        const n = Number(r?.v || 0);
        return Number.isFinite(n) ? n : 0;
    }
    catch {
        return 0;
    }
}
export async function meterWsNeurons(home: D1Database, ws: number, add: number, now = Date.now()): Promise<void> {
    await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(v AS REAL) + CAST(excluded.v AS REAL) AS TEXT)")
        .bind(wsNeuronDayKey(ws, now), String(add)).run();
}
export function wsMonthCountKey(ws: number, now = Date.now()): string {
    return `ai_count_ws:${ws}:` + new Date(now + 8 * 3600000).toISOString().slice(0, 7);
}
export async function wsCountUsedMonth(home: D1Database, ws: number, now = Date.now()): Promise<number> {
    try {
        const r: any = await home.prepare("SELECT v FROM board_config WHERE k = ?").bind(wsMonthCountKey(ws, now)).first();
        const n = Number(r?.v || 0);
        return Number.isFinite(n) ? n : 0;
    }
    catch {
        return 0;
    }
}
export async function meterWsCount(home: D1Database, ws: number, add: number, now = Date.now()): Promise<void> {
    if (!(add > 0))
        return;
    await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(v AS INTEGER) + CAST(excluded.v AS INTEGER) AS TEXT)")
        .bind(wsMonthCountKey(ws, now), String(Math.floor(add))).run();
}
export function trBudgetLeft(o: {
    isBoss: boolean;
    usedToday: number;
    ws?: number | null;
    wsUsedToday?: number;
    wsCap?: number;
}): number {
    if (o.isBoss && !o.ws)
        return Infinity;
    const left = AI_DAILY_HARD_CAP - o.usedToday;
    return o.ws ? Math.min(left, (o.wsCap ?? WS_DAILY_CAP) - (o.wsUsedToday || 0)) : left;
}
export function neuronDayKey(now = Date.now()): string {
    return "ai_neurons:" + new Date(now).toISOString().slice(0, 10);
}
export function alertText(used: number): string {
    return `翻译用量提醒：今天 Cloudflare 免费额度已用 80%（约 ${Math.round(used).toLocaleString("en-US")} / ${AI_FREE_NEURONS.toLocaleString("en-US")}），超出后按 $${AI_PRICE_PER_K} / 1,000 单位计费`;
}
export function trSource(text: string): string {
    return String(text || "").replace(/```[\s\S]*?(```|$)/g, " ").trim().slice(0, TR_MAX_CHARS);
}
export function chunkText(text: string, max = 400): string[] {
    const out: string[] = [];
    let cur = "";
    for (const line of String(text || "").split("\n")) {
        let l = line;
        while (l.length > max) {
            if (cur) {
                out.push(cur);
                cur = "";
            }
            out.push(l.slice(0, max));
            l = l.slice(max);
        }
        if (cur && cur.length + 1 + l.length > max) {
            out.push(cur);
            cur = l;
        }
        else
            cur = cur ? cur + "\n" + l : l;
    }
    if (cur)
        out.push(cur);
    return out;
}
export async function meterAiNeurons(home: D1Database, add: number, mail?: {
    send?: (subject: string, text: string) => Promise<unknown>;
}, now = Date.now()): Promise<"counted" | "alerted"> {
    const key = neuronDayKey(now);
    const r: any = await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(v AS REAL) + CAST(excluded.v AS REAL) AS TEXT) RETURNING v")
        .bind(key, String(add)).first();
    const after = Number(r?.v || 0);
    if (after < AI_ALERT_AT)
        return "counted";
    const flag = key.replace("ai_neurons:", "ai_alerted:");
    const claim: any = await home.prepare("INSERT OR IGNORE INTO board_config (k, v) VALUES (?, ?)").bind(flag, String(now)).run();
    if (!Number(claim?.meta?.changes || 0))
        return "counted";
    const text = alertText(after);
    try {
        const cfgCh: any = await home.prepare("SELECT v FROM board_config WHERE k = 'ai_alert_channel'").first().catch(() => null);
        let ch = String(cfgCh?.v || "");
        if (!/^(b:\d+|c:\d+|main)$/.test(ch)) {
            const dm: any = await home.prepare("SELECT id FROM board_members WHERE id = 10 AND kind != 'boss' LIMIT 1").first().catch(() => null);
            ch = dm?.id ? `b:${dm.id}` : "c:42";
        }
        await home.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES (?, ?, ?, 'system', ?, ?, 0, ?, NULL)")
            .bind("研发", "系统", ch, null, text, now).run();
    }
    catch (e) {
        await home.prepare("DELETE FROM board_config WHERE k = ?").bind(flag).run().catch(() => { });
        throw e;
    }
    try {
        if (mail?.send)
            await mail.send("翻译用量到 80% 了", text + "\n\n（交流群自动翻译 · Cloudflare Workers AI · 估算值）");
    }
    catch (e: any) {
        console.error("[board translate mail]", e?.message);
    }
    return "alerted";
}
export const TR_LLM_MODEL = "@cf/qwen/qwen3-30b-a3b-fp8";
export const QWEN_IN_NEURONS_PER_M = 4627;
export const QWEN_OUT_NEURONS_PER_M = 30455;
const LANG_EN: Record<string, string> = { zh: "Simplified Chinese", en: "English", es: "Spanish", ja: "Japanese", ko: "Korean", fr: "French", de: "German", pt: "Portuguese", ru: "Russian", ar: "Arabic", vi: "Vietnamese" };
export function trPrompt(from: string, to: string): string {
    return `/no_think\nYou are a translation engine. Translate the user's text from ${LANG_EN[from] || from} to ${LANG_EN[to] || to}. Output ONLY the translation. `
        + "Do not add, remove, explain or answer anything. Keep all numbers, prices, order numbers, dates, times, names, links and line breaks exactly. Keep the tone (polite customer service).";
}
export function llmText(o: any): string {
    const raw = typeof o === "string" ? o : (o?.response ?? o?.choices?.[0]?.message?.content ?? o?.result?.response ?? "");
    return String(raw ?? "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();
}
export function looksWrong(src: string, out: string): boolean {
    return !out || out.length > src.length * 6 + 200;
}
export async function aiTranslate(ai: {
    run: (m: string, i: any) => Promise<any>;
}, text: string, from: string, to: string): Promise<{
    text: string;
    neurons: number;
    model: "qwen3" | "m2m100";
}> {
    try {
        const o: any = await ai.run(TR_LLM_MODEL, { messages: [{ role: "system", content: trPrompt(from, to) }, { role: "user", content: text }], max_tokens: 600, temperature: 0 });
        const out = llmText(o);
        if (!looksWrong(text, out)) {
            const u = o?.usage || {};
            const pin = Number(u.prompt_tokens) || estTokens(text) + 90, pout = Number(u.completion_tokens) || estTokens(out);
            return { text: out, neurons: (pin * QWEN_IN_NEURONS_PER_M + pout * QWEN_OUT_NEURONS_PER_M) / 1e6, model: "qwen3" };
        }
    }
    catch (e: any) {
        console.error("[aiTranslate] qwen3", e?.message || e);
    }
    const parts = chunkText(text);
    const res = await Promise.all(parts.map((p) => ai.run("@cf/meta/m2m100-1.2b", { text: p, source_lang: from, target_lang: to }).then((x: any) => String(x?.translated_text ?? "")).catch(() => "")));
    const out = res.join("\n").trim();
    return { text: out, neurons: parts.reduce((n, p, i) => n + estimateNeurons(p, res[i] || ""), 0), model: "m2m100" };
}
