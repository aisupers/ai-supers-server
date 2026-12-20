export const WS_TIERS = ["free", "t1", "t5", "yr", "t15"] as const;
export type WsTier = (typeof WS_TIERS)[number];
export const WS_TIER_LABEL: Record<WsTier, string> = { free: "免费版", t1: "标准版", t5: "专业版", yr: "年费", t15: "商务版" };
export const WS_TIER_PUBLIC: Record<WsTier, string> = { free: "免费版", t1: "标准版（dlxai.ai 套餐自带）", t5: "专业版（dlxai.ai 套餐自带）", yr: "年费", t15: "商务版（dlxai.ai 套餐自带）" };
export const isWsTier = (v: unknown): v is WsTier => (WS_TIERS as readonly string[]).includes(v as any);
export const wsTierRank = (t: WsTier): number => WS_TIERS.indexOf(t);
export const tierInterval = (t: unknown): "year" | "month" => (t === "yr" ? "year" : "month");
export const tierDays = (t: unknown): number => (t === "yr" ? 365 : 31);
export const WS_SALE_TIERS = ["yr"] as const;
export function tierOfPlatformPlan(plan: unknown): Exclude<WsTier, "free"> | null {
    return plan === "unlimited" ? "t15" : plan === "pro" ? "t5" : plan === "starter" ? "t1" : null;
}
export function maxTier(a: WsTier | null | undefined, b: WsTier | null | undefined): WsTier {
    const x = a && isWsTier(a) ? a : "free", y = b && isWsTier(b) ? b : "free";
    return wsTierRank(x) >= wsTierRank(y) ? x : y;
}
export function bestTier(plans: unknown[]): Exclude<WsTier, "free"> | null {
    let best: Exclude<WsTier, "free"> | null = null;
    for (const p of plans) {
        const t = tierOfPlatformPlan(p);
        if (t && (!best || wsTierRank(t) > wsTierRank(best)))
            best = t;
    }
    return best;
}
