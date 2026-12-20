import { WS_PRICE_DEFAULT, WS_PRICE_CNY_DEFAULT, wsPriceCents, wsPriceCnyFen } from "./boardWsPolicy";
import { SUPPORT_PLANS } from "./ossSupport108185";
export type YrPrice = {
    usdCents: number;
    cnyFen: number;
};
const money = (sym: string, cents: number) => sym + (cents % 100 ? (cents / 100).toFixed(2) : (cents / 100).toLocaleString("en-US"));
export async function wsYrPriceOf(home: D1Database): Promise<YrPrice> {
    const [usdCents, cnyFen] = await Promise.all([wsPriceCents(home, "yr"), wsPriceCnyFen(home, "yr")]);
    return { usdCents, cnyFen };
}
const okYr = (v: any): v is YrPrice => !!v && Number.isFinite(v.usdCents) && v.usdCents >= 50 && Number.isFinite(v.cnyFen) && v.cnyFen >= 0;
let cache: {
    at: number;
    v: YrPrice;
} | null = null;
export async function loadYrPrice(bi: any, now = Date.now()): Promise<YrPrice> {
    if (cache && now - cache.at < 600000)
        return cache.v;
    let v: YrPrice = { usdCents: WS_PRICE_DEFAULT.yr, cnyFen: WS_PRICE_CNY_DEFAULT.yr || 0 };
    try {
        const got = bi?.wsYrPrice ? await Promise.race([bi.wsYrPrice(), new Promise((r) => setTimeout(() => r(null), 2000))]) : null;
        if (okYr(got)) {
            v = { usdCents: got.usdCents, cnyFen: got.cnyFen };
            cache = { at: now, v };
        }
    }
    catch { }
    return v;
}
export const _resetYrCache = () => { cache = null; };
export function legalPriceTable(yr?: YrPrice): Record<string, string> {
    const y = yr || { usdCents: WS_PRICE_DEFAULT.yr, cnyFen: WS_PRICE_CNY_DEFAULT.yr || 0 };
    return {
        app_yr_usd: money("$", y.usdCents),
        app_yr_cny: money("¥", y.cnyFen),
        support_once_usd: money("$", SUPPORT_PLANS.once.usdCents),
        support_once_cny: money("¥", SUPPORT_PLANS.once.cnyFen),
        support_year_usd: money("$", SUPPORT_PLANS.year.usdCents),
        support_year_cny: money("¥", SUPPORT_PLANS.year.cnyFen),
    };
}
export function fillLegalPrices(md: string, yr?: YrPrice): string {
    if (!md || md.indexOf("{{price:") < 0)
        return md;
    const t = legalPriceTable(yr);
    return md.replace(/\{\{price:([a-z_]+)\}\}/g, (all, k) => t[k] ?? all);
}
