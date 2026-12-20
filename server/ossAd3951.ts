export type OssAd = {
    text: string;
    url: string;
    link?: string;
    lang?: "zh" | "en";
};
export const OSS_AD_KEY = "oss_ads";
export const OFFICIAL_AD_KEY = "official_ads";
export const OSS_AD_MAX = 20;
const httpsOk = (u: string) => { try {
    const x = new URL(u);
    return x.protocol === "https:" && !!x.hostname && !x.username && !x.password;
}
catch {
    return false;
} };
export function cleanOssAds(input: unknown): {
    ok: true;
    items: OssAd[];
} | {
    ok: false;
    error: string;
} {
    if (!Array.isArray(input))
        return { ok: false, error: "要一个数组" };
    if (input.length > OSS_AD_MAX)
        return { ok: false, error: `最多 ${OSS_AD_MAX} 条` };
    const items: OssAd[] = [];
    for (const [i, raw] of input.entries()) {
        const r: any = raw || {};
        const text = String(r.text ?? "").trim(), url = String(r.url ?? "").trim(), link = r.link == null ? "" : String(r.link).trim();
        if (!text || [...text].length > 140)
            return { ok: false, error: `第 ${i + 1} 条：文案要 1–140 字` };
        if (!httpsOk(url) || url.length > 500)
            return { ok: false, error: `第 ${i + 1} 条：链接只认 https://` };
        if ([...link].length > 20)
            return { ok: false, error: `第 ${i + 1} 条：按钮字最多 20 字` };
        const lang = r.lang == null || r.lang === "" ? "" : String(r.lang);
        if (lang && lang !== "zh" && lang !== "en")
            return { ok: false, error: `第 ${i + 1} 条：lang 只认 zh / en` };
        items.push({ text, url, ...(link ? { link } : {}), ...(lang ? { lang: lang as "zh" | "en" } : {}) });
    }
    return { ok: true, items };
}
export async function readOssAds(db: D1Database | undefined, key: string = OSS_AD_KEY): Promise<OssAd[]> {
    if (!db)
        return [];
    const row: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(key).first().catch(() => null);
    let arr: unknown;
    try {
        arr = JSON.parse(String(row?.v || "[]"));
    }
    catch {
        return [];
    }
    if (!Array.isArray(arr))
        return [];
    const out: OssAd[] = [];
    for (const x of arr.slice(0, OSS_AD_MAX)) {
        const c = cleanOssAds([x]);
        if (c.ok)
            out.push(c.items[0]);
    }
    return out;
}
export const OSS_AD_HEADERS: Record<string, string> = {
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
};
