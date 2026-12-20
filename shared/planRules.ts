export const TRIAL_DAYS = 0;
export const STARTER_REFUND_DAYS = 14;
export function trialDaysLeftFrom(trialEndsAt: Date | number | string | null | undefined): number | null {
    if (TRIAL_DAYS <= 0)
        return null;
    const ms = trialEndsAt ? new Date(trialEndsAt as any).getTime() : NaN;
    if (!Number.isFinite(ms))
        return null;
    return Math.max(0, Math.ceil((ms - Date.now()) / 86400000));
}
export const PLAN_LABEL: Record<string, {
    key: string;
    zh: string;
}> = {
    free: { key: "plan.label.free", zh: "长期免费" },
    trial: { key: "plan.label.free", zh: "长期免费" },
    starter: { key: "plan.label.starter", zh: "标准版" },
    pro: { key: "plan.label.pro", zh: "专业版" },
    unlimited: { key: "plan.label.unlimited", zh: "商务版" },
    internal: { key: "plan.label.internal", zh: "平台" },
};
export function planPriceUsd(cents: number | null | undefined): string {
    const n = Number(cents || 0) / 100;
    return n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}
export const PLAN_YEARLY_MONTHS = 10;
export function planYearlyCents(monthlyCents: number | null | undefined): number {
    return Math.round(Number(monthlyCents || 0)) * PLAN_YEARLY_MONTHS;
}
