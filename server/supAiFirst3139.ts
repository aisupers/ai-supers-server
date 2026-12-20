export const SUP_HANDOFF_TOKEN = "[[HANDOFF]]";
export const REPEAT_WINDOW_MS = 10 * 60000;
export const REPEAT_FOLLOWUPS = 3;
export const ESC_TTL_MS = 2 * 3600000;
export type EscWhy = "asked_human" | "not_helped" | "repeat" | "ai_flag" | "ai_unavailable";
export const ESC_WHY_ZH: Record<EscWhy, string> = {
    asked_human: "客户要找真人", not_helped: "客户说没解决", repeat: "客户连续追问", ai_flag: "AI 判断处理不了", ai_unavailable: "网站 AI 回不了",
};
export function stripHandoff(text: string): {
    text: string;
    flag: boolean;
} {
    const s = String(text || "");
    const re = /\[\[\s*handoff\s*\]\]/gi;
    const flag = re.test(s);
    return { text: flag ? s.replace(re, "").replace(/[ \t]+\n/g, "\n").trim() : s.trim(), flag };
}
export const APP_SUPPORT_PROMPT = `\n\n**这位客户是在 AI 超级 App 的客服对话里问的 / In-App support chat:** 他看不到网页，别让他去「联系我们」页面留言、别报客服邮箱让他自己写信 —— 转真人由系统来做。你答得了、有把握就直接答。
下面几种情况**不要自己处理**：回复正文只写一句「我帮你转给工作人员」（用客户的语言），然后在回复最后**单独一行只写 ${SUP_HANDOFF_TOKEN}**（系统看到这个记号会转给真人，客户看不到它）：
① 你没有把握、参考资料里找不到答案；② 需要查看或改动他的账户、订单、付款、扣费、退款、发票、个人资料；③ 投诉、纠纷、要求赔偿；④ 他要求找真人 / 人工。
不要承诺退款、改价、补偿，不要编造。除了这几种情况，别写这个记号。
English: if you are not confident, if it needs any account / order / payment / refund / invoice / personal-data action, if it is a complaint, or if the customer asks for a human — reply with one short line saying you are passing them to the team, then put ${SUP_HANDOFF_TOKEN} alone on the last line. Never use it otherwise.`;
const HUMAN_RE = new RegExp([
    "转人工", "轉人工", "人工客服", "人工服务", "人工服務", "人工坐席", "找人工", "要人工", "接人工", "转接人工", "轉接人工",
    "找真人", "要真人", "真人客服", "跟真人", "和真人", "真人回", "找客服人员", "找客服人員", "找工作人员", "找工作人員",
    "\\bhuman\\b", "real person", "live (agent|person|support|chat)", "(human|real|support|customer service) (agent|rep|representative)",
    "(talk|speak|chat) (to|with) (an? )?(agent|person|someone|representative|rep|staff)", "\\brepresentative\\b", "\\boperator\\b",
    "humano", "persona real", "hablar con (un|una|alguien)", "agente (humano|real)", "asesor",
    "(gặp|gọi|nói chuyện với|chuyển|cần) (cho )?(nhân viên|tư vấn viên)", "nhân viên hỗ trợ", "người thật",
    "상담원", "사람(과|이랑|하고|한테)? ?(연결|상담|통화|대화|얘기)", "직원(과|이랑|하고)? ?(연결|상담|통화|대화)",
    "担当者", "オペレーター", "有人(対応|サポート)", "人間(と|に)",
].join("|"), "i");
const NOT_HELPED_RE = new RegExp([
    "没用", "沒用", "没解决", "沒解決", "没有解决", "沒有解決", "解决不了", "解決不了", "还是不行", "還是不行", "还是没", "還是沒", "不是我要的", "答非所问", "答非所問",
    "didn'?t help", "did not help", "doesn'?t help", "does not help", "not helpful", "still (not|doesn'?t|don'?t|isn'?t|can'?t|won'?t)", "that'?s not (it|what)",
    "no me ayud", "no sirve", "sigue sin", "no funciona",
    "không giúp", "vẫn không", "chưa giải quyết",
    "도움이 안", "해결이 안", "여전히 안",
    "役に立た", "解決しない", "解決していない", "まだ(でき|直ら|解決)",
].join("|"), "i");
export const wantsHuman = (text: string) => HUMAN_RE.test(String(text || ""));
export const notHelped = (text: string) => NOT_HELPED_RE.test(String(text || ""));
export type Turns = {
    n: number;
    at: number;
} | null;
export function nextTurns(t: Turns, now: number): {
    n: number;
    at: number;
} {
    return t && now - t.at <= REPEAT_WINDOW_MS && now >= t.at ? { n: t.n + 1, at: t.at } : { n: 1, at: now };
}
export type ChatMode = "site_ai" | "our_ai" | "human";
export type UpIn = {
    mode: ChatMode;
    taken: boolean;
    esc: {
        at: number;
        why: string;
    } | null;
    turns: Turns;
    text: string;
    now: number;
};
export type UpDecision = {
    act: "human";
    why: "only_human" | "taken" | "escalated";
} | {
    act: "escalate";
    why: EscWhy;
    turns: {
        n: number;
        at: number;
    };
} | {
    act: "ai" | "member";
    turns: {
        n: number;
        at: number;
    };
};
export function decideUp(s: UpIn): UpDecision {
    if (s.mode === "human")
        return { act: "human", why: "only_human" };
    if (s.taken)
        return { act: "human", why: "taken" };
    if (s.esc && s.now - s.esc.at < ESC_TTL_MS)
        return { act: "human", why: "escalated" };
    const turns = nextTurns(s.turns, s.now);
    if (wantsHuman(s.text))
        return { act: "escalate", why: "asked_human", turns };
    if (notHelped(s.text))
        return { act: "escalate", why: "not_helped", turns };
    if (turns.n > REPEAT_FOLLOWUPS)
        return { act: "escalate", why: "repeat", turns };
    return { act: s.mode === "our_ai" ? "member" : "ai", turns };
}
const cfgGet = async (db: D1Database, k: string): Promise<string> => String(((await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null)) as any)?.v || "");
const cfgSet = (db: D1Database, k: string, v: string) => db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES (?, ?)").bind(k, v).run();
const cfgDel = (db: D1Database, k: string) => db.prepare("DELETE FROM board_config WHERE k = ?").bind(k).run().catch(() => { });
const parse = (s: string) => { try {
    return JSON.parse(s || "null");
}
catch {
    return null;
} };
export async function escOf(db: D1Database, vg: number): Promise<{
    at: number;
    why: string;
} | null> {
    const j = parse(await cfgGet(db, `sup_esc_${vg}`));
    return j && Number(j.at) > 0 ? { at: Number(j.at), why: String(j.why || "") } : null;
}
export async function turnsOf(db: D1Database, vg: number): Promise<Turns> {
    const j = parse(await cfgGet(db, `sup_aiturn_${vg}`));
    return j && Number(j.at) > 0 ? { n: Number(j.n) || 0, at: Number(j.at) } : null;
}
export async function saveTurns(db: D1Database, vg: number, t: {
    n: number;
    at: number;
}): Promise<void> { await cfgSet(db, `sup_aiturn_${vg}`, JSON.stringify(t)); }
export async function markEscalated(db: D1Database, vg: number, why: EscWhy, now: number): Promise<boolean> {
    const e = await escOf(db, vg);
    if (e && now - e.at < ESC_TTL_MS)
        return false;
    await cfgSet(db, `sup_esc_${vg}`, JSON.stringify({ at: now, why }));
    await cfgDel(db, `sup_aiturn_${vg}`);
    return true;
}
export async function clearAiFirst(db: D1Database, vg: number): Promise<void> {
    await cfgDel(db, `sup_esc_${vg}`);
    await cfgDel(db, `sup_aiturn_${vg}`);
}
export const SUP_ESC_NOTICE: Record<string, string> = {
    zh: "已为你转人工，请稍等，工作人员会在这里回复你。",
    "zh-hant": "已為你轉人工，請稍等，工作人員會在這裡回覆你。",
    en: "I've passed this to a member of our team. Please wait a moment — they'll reply right here.",
    es: "Te he pasado con una persona del equipo. Espera un momento: te responderán aquí mismo.",
    vi: "Mình đã chuyển bạn sang nhân viên hỗ trợ. Bạn chờ một chút nhé, nhân viên sẽ trả lời ngay tại đây.",
    ko: "상담원에게 연결해 드렸어요. 잠시만 기다려 주세요. 여기에서 답변드릴게요.",
    ja: "担当者におつなぎしました。少々お待ちください。ここで返信いたします。",
};
export function escNotice(lang: string): string {
    const l = String(lang || "").toLowerCase();
    if (/^zh-(hant|tw|hk|mo)/.test(l))
        return SUP_ESC_NOTICE["zh-hant"];
    if (/^zh/.test(l))
        return SUP_ESC_NOTICE.zh;
    return SUP_ESC_NOTICE[l.split("-")[0]] || SUP_ESC_NOTICE.en;
}
export const aiAuthor = (label: string) => `${String(label || "").trim() || "Support"} · AI`;
