import { WS_LIMITS } from "./boardWsPolicy";
export const DK3112_TIERS = ["t1", "t5", "t15"] as const;
export type Dk3112Tier = (typeof DK3112_TIERS)[number];
export type Dk3112Row = {
    tier: Dk3112Tier;
    humans: number;
    ai: number;
};
export function dk3112Rows(): Dk3112Row[] {
    const lim = (n: "humans" | "ai", t: Dk3112Tier) => Number(WS_LIMITS.find((l) => l.name === n)!.dflt[t]);
    return DK3112_TIERS.map((tier) => ({ tier, humans: lim("humans", tier), ai: lim("ai", tier) }));
}
export const DK3112_LANGS = ["zh", "zh-hant", "en", "es", "vi", "ko", "ja"] as const;
export type Dk3112Lang = (typeof DK3112_LANGS)[number];
export function dk3112PricingUrl(lang: unknown): string {
    const l = String(lang || "");
    return (DK3112_LANGS as readonly string[]).includes(l) && l !== "zh" ? `https://dlxai.ai/pricing?lang=${l}` : "https://dlxai.ai/pricing";
}
export const DK3112_TEXT: Record<Dk3112Lang, {
    title: string;
    body: string;
    line: string;
    go: string;
    plan: Record<Dk3112Tier, string>;
}> = {
    zh: { title: "搭配 DlxAi 建站", body: "买 DlxAi 建站套餐，AI 超级 App 已包含：", line: "{p}：{h} 人 + {a} 个 AI", go: "看 DlxAi 建站套餐",
        plan: { t1: "标准版", t5: "专业版", t15: "商务版" } },
    "zh-hant": { title: "搭配 DlxAi 建站", body: "買 DlxAi 建站方案，AI 超級 App 已包含：", line: "{p}：{h} 人 + {a} 個 AI", go: "看 DlxAi 建站方案",
        plan: { t1: "標準版", t5: "專業版", t15: "商務版" } },
    en: { title: "Pair it with DlxAi websites", body: "Get a DlxAi website plan and AI Supers App is included:", line: "{p}: {h} people + {a} AIs", go: "See DlxAi website plans",
        plan: { t1: "Standard", t5: "Pro", t15: "Business" } },
    es: { title: "Combínalo con los sitios web de DlxAi", body: "Con un plan de sitio web de DlxAi, AI Supers App ya está incluida:", line: "{p}: {h} personas + {a} IA", go: "Ver planes de sitio web de DlxAi",
        plan: { t1: "Estándar", t5: "Pro", t15: "Business" } },
    vi: { title: "Dùng kèm website DlxAi", body: "Mua gói website DlxAi là đã có sẵn AI Supers App:", line: "{p}: {h} người + {a} AI", go: "Xem các gói website DlxAi",
        plan: { t1: "Tiêu chuẩn", t5: "Chuyên nghiệp", t15: "Doanh nghiệp" } },
    ko: { title: "DlxAi 웹사이트와 함께", body: "DlxAi 웹사이트 요금제를 구매하면 AI Supers App이 포함됩니다:", line: "{p}: {h}명 + AI {a}개", go: "DlxAi 웹사이트 요금제 보기",
        plan: { t1: "스탠다드", t5: "프로", t15: "비즈니스" } },
    ja: { title: "DlxAi のサイト作成とセットで", body: "DlxAi のサイト作成プランを購入すると、AI Supers App が含まれます：", line: "{p}：{h}人 + AI {a}体", go: "DlxAi のサイト作成プランを見る",
        plan: { t1: "スタンダード", t5: "プロ", t15: "ビジネス" } },
};
export function dk3112Lines(lang: unknown): string[] {
    const T = DK3112_TEXT[(DK3112_LANGS as readonly string[]).includes(String(lang)) ? (lang as Dk3112Lang) : "en"];
    return dk3112Rows().map((r) => T.line.replace("{p}", T.plan[r.tier]).replace("{h}", String(r.humans)).replace("{a}", String(r.ai)));
}
export function dk3112CmsLang(siteLocale: string): Dk3112Lang { return siteLocale === "zh-hans" ? "zh" : ((DK3112_LANGS as readonly string[]).includes(siteLocale) ? (siteLocale as Dk3112Lang) : "en"); }
export function dk3112CmsCard(siteLocale: string, style: "as" | "pr"): string {
    const l = dk3112CmsLang(siteLocale), T = DK3112_TEXT[l], url = dk3112PricingUrl(l);
    const li = dk3112Lines(l).map((x) => `<li>${x}</li>`).join("");
    return style === "as"
        ? `<div class="plan" id="dk3112" style="margin-top:18px"><div class="pn">${T.title}</div><p class="sm">${T.body}</p><ul class="ft">${li}</ul><a class="as-btn" href="${url}">${T.go}</a></div>`
        : `<div class="pr-card" id="dk3112" style="max-width:1100px;margin:20px auto 0"><h3>${T.title}</h3><p class="pr-desc">${T.body}</p><ul>${li}</ul><a class="pr-btn" href="${url}">${T.go}</a></div>`;
}
export function dk3112InsertCard(html: string, siteLocale: string): string | null {
    const clean = html.replace(/\n<div class="plan" id="dk3112"[^]*?<\/a><\/div>/, "").replace(/<div class="pr-card" id="dk3112"[^]*?<\/a><\/div>\n/, "");
    if (clean.includes('<div class="as">')) {
        const at = clean.indexOf('\n<p class="sm" style="margin-top:14px"><a href="/p/plans"');
        if (at < 0)
            return null;
        return clean.slice(0, at) + "\n" + dk3112CmsCard(siteLocale, "as") + clean.slice(at);
    }
    if (clean.includes('<div class="pr-grid">')) {
        const end = clean.lastIndexOf("</div>");
        if (end < 0)
            return null;
        return clean.slice(0, end) + dk3112CmsCard(siteLocale, "pr") + "\n" + clean.slice(end);
    }
    return null;
}
