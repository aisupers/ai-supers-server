// Not part of the open-source edition (official service only). Same exports, no behaviour — the open-source build never takes these paths.
/* eslint-disable */

export const SUPPORT_PLANS: Record<SupportPlan, {
    usdCents: number;
    cnyFen: number;
    days: number | null;
    remote: number;
    computers: number;
    swaps: number;
    aiConsult: boolean;
}> = {
    once: { usdCents: 5800, cnyFen: 35800, days: null, remote: 0, computers: 0, swaps: 0, aiConsult: false },
    year: { usdCents: 15800, cnyFen: 108800, days: 365, remote: 30, computers: 2, swaps: 2, aiConsult: true },
};
