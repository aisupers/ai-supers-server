import type { D1Database } from "@cloudflare/workers-types";
export const SEC_KINDS = [
    "login_ok", "login_failed", "totp_failed", "email_code_failed", "account_locked",
    "agent_key_auth_failed", "agent_key_used", "agent_key_issued", "agent_key_revoked",
    "permission_denied", "plan_gate_denied", "plan_quota_denied", "restriction_denied", "rate_limited",
    "payment_creds_changed", "payment_channels_changed", "domain_bound", "domain_unbound",
    "refund_made", "dispute_opened", "payment_notify_rejected",
    "refund_requested",
    "oauth_authorized",
    "plan_changed", "site_status_changed", "platform_admin_action", "role_granted",
    "server_error",
    "backup_stale",
    "backup_cleanup_halt",
    "board_login_failed", "board_pin_failed", "board_sso", "board_sso_bind", "board_pw_reset_revoke", "board_hq_pair",
    "board_xws_enter",
    "board_xg_write", "board_xg_deny",
    "board_hqp_write", "board_hqp_deny",
    "board_route_ticket", "board_route_redeem", "board_route_redeem_fail",
    "ws_moderation",
    "platform_ai_budget",
    "prepaid_refund_after_upgrade",
    "tutorial_confirm_exempt",
    "fmh_then_coupon_failed",
    "danger_totp_toggled",
    "agent_access_revoke_failed",
] as const;
export type SecKind = (typeof SEC_KINDS)[number];
export type SecEvent = {
    kind: SecKind;
    severityHint?: "p0" | "p1" | "p2";
    actorType?: "customer" | "staff" | "admin" | "agent" | "platform" | "anon";
    actorId?: string | number | null;
    actorLabel?: string | null;
    ip?: string | null;
    country?: string | null;
    ua?: string | null;
    target?: string | null;
    detail?: Record<string, unknown> | null;
    requestId?: string | null;
    tenantId?: string | null;
};
export function maskEmail(e?: string | null): string {
    const s = String(e || "").trim();
    const at = s.indexOf("@");
    if (at <= 0)
        return s ? "***" : "";
    const name = s.slice(0, at), domain = s.slice(at + 1);
    const head = name.slice(0, Math.min(2, name.length));
    const dHead = domain.split(".")[0]?.slice(0, 1) || "";
    return `${head}***@${dHead}***`;
}
export function scrubSecrets(text: string | null | undefined, max = 300): string {
    let t = String(text || "");
    t = t.replace(/(https?:\/\/[^\s?#]+)(\?[^\s]*)?/gi, "$1?***");
    t = t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) => maskEmail(m));
    t = t.replace(/[A-Za-z0-9_-]{20,}/g, "***");
    return t.slice(0, max);
}
export async function accountKey(email?: string | null): Promise<string | null> {
    return shortHash(String(email || "").trim().toLowerCase());
}
export async function shortHash(s: string): Promise<string | null> {
    if (!s)
        return null;
    try {
        const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
        return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    catch {
        return null;
    }
}
export function credShape(cred?: string | null): string {
    const s = String(cred || "");
    if (!s)
        return "";
    const c = credClass(s);
    const head = c === "pw" ? ",head=" + [...s.slice(0, 3)].map((ch) => /[a-z]/.test(ch) ? "a" : /[A-Z]/.test(ch) ? "A" : /[0-9]/.test(ch) ? "9" : ch === "_" || ch === "-" ? ch : "?").join("") : "";
    return `${c}len=${s.length}${head}`;
}
function credClass(s: string): "bk_" | "bs_" | "ws_" | "pk_" | "pw" {
    if (/^bk_/.test(s))
        return "bk_";
    if (/^pk_[a-f0-9]{48}$/.test(s))
        return "pk_";
    if (/^bs_[a-f0-9]{32,}$/.test(s))
        return "bs_";
    if (/^ws\d+_/.test(s))
        return "ws_";
    return "pw";
}
export async function credGroupKey(cred?: string | null): Promise<string | null> {
    const s = String(cred || "");
    if (!s || credClass(s) === "pw")
        return null;
    return shortHash(s);
}
export function maskKey(k?: string | null): string {
    const s = String(k || "").trim();
    return s ? `${s.slice(0, 8)}…` : "";
}
let writeFails = 0;
let writeOks = 0;
export function secEventStats(): {
    ok: number;
    failed: number;
} { return { ok: writeOks, failed: writeFails }; }
const STATS_REPORT_MS = 10 * 60000;
let lastStatsReport = 0;
export async function reportSecEventStats(controlDb: any, opts?: {
    force?: boolean;
    now?: number;
}): Promise<boolean> {
    const now = opts?.now ?? Date.now();
    if (!controlDb)
        return false;
    if (!opts?.force && now - lastStatsReport < STATS_REPORT_MS)
        return false;
    lastStatsReport = now;
    try {
        await controlDb.prepare("INSERT INTO monitor_heartbeat (name, at, note) VALUES ('secevent-writer', ?, ?)" +
            " ON CONFLICT(name) DO UPDATE SET at = excluded.at, note = excluded.note").bind(now, JSON.stringify(secEventStats()).slice(0, 200)).run();
        return true;
    }
    catch {
        return false;
    }
}
const NEVER_DEDUP = new Set(["danger_totp_toggled", "refund_made", "dispute_opened", "refund_requested", "tutorial_confirm_exempt", "payment_creds_changed", "board_xws_enter", "board_xg_write", "board_xg_deny", "board_hqp_write", "board_hqp_deny"]);
const lastWrite = new Map<string, number>();
const DEDUP_MS = 1000;
function tooSoon(kind: string, ip?: string | null, target?: string | null): boolean {
    if (NEVER_DEDUP.has(kind))
        return false;
    const key = ip ? `${kind}|${ip}` : `${kind}|-|${target || ""}`;
    const now = Date.now();
    const prev = lastWrite.get(key);
    if (prev && now - prev < DEDUP_MS)
        return true;
    lastWrite.set(key, now);
    if (lastWrite.size > 2000)
        lastWrite.clear();
    return false;
}
async function hashUa(ua?: string | null): Promise<string | null> {
    const s = String(ua || "").trim();
    if (!s)
        return null;
    try {
        const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
        return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    catch {
        return null;
    }
}
async function insertSecEvent(db: any, ev: SecEvent, tenantId: string | null): Promise<void> {
    await db.prepare("INSERT INTO security_events (at, tenant_id, kind, severity_hint, actor_type, actor_id, actor_label, ip, country, ua_hash, target, detail_json, request_id)" +
        " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(Date.now(), tenantId, ev.kind, ev.severityHint ?? null, ev.actorType ?? null, ev.actorId == null ? null : String(ev.actorId), ev.actorLabel ?? null, ev.ip ?? null, ev.country ?? null, await hashUa(ev.ua), ev.target ?? null, ev.detail ? JSON.stringify(ev.detail).slice(0, 2000) : null, ev.requestId ?? null).run();
}
export async function boardSecEvent(db: any, ev: SecEvent): Promise<void> {
    try {
        if (!db)
            return;
        if (tooSoon(ev.kind, ev.ip, ev.target))
            return;
        await insertSecEvent(db, ev, "board");
        writeOks++;
    }
    catch {
        writeFails++;
    }
}
export async function secEvent(ev: SecEvent): Promise<void> {
    try {
        if (tooSoon(ev.kind, ev.ip, ev.target))
            return;
        let controlDb: D1Database | null = null;
        try {
            const { getPlatformControlDb } = await import("./platformContext");
            controlDb = getPlatformControlDb() as any;
        }
        catch {
            controlDb = null;
        }
        if (!controlDb)
            return;
        let tid: string | null = ev.tenantId ?? null;
        if (tid === null) {
            try {
                const { getCurrentTenantId } = await import("./db");
                tid = getCurrentTenantId() ?? null;
            }
            catch {
                tid = null;
            }
        }
        await insertSecEvent(controlDb, ev, tid);
        writeOks++;
    }
    catch {
        writeFails++;
        try {
            const { getPlatformControlDb } = await import("./platformContext");
            await reportSecEventStats(getPlatformControlDb());
        }
        catch { }
    }
}
const STAFF_ROLES_FOR_ALERT = new Set(["support", "finance", "strategist", "reviewer", "tech", "admin", "super_admin"]);
export async function secRoleGranted(opts: {
    from?: string | null;
    to: string;
    targetLabel: string;
    actorId?: string | number | null;
    actorLabel?: string | null;
    actorType?: SecEvent["actorType"];
    ip?: string | null;
    country?: string | null;
}): Promise<void> {
    const to = String(opts.to || "");
    if (!STAFF_ROLES_FOR_ALERT.has(to))
        return;
    if (String(opts.from || "") === to)
        return;
    const { R2_ADMIN_ROLES } = await import("./securityRules");
    await secEvent({
        kind: "role_granted", severityHint: R2_ADMIN_ROLES.has(to) ? "p0" : "p2",
        actorType: opts.actorType ?? "admin",
        actorId: opts.actorId ?? null, actorLabel: opts.actorLabel ?? null,
        ip: opts.ip ?? null, country: opts.country ?? null,
        target: String(opts.targetLabel || "").slice(0, 200),
        detail: { from: opts.from ?? null, to },
    });
}
export function secCtx(c: any): {
    ip: string;
    country: string;
    ua: string;
} {
    const h = (k: string) => { try {
        return String(c?.req?.header?.(k) || "");
    }
    catch {
        return "";
    } };
    return {
        ip: h("CF-Connecting-IP") || h("cf-connecting-ip") || h("x-forwarded-for").split(",")[0]?.trim() || "",
        country: h("CF-IPCountry") || h("cf-ipcountry") || "",
        ua: h("user-agent"),
    };
}
