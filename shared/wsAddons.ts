export type AddonEffect = {
    limit: "rows_day" | "reqs_day" | "reqs_per_min" | "storage_mb" | "ai" | "humans" | "groups";
    mode: "set" | "add";
    value: number;
} | {
    feature: "review" | "tts" | "bigfile" | "site" | "translate" | "voice";
};
export const ADDON_SALE_OPEN = false;
export type AddonDef = {
    id: string;
    label: string;
    en: string;
    effects: AddonEffect[];
    usd: number;
    cny: number;
    annualOnly?: true;
};
export const ADDON_DAYS = 365;
export const WS_ADDONS: AddonDef[] = [
    { id: "speed_2x", label: "速度 2 倍（每分钟 1200 次）", en: "2× speed (1,200 requests/min)", effects: [{ limit: "reqs_per_min", mode: "set", value: 1200 }, { limit: "rows_day", mode: "set", value: 20000000 }, { limit: "reqs_day", mode: "set", value: 1000000 }], usd: 970, cny: 6900, annualOnly: true },
    { id: "speed_5x", label: "速度 5 倍（每分钟 3000 次）", en: "5× speed (3,000 requests/min)", effects: [{ limit: "reqs_per_min", mode: "set", value: 3000 }, { limit: "rows_day", mode: "set", value: 50000000 }, { limit: "reqs_day", mode: "set", value: 2500000 }], usd: 2970, cny: 21800, annualOnly: true },
    { id: "storage_10g", label: "文件空间 +10GB", en: "+10 GB file storage", effects: [{ limit: "storage_mb", mode: "add", value: 10240 }], usd: 770, cny: 5600, annualOnly: true },
    { id: "storage_50g", label: "文件空间 +50GB", en: "+50 GB file storage", effects: [{ limit: "storage_mb", mode: "add", value: 51200 }], usd: 2970, cny: 21800, annualOnly: true },
    { id: "storage_200g", label: "文件空间 +200GB", en: "+200 GB file storage", effects: [{ limit: "storage_mb", mode: "add", value: 204800 }], usd: 9770, cny: 71800, annualOnly: true },
    { id: "rows_a", label: "读库加量包 A（每天 1000 万行）", en: "Database read pack A (10M rows/day)", effects: [{ limit: "rows_day", mode: "set", value: 10000000 }, { limit: "reqs_day", mode: "set", value: 250000 }], usd: 0, cny: 0 },
    { id: "rows_b", label: "读库加量包 B（每天 5000 万行）", en: "Database read pack B (50M rows/day)", effects: [{ limit: "rows_day", mode: "set", value: 50000000 }, { limit: "reqs_day", mode: "set", value: 1250000 }], usd: 0, cny: 0 },
    { id: "rows_c", label: "读库加量包 C（每天 2 亿行）", en: "Database read pack C (200M rows/day)", effects: [{ limit: "rows_day", mode: "set", value: 200000000 }, { limit: "reqs_day", mode: "set", value: 5000000 }], usd: 0, cny: 0 },
    { id: "review", label: "审片", en: "Video review", effects: [{ feature: "review" }], usd: 0, cny: 0 },
    { id: "tts", label: "朗读", en: "Read aloud", effects: [{ feature: "tts" }], usd: 0, cny: 0 },
    { id: "bigfile", label: "大文件（单个超过 95MB）", en: "Large files (over 95 MB)", effects: [{ feature: "bigfile" }], usd: 0, cny: 0 },
];
export const addonById = (id: unknown) => WS_ADDONS.find((a) => a.id === id) || null;
export const isAddonId = (id: unknown): id is string => !!addonById(id);
export function applyAddonLimit(base: number, limit: string, owned: string[]): number {
    if (base === 0)
        return 0;
    let v = base, add = 0;
    for (const id of owned)
        for (const e of addonById(id)?.effects || []) {
            if (!("limit" in e) || e.limit !== limit)
                continue;
            if (e.mode === "set")
                v = Math.max(v, e.value);
            else
                add += e.value;
        }
    return v + add;
}
export const addonFeatureOn = (feature: string, owned: string[]) => owned.some((id) => (addonById(id)?.effects || []).some((e) => "feature" in e && e.feature === feature));
