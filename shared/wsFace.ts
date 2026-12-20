const PAIRS: Array<[
    RegExp,
    string
]> = [
    [/工作台主人/g, "主人"],
    [/(?:老板|主人)?[、和或]?(?:测试负责人|秘书)?[、和或]?(?:这个项目的经理|管这个群的项目经理|项目经理)/g, "主人"],
    [/(?:老板[、和或]测试负责人|测试负责人[、和或]老板|老板[、和或]秘书|秘书[、和或]老板)/g, "主人"],
    [/测试负责人/g, "主人"],
    [/老板/g, "主人"],
    [/甲方/g, "成员"],
    [/研发/g, "AI 员工"],
    [/项目组|项目/g, "团队"],
    [/主线/g, "我的团队"],
    [/董秘|秘书/g, "助手"],
];
export const WS_FACE_SRC: Array<[
    string,
    string
]> = PAIRS.map(([re, to]) => [re.source, to]);
export function wsFace(s: string, keep: string[] = []): string {
    let t = String(s || "");
    const names = [...new Set(keep.map((k) => String(k || "")).filter((k) => k.length > 0 && t.includes(k)))].sort((a, b) => b.length - a.length);
    const held: string[] = [];
    for (const n of names)
        t = t.split(n).join(`\uE000${held.push(n) - 1}\uE001`);
    for (const [re, to] of PAIRS)
        t = t.replace(re, to);
    t = t.replace(/主人(?:[、和或]主人)+/g, "主人");
    return held.length ? t.replace(/\uE000(\d+)\uE001/g, (_, i) => held[Number(i)]) : t;
}
