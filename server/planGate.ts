import { TRPCError } from "@trpc/server";
import { getCurrentTenantId } from "./db";
import { isOssBuild } from "../shared/ossBuild";
import { featuresForPlan, type Features } from "./tenantUsage";
import { PLAN_LABEL } from "../shared/planRules";
import { msg, hasMsg, type MsgKey } from "./messages";
export type FeatureKey = keyof Features;
export const UPGRADE_PATH = "后台左侧菜单「升级」";
const PLAN_ORDER = ["free", "starter", "pro", "unlimited"] as const;
export function minPlanFor(key: FeatureKey): string | null {
    for (const p of PLAN_ORDER)
        if (featuresForPlan(p)[key])
            return p;
    return null;
}
const planZh = (plan: string) => PLAN_LABEL[plan]?.zh || plan;
export const FEATURE_LABEL: Record<FeatureKey, string> = {
    customDomain: "绑定自己的域名",
    sms: "短信",
    affiliate: "联盟营销",
    webinar: "研讨会漏斗",
    approval: "退款审批",
    savedReports: "保存报表",
    adaptiveFunnel: "自适应漏斗",
    subSites: "开子账户",
    adminCopilot: "后台问 AI 助手",
    botQa: "Telegram 问答",
};
export function upgradeMessage(key: FeatureKey, plan: string): string {
    const need = minPlanFor(key);
    const fk = `feature.${key}`, pl = (p: string) => (hasMsg(`plan.label.${p}`) ? msg(`plan.label.${p}` as MsgKey) : planZh(p));
    const what = hasMsg(fk) ? msg(fk) : (FEATURE_LABEL[key] || String(key));
    if (!need)
        return msg("plan.none", { feature: what });
    return msg("plan.locked", { feature: what, need: pl(need), now: pl(plan), path: msg("plan.upgradePath") });
}
export function upgradeMessageForStaff(key: FeatureKey): string {
    const need = minPlanFor(key);
    const fk = `feature.${key}`, pl = (p: string) => (hasMsg(`plan.label.${p}`) ? msg(`plan.label.${p}` as MsgKey) : planZh(p));
    const what = hasMsg(fk) ? msg(fk) : (FEATURE_LABEL[key] || String(key));
    if (!need)
        return msg("plan.none", { feature: what });
    return msg("plan.lockedAskOwner", { feature: what, need: pl(need) });
}
type PlanState = {
    kind: "single";
} | {
    kind: "plan";
    plan: string;
} | {
    kind: "unknown";
};
const FRESH_MS = 60000;
const STALE_OK_MS = 10 * 60000;
const cache = new Map<string, {
    plan: string;
    at: number;
}>();
export function clearPlanCache(): void { cache.clear(); }
export async function currentTenantPlan(opts?: {
    fresh?: boolean;
}): Promise<PlanState> {
    return { kind: "single" };
    let tid: string | null = null;
    try {
        tid = getCurrentTenantId() ?? null;
    }
    catch {
        tid = null;
    }
    if (!tid)
        return { kind: "single" };
    const now = Date.now();
    const hit = cache.get(tid);
    if (!opts?.fresh && hit && now - hit.at < FRESH_MS)
        return { kind: "plan", plan: hit.plan };
    try {
        const { getPlatformControlDb } = await import("./platformContext");
        const controlDb = getPlatformControlDb();
        if (!controlDb)
            throw new Error("no control db");
        const { drizzle } = await import("drizzle-orm/d1");
        const { eq } = await import("drizzle-orm");
        const { tenants } = await import("../drizzle/controlSchema");
        const [row] = await drizzle(controlDb).select({ plan: tenants.plan }).from(tenants).where(eq(tenants.id, tid)).limit(1);
        const plan = row ? String(row.plan || "free") : null;
        if (plan === null) {
            cache.set(tid, { plan: "free", at: now });
            return { kind: "plan", plan: "free" };
        }
        cache.set(tid, { plan, at: now });
        return { kind: "plan", plan };
    }
    catch {
        if (hit && now - hit.at < STALE_OK_MS)
            return { kind: "plan", plan: hit.plan };
        return { kind: "unknown" };
    }
}
export type FeatureVerdict = {
    ok: true;
} | {
    ok: false;
    message: string;
    needUpgrade: boolean;
    unknown?: boolean;
};
export async function checkFeature(key: FeatureKey, opts?: {
    quiet?: boolean;
}): Promise<FeatureVerdict> {
    let st = await currentTenantPlan();
    if (st.kind === "plan" && !featuresForPlan(st.plan)[key])
        st = await currentTenantPlan({ fresh: true });
    if (st.kind === "single")
        return { ok: true };
    if (st.kind === "unknown") {
        return {
            ok: false, needUpgrade: false, unknown: true,
            message: msg("plan.unknown"),
        };
    }
    if (featuresForPlan(st.plan)[key])
        return { ok: true };
    if (!opts?.quiet)
        try {
            const { secEvent } = await import("./securityEvents");
            await secEvent({ kind: "plan_gate_denied", severityHint: "p2", target: String(key), detail: { plan: st.plan } });
        }
        catch { }
    let fmhHint = "";
    if (key === "customDomain" && !opts?.quiet) {
        try {
            fmhHint = await (await import("./firstMonthHalf")).fmhHintForCurrentTenant();
        }
        catch { }
    }
    return { ok: false, needUpgrade: true, message: upgradeMessage(key, st.plan) + fmhHint };
}
export async function assertFeature(key: FeatureKey): Promise<void> {
    const v = await checkFeature(key);
    if (v.ok)
        return;
    throw new TRPCError({ code: v.unknown ? "INTERNAL_SERVER_ERROR" : "FORBIDDEN", message: v.message });
}
export async function countQuotaVerdict(kind: import("./tenantUsage").CountQuotaKind, adding = 1): Promise<{
    ok: true;
} | {
    ok: false;
    message: string;
    hint: string;
    used: number;
    cap: number;
    plan: string;
}> {
    try {
        const { getCurrentD1 } = await import("./db");
        const d1 = getCurrentD1();
        if (!d1)
            return { ok: true };
        let st = await currentTenantPlan();
        if (st.kind !== "plan")
            return { ok: true };
        const { checkCountQuota } = await import("./tenantUsage");
        let g = await checkCountQuota(d1, st.plan, kind, adding);
        if (!g.ok) {
            st = await currentTenantPlan({ fresh: true });
            if (st.kind !== "plan")
                return { ok: true };
            g = await checkCountQuota(d1, st.plan, kind, adding);
        }
        if (g.ok)
            return { ok: true };
        try {
            const { secEvent } = await import("./securityEvents");
            await secEvent({ kind: "plan_quota_denied", target: String(kind), detail: { plan: st.plan, used: g.used, cap: g.cap } });
        }
        catch { }
        let fmhHint = "";
        if (kind === "course" || kind === "bookingType") {
            try {
                const { fmhHintForCurrentTenant } = await import("./firstMonthHalf");
                fmhHint = await fmhHintForCurrentTenant();
            }
            catch { }
        }
        return { ok: false, message: g.message, hint: fmhHint ? `${g.hint}${fmhHint}` : g.hint, used: g.used, cap: g.cap, plan: st.plan };
    }
    catch {
        return { ok: true };
    }
}
export async function assertCountQuotaShared(kind: import("./tenantUsage").CountQuotaKind, adding = 1): Promise<void> {
    const v = await countQuotaVerdict(kind, adding);
    if (!v.ok)
        throw new TRPCError({ code: "FORBIDDEN", message: /[。！？]$/.test(v.message) ? `${v.message}${v.hint}` : `${v.message} ${v.hint}` });
}
export async function courseActivateVerdict(productId: number | null): Promise<{
    ok: true;
} | {
    ok: false;
    message: string;
    cap: number;
    published: number;
    plan: string;
}> {
    try {
        const { getCurrentD1 } = await import("./db");
        const d1 = getCurrentD1();
        if (!d1)
            return { ok: true };
        let st = await currentTenantPlan();
        if (st.kind !== "plan")
            return { ok: true };
        const { countQuotaCap } = await import("./tenantUsage");
        let cap = countQuotaCap(st.plan, "course");
        if (!cap)
            return { ok: true };
        const r: any = await d1.prepare(`SELECT COUNT(*) AS n FROM products WHERE type = 'course' AND status = 'active' AND id <> ?`).bind(Number(productId) || 0).first();
        const published = Number(r?.n || 0);
        if (published < cap)
            return { ok: true };
        st = await currentTenantPlan({ fresh: true });
        if (st.kind !== "plan")
            return { ok: true };
        cap = countQuotaCap(st.plan, "course");
        if (!cap || published < cap)
            return { ok: true };
        const { msg, hasMsg } = await import("./messages");
        const { PLAN_LABEL } = await import("../shared/planRules");
        const lk = PLAN_LABEL[st.plan]?.key || "";
        const planName = hasMsg(lk) ? msg(lk) : PLAN_LABEL[st.plan]?.zh || st.plan;
        return { ok: false, message: msg("quota.courseActivate", { plan: planName, cap, published }), cap, published, plan: st.plan };
    }
    catch {
        const { msg } = await import("./messages");
        return { ok: false, message: msg("plan.unknown"), cap: 0, published: 0, plan: "" };
    }
}
export async function activateCourseProductIfRoom(productId: number, now = Date.now()): Promise<boolean> {
    const { getCurrentD1 } = await import("./db");
    const d1 = getCurrentD1();
    if (!d1)
        return false;
    const st = await currentTenantPlan();
    const { countQuotaCap } = await import("./tenantUsage");
    const cap = st.kind === "plan" ? countQuotaCap(st.plan, "course") : 0;
    const r: any = await d1.prepare(`UPDATE products SET status = 'active', isActive = 1, updatedAt = ? WHERE id = ? AND type = 'course' AND (? = 0 OR (SELECT COUNT(*) FROM products WHERE type = 'course' AND status = 'active' AND id <> ?) < ?)`).bind(now, productId, cap, productId, cap).run();
    return !!r?.meta?.changes;
}
export async function countQuotaStatus(kind: import("./tenantUsage").CountQuotaKind): Promise<{
    plan: string;
    used: number;
    cap: number;
    over: number;
    what: string;
    howToFree: string;
} | null> {
    try {
        const { getCurrentD1 } = await import("./db");
        const d1 = getCurrentD1();
        if (!d1)
            return null;
        const st = await currentTenantPlan();
        if (st.kind !== "plan")
            return null;
        const { countQuotaCap, countQuotaUsed, countQuotaLabel } = await import("./tenantUsage");
        const cap = countQuotaCap(st.plan, kind);
        if (!cap)
            return null;
        const used = await countQuotaUsed(d1, kind);
        const { what, howToFree } = countQuotaLabel(kind);
        return { plan: st.plan, used, cap, over: Math.max(0, used - cap), what, howToFree };
    }
    catch {
        return null;
    }
}
