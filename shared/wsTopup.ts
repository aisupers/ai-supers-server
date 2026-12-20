export const TOPUP_PACKS_USD = [10, 30, 100] as const;
export type TopupPack = (typeof TOPUP_PACKS_USD)[number];
export const isTopupPack = (v: unknown): v is TopupPack => (TOPUP_PACKS_USD as readonly number[]).includes(Number(v));
export const MILLS_PER_USD = 1000;
export const TR_OVERFLOW_MILLS_DEFAULT = 10;
export const usdToMills = (usd: number) => Math.round(usd * MILLS_PER_USD);
export const millsToUsd = (m: number) => (Math.max(0, m) / MILLS_PER_USD).toFixed(2);
