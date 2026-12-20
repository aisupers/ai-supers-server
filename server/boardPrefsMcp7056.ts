export const PREFS_AI_KEYS: Record<string, string> = {
    quiet: "免打扰时段（通知）", dnd: "不提醒的会话（通知）",
    trlang: "翻译成哪种语言", trlangc: "翻译语言（自定义）", trauto: "自动翻译",
    tts: "朗读开关", ttsv: "朗读用哪个声音", ttsauto: "自动朗读", ttsch: "哪些会话朗读", vauto: "语音消息自动播", vrate: "朗读 / 播放速度",
    title: "窗口标题显示", sendkey: "回车发送还是换行", bgc: "聊天背景色", cbg: "聊天背景", pcoloff: "不按项目组上色", rail: "左边项目栏",
};
const okVal = (v: unknown) => v == null || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))
    || (typeof v === "string" && v.length <= 200) || (Array.isArray(v) && v.length <= 200 && v.every((x) => typeof x === "string" && x.length <= 100));
export function prefsPick(all: unknown): Record<string, unknown> {
    const o: any = all && typeof all === "object" ? all : {};
    return Object.fromEntries(Object.keys(PREFS_AI_KEYS).filter((k) => k in o).map((k) => [k, o[k]]));
}
export function prefsMerge(cur: unknown, set: unknown): {
    prefs: Record<string, unknown>;
} | {
    error: string;
} {
    if (!set || typeof set !== "object" || Array.isArray(set))
        return { error: "set 要是 {键: 值}" };
    const bad = Object.keys(set).filter((k) => !(k in PREFS_AI_KEYS));
    if (bad.length)
        return { error: `这些键 AI 不能改：${bad.join("、")}（只能改：${Object.keys(PREFS_AI_KEYS).join(" / ")}）` };
    const badV = Object.entries(set as any).filter(([, v]) => !okVal(v)).map(([k]) => k);
    if (badV.length)
        return { error: `值不对：${badV.join("、")}` };
    return { prefs: { ...(cur && typeof cur === "object" ? (cur as any) : {}), ...(set as any) } };
}
