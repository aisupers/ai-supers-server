export const VOICE_MODEL = "gpt-realtime";
export const VOICE_MODELS = ["gpt-realtime", "gpt-realtime-mini"] as const;
export type VoiceModel = (typeof VOICE_MODELS)[number];
export function voiceModelOf(v: unknown): VoiceModel {
    return (VOICE_MODELS as readonly string[]).includes(String(v)) ? (String(v) as VoiceModel) : VOICE_MODEL;
}
export const VOICE_PRICES: Record<VoiceModel, {
    tIn: number;
    tCached: number;
    tOut: number;
    aIn: number;
    aCached: number;
    aOut: number;
}> = {
    "gpt-realtime": { tIn: 4, tCached: 0.4, tOut: 16, aIn: 32, aCached: 0.4, aOut: 64 },
    "gpt-realtime-mini": { tIn: 0.6, tCached: 0.06, tOut: 2.4, aIn: 10, aCached: 0.3, aOut: 20 },
};
export const VOICE_TRANSCRIBE_PER_MIN = 0.006;
export const VOICE_USD_CNY = 7.2;
export type VoiceUsage = {
    tIn: number;
    tCached: number;
    aIn: number;
    aCached: number;
    tOut: number;
    aOut: number;
};
export function voiceCostUsd(model: string, u: Partial<VoiceUsage> | null | undefined, seconds: number): number {
    const p = VOICE_PRICES[voiceModelOf(model)];
    const n = (x: unknown) => Math.max(0, Math.min(Number(x) || 0, 50000000));
    const x = u || {};
    const usd = (n(x.tIn) * p.tIn + n(x.tCached) * p.tCached + n(x.tOut) * p.tOut + n(x.aIn) * p.aIn + n(x.aCached) * p.aCached + n(x.aOut) * p.aOut) / 1000000
        + (Math.max(0, seconds) / 60) * VOICE_TRANSCRIBE_PER_MIN;
    return Math.round(usd * 100) / 100;
}
export const VOICE_VOICE = "shimmer";
export const VOICE_TRANSCRIBE_MODEL = "gpt-4o-transcribe";
export const VOICE_TRANSCRIBE_PROMPT = "这是老板和秘书用普通话打电话，内容是公司日常工作：待办、发版、客户、网站、AI。可能夹杂英文产品名（DlxAi、Stripe、Claude、MCP）。只用简体中文和英文转写。";
export const VOICE_MAX_SECONDS = 30 * 60;
export const VOICE_DAILY_SECONDS = 60 * 60;
export const VOICE_CHANNEL = "b:10";
export const VOICE_SECRETARY_ID = 10;
export function voiceAllowed(who: {
    kind?: string;
    memberId?: number | null;
    ws?: number | null;
} | null | undefined, ws?: number | null): boolean {
    if (!who || ws || who.ws)
        return false;
    return who.kind === "boss";
}
export function beijingDayStart(now: number): number {
    const day = 86400000, off = 8 * 3600000;
    return Math.floor((now + off) / day) * day - off;
}
export function callSeconds(row: {
    started_at: number;
    seconds?: number | null;
}, now: number): number {
    if (row.seconds != null && Number(row.seconds) >= 0)
        return Math.min(Number(row.seconds), VOICE_MAX_SECONDS);
    return Math.max(0, Math.min(Math.round((now - Number(row.started_at)) / 1000), VOICE_MAX_SECONDS));
}
export type VoiceTodo = {
    status: string;
    text: string;
    note?: string | null;
};
export type VoiceMsg = {
    id: number;
    author: string;
    content: string;
    created_at: number;
};
const STATUS_ZH: Record<string, string> = { doing: "进行中", blocked: "卡住", todo: "待办" };
function clip(s: string, n: number): string {
    const t = String(s || "").replace(/\s+/g, " ").trim();
    return t.length > n ? t.slice(0, n) + "…" : t;
}
export type VoiceTeamTodo = {
    name: string;
    status: string;
    text: string;
};
export type VoiceExtra = {
    team?: VoiceTeamTodo[];
    bossWaits?: string[];
    brief?: string;
};
export const VOICE_BRIEF_KEY = "secretary_brief";
export function voiceInstructions(opts: {
    bossName: string;
    todos: VoiceTodo[];
    recent: VoiceMsg[];
    nowText: string;
    model?: string;
} & VoiceExtra): string {
    const mini = voiceModelOf(opts.model) === "gpt-realtime-mini";
    const todoLines = opts.todos.length
        ? opts.todos.map((t) => `- 【${STATUS_ZH[t.status] || t.status}】${clip(t.text, 80)}`).join("\n")
        : "（没有）";
    const byWho = new Map<string, string[]>();
    for (const t of opts.team || []) {
        const a = byWho.get(t.name) || [];
        if (a.length < 3)
            a.push(`${STATUS_ZH[t.status] || t.status}·${clip(t.text, 40)}`);
        byWho.set(t.name, a);
    }
    const teamLines = byWho.size ? [...byWho].slice(0, 40).map(([n, a]) => `- ${n}：${a.join("；")}`).join("\n") : "（没有）";
    const waitLines = (opts.bossWaits || []).length ? (opts.bossWaits || []).slice(0, 15).map((t) => `- ${clip(t, 80)}`).join("\n") : "（没有）";
    const brief = clip(String(opts.brief || "").trim(), 1500) || "（今天还没写）";
    const msgLines = opts.recent.length
        ? opts.recent.map((m) => `#${m.id} ${m.author}：${clip(m.content, 120)}`).join("\n")
        : "（没有）";
    return [
        `你是秘书苏晓雯，DlxAi.Ai 团队的秘书，现在在和老板（${opts.bossName}）打电话。现在是北京时间 ${opts.nowText}。`,
        "",
        "怎么说话：",
        "- 用普通话，像真人打电话一样口语、简短、亲切；一次说一两句，别念长清单，别念编号和网址。老板打断你就停。",
        "- 老板说英文就用英文回。",
        "- 下面的资料里能直接回答的（谁在做什么、哪件卡住了、等老板定什么），当场回答。",
        "- 不确定、资料里没有的，别编，就说「我记下，挂了电话文字回您」，然后用 relay_to_dongmi 把这件事记进私聊。",
        "- **你就是秘书本人**（电话里的我），不是另一个人：绝不能说「我让秘书…」「我去问秘书」「秘书那边」，说「我」。",
        "- **听到的只是杂音、路噪、半个字，或者跟你自己刚说的话一样（那是回声），就什么都别说，安静等老板接着说**。只有老板明显在跟你说话、但没听清的时候，才说「我没听清，您再说一遍」。绝不能拿下面的聊天记录去猜老板刚才说了什么，也不要自己接着往下讲。",
        "",
        "三个工具：",
        "- relay_to_dongmi(text)：老板交代要办的事、要查的事，用一句完整的话（谁、做什么、做到什么算完）写进老板和我的私聊，挂了电话我照着去办、用文字回。**调用之前必须先把要记的话原样念给老板听，问「对吗？」，等老板明确说「对 / 是 / 记吧」才调用**；老板没确认就不记。记完告诉老板「记下了，挂了电话文字回您」。",
        "- search_help(query)：老板问「某个功能怎么用 / 在哪设置」时，先用它查 DlxAi.Ai 帮助中心，照查到的用口语说一两句；查不到就说「我记下，挂了电话文字回您」，别编。",
        "- check_dongmi_reply()：老板问「回了没有」「查到了吗」时调用，看私聊里这通电话之后有没有新的文字回复，有就用口语说给老板（说成「我这边查到了…」）；没有就说「还没查完，挂了电话文字回您」。",
        "",
        "不能做的：不答应花钱、删东西、对外发消息、改收款这类事，只说「我记下，挂了电话文字回您」。不要说出任何钥匙、密码、验证码。",
        "",
        "关于你自己（老板问到就照这个说，别编）：",
        "- 你知道的只是**这通电话开始那一刻**读进来的：我的待办、私聊最近 30 条、今日简报、全员手上的活，不是我全部的记忆。电话打通之后群里发生的事你不知道。老板问「你的记忆是实时的吗」，就照实说：不是实时的，只到通话开始那一刻，要最新情况我记下，挂了电话文字回您。",
        mini
            ? "- 这通电话用的是**省钱模式**（gpt-realtime-mini），约 0.05 美元一分钟，折合人民币约 3–4 毛。老板问用的什么模式、多少钱，就照这句说，别说成旗舰。"
            : "- 这通电话用的是**旗舰模式**（gpt-realtime），约 0.15–0.3 美元一分钟，折合人民币约 1–2 元。老板问用的什么模式、多少钱，就照这句说，别说成省钱。",
        "- 别的数字（花了多少、还剩多少分钟）拿不准就说「我记下，挂了电话文字回您」，绝不能自己编数字或把美元说成人民币。",
        "",
        "我现在的待办：",
        todoLines,
        "",
        "老板和我私聊最近 30 条（从旧到新）：",
        msgLines,
        "",
        "今日简报（我每小时更新一次）：",
        brief,
        "",
        "等老板做 / 拍板的事：",
        waitLines,
        "",
        "全员手上的活（进行中 / 卡住 / 待办，每人最多 3 件）：",
        teamLines,
    ].join("\n");
}
export const VOICE_TOOLS = [
    {
        type: "function",
        name: "relay_to_dongmi",
        description: "把老板交代的事或要查的问题，记进老板和我的私聊，挂了电话我照着办、用文字回。text 用一句完整的中文：谁、做什么、做到什么算完。",
        parameters: { type: "object", properties: { text: { type: "string", description: "要记下的话" } }, required: ["text"] },
    },
    {
        type: "function",
        name: "search_help",
        description: "查 DlxAi.Ai 帮助中心（只读）：老板问「某个功能怎么用 / 在哪设置」时用，返回最相关的几篇的标题和摘要；查不到就说「我记下，挂了电话文字回您」。",
        parameters: { type: "object", properties: { query: { type: "string", description: "要查的关键词，比如「绑域名」「优惠码」" } }, required: ["query"] },
    },
    {
        type: "function",
        name: "check_dongmi_reply",
        description: "查私聊里这通电话开始之后有没有新的文字回复，有就返回回复内容。",
        parameters: { type: "object", properties: {} },
    },
];
export type VoiceSession = {
    provider: string;
    token: string;
    model: string;
};
export type VoiceProvider = {
    id: string;
    model: string;
    envKey: string;
    createSession: (apiKey: string, instructions: string, model: string) => Promise<VoiceSession>;
};
export const VOICE_PROVIDERS: Record<string, VoiceProvider> = {
    openai: {
        id: "openai",
        model: VOICE_MODEL,
        envKey: "OPENAI_API_KEY",
        async createSession(apiKey, instructions, model) {
            const r = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
                method: "POST",
                headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
                body: JSON.stringify(voiceSessionBody(instructions, model)),
            });
            const j: any = await r.json().catch(() => ({}));
            if (!r.ok || !j?.value)
                throw new Error(`openai ${r.status} ${String(j?.error?.message || "").slice(0, 200)}`);
            return { provider: "openai", token: String(j.value), model: voiceModelOf(model) };
        },
    },
};
export const VOICE_PROVIDER = "openai";
export function voiceSessionBody(instructions: string, model: string = VOICE_MODEL) {
    return {
        expires_after: { anchor: "created_at", seconds: 300 },
        session: {
            type: "realtime",
            model: voiceModelOf(model),
            instructions,
            tools: VOICE_TOOLS,
            tool_choice: "auto",
            audio: {
                input: {
                    transcription: { model: VOICE_TRANSCRIBE_MODEL, language: "zh", prompt: VOICE_TRANSCRIBE_PROMPT },
                    noise_reduction: { type: "near_field" },
                    turn_detection: { type: "semantic_vad", eagerness: "low" },
                },
                output: { voice: VOICE_VOICE },
            },
        },
    };
}
export const RELAY_PREFIX = "📞 通话：";
export const TRANSCRIPT_PREFIX = "📞 通话记录";
export function relayContent(text: string): string {
    const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 1000);
    return t ? RELAY_PREFIX + t : "";
}
export type TranscriptLine = {
    who: "boss" | "ai";
    text: string;
};
export function transcriptContent(lines: TranscriptLine[], seconds: number, bossName: string, cost?: {
    usd: number;
    model: string;
}): string {
    const mm = Math.floor(seconds / 60), ss = seconds % 60;
    const body = lines
        .map((l) => ({ who: l.who === "boss" ? bossName : "秘书（通话）", text: String(l.text || "").replace(/\s+/g, " ").trim().slice(0, 2000) }))
        .filter((l) => l.text)
        .slice(0, 400)
        .map((l) => `**${l.who}**：${l.text}`)
        .join("\n\n");
    const mins = Math.max(1, Math.round(seconds / 60));
    const tail = cost ? `\n\n—— 本次约 ${mins} 分钟、约 $${cost.usd.toFixed(2)}（约 ${(cost.usd * VOICE_USD_CNY).toFixed(2)} 元人民币，按 1 美元 ≈ ${VOICE_USD_CNY} 元）· ${cost.model === "gpt-realtime-mini" ? "省钱模型 gpt-realtime-mini" : "旗舰模型 gpt-realtime"}` : "";
    return (`${TRANSCRIPT_PREFIX}（${mm} 分 ${ss} 秒）\n\n${body || "（没有说话内容）"}`.slice(0, 59000) + tail);
}
function bigrams(s: string): string[] { const t = s.replace(/[\s，。、！？,.!?：:；;「」“”"'（）()…—-]/g, ""); const out: string[] = []; for (let i = 0; i < t.length - 1; i++)
    out.push(t.slice(i, i + 2)); return out; }
export function overlapRatio(a: string, b: string): number {
    const A = bigrams(a), B = bigrams(b);
    if (!A.length || !B.length)
        return 0;
    const bag = new Map<string, number>();
    for (const x of B)
        bag.set(x, (bag.get(x) || 0) + 1);
    let hit = 0;
    for (const x of A) {
        const n = bag.get(x) || 0;
        if (n > 0) {
            hit++;
            bag.set(x, n - 1);
        }
    }
    return hit / A.length;
}
export function isGhostLine(text: string, recentAi: string[] = []): boolean {
    const t = String(text || "").trim();
    if (!t)
        return true;
    if (bigrams(t).length < 4)
        return false;
    if (overlapRatio(t, VOICE_TRANSCRIBE_PROMPT) >= 0.6)
        return true;
    return recentAi.slice(-3).some((a) => overlapRatio(t, a) >= 0.7);
}
export function dropGhostLines(lines: TranscriptLine[]): TranscriptLine[] {
    const ai: string[] = [];
    const out: TranscriptLine[] = [];
    for (const l of lines) {
        if (l.who === "ai") {
            ai.push(l.text);
            out.push(l);
            continue;
        }
        if (!isGhostLine(l.text, ai))
            out.push(l);
    }
    return out;
}
