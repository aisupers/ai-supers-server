import { SUPPORT_PLANS } from "./ossSupport108185";
import { WS_LIMITS, WS_PRICE_DEFAULT, WS_PRICE_ORIG_DEFAULT, WS_PRICE_CNY_DEFAULT, WS_PRICE_ORIG_CNY_DEFAULT, type LimitName } from "./boardWsPolicy";
export const SUPPORT_PRICE_108216 = {
    once: { usd: SUPPORT_PLANS.once.usdCents, cny: SUPPORT_PLANS.once.cnyFen },
    year: { usd: SUPPORT_PLANS.year.usdCents, cny: SUPPORT_PLANS.year.cnyFen, remote: SUPPORT_PLANS.year.remote },
} as const;
export const CM108328_FREE_SPEC = ["humans", "ai", "groups", "storage_mb", "msg_keep"] as const;
export const CM108216_SPEC = ["humans", "ai", "groups", "storage_mb", "plugins", "connectors", "mindmaps", "docs"] as const;
export type Cm108216 = {
    yr: {
        usd: number;
        origUsd: number;
        cny: number;
        origCny: number;
        spec: Record<(typeof CM108216_SPEC)[number], number>;
    };
    support: typeof SUPPORT_PRICE_108216;
    free: {
        spec: Record<(typeof CM108328_FREE_SPEC)[number], number>;
    };
};
export function cm108216(): Cm108216 {
    const lim = (n: LimitName, t: "yr" | "free" = "yr") => Number(WS_LIMITS.find((l) => l.name === n)?.dflt[t] ?? 0);
    return {
        yr: {
            usd: WS_PRICE_DEFAULT.yr, origUsd: WS_PRICE_ORIG_DEFAULT.yr || 0, cny: WS_PRICE_CNY_DEFAULT.yr || 0, origCny: WS_PRICE_ORIG_CNY_DEFAULT.yr || 0,
            spec: Object.fromEntries(CM108216_SPEC.map((n) => [n, lim(n)])) as Cm108216["yr"]["spec"],
        },
        support: SUPPORT_PRICE_108216,
        free: { spec: Object.fromEntries(CM108328_FREE_SPEC.map((n) => [n, lim(n, "free")])) as Cm108216["free"]["spec"] },
    };
}
