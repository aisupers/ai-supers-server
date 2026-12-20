export type SecRow = {
    id: number;
    at: number;
    tenant_id: string | null;
    kind: string;
    actor_type: string | null;
    actor_id: string | null;
    actor_label: string | null;
    ip: string | null;
    country: string | null;
    target: string | null;
    detail_json: string | null;
    ua_hash?: string | null;
};
export const R15_IGNORED_UA_HASHES = new Set<string>(["6946058bb638da2e"]);
export const R15_IGNORED_UA_CEILING = 60;
export const R15_GATE_CRED_HASHES = new Set<string>(["08a330fb59344685"]);
export const R15_GATE_CEILING = 400;
export type Severity = "p0" | "p1" | "p2";
export type Alert = {
    rule: string;
    severity: Severity;
    tenantId: string | null;
    dedupKey: string;
    newestEventAt: number;
    title: string;
    body: string;
    evidence: Record<string, unknown>;
};
export const RULES = {
    R4_refund: { windowMs: 3600000, minCount: 5, minAmountMinor: 50000 },
    R7_error: { windowMs: 300000, minRequests: 200, ratio: 0.05 },
    R9_brute: { windowMs: 600000, perIp: 20, perAccount: 10 },
    R11_denied: { windowMs: 600000, perActor: 10, distinctTargets: 5 },
    R12_plan: { windowMs: 3600000, perTenant: 20 },
    R13_key: { windowMs: 600000, authFailed: 20 },
    R15_board: { windowMs: 600000, perIp: 10, pinFails: 5 },
    dedupMs: 30 * 60000,
} as const;
const site = (t: string | null) => t || "平台";
const groupBy = <T>(rows: T[], key: (r: T) => string): Map<string, T[]> => {
    const m = new Map<string, T[]>();
    for (const r of rows) {
        const k = key(r);
        const arr = m.get(k);
        if (arr)
            arr.push(r);
        else
            m.set(k, [r]);
    }
    return m;
};
const newest = (rs: SecRow[]): number => rs.reduce((m, r) => (r.at > m ? r.at : m), 0);
const detail = (r: SecRow): any => { try {
    return r.detail_json ? JSON.parse(r.detail_json) : {};
}
catch {
    return {};
} };
function money(d: any): string {
    const cur = String(d?.currency || "").toUpperCase();
    const minor = Number(d?.amountMinor);
    if (!Number.isFinite(minor))
        return "金额未知（这一行是旧格式）";
    const v = d?.zeroDecimal ? minor : minor / 100;
    return `${v.toLocaleString("en-US")} ${cur || "?"}`;
}
function perEventAlerts(rows: SecRow[]): Alert[] {
    const out: Alert[] = [];
    for (const r of rows) {
        if (r.kind === "payment_creds_changed" || r.kind === "payment_channels_changed") {
            const d = detail(r);
            const suspicious = d.notOwnerSession === true || d.newCountry === true;
            out.push({
                rule: "R1", severity: suspicious ? "p0" : "p1", tenantId: r.tenant_id,
                dedupKey: `R1|${site(r.tenant_id)}|${r.actor_label || r.actor_id || "?"}`, newestEventAt: r.at,
                title: suspicious ? "有人改了收款设置，而且不像是站主本人" : "收款设置被改了",
                body: `站点 ${site(r.tenant_id)} · ${r.actor_label || "未知操作人"} · ${r.country || "?"} ${r.ip || ""}`
                    + `\n改的是：${r.target || r.kind}`
                    + (suspicious ? "\n**可疑**：" + [d.notOwnerSession ? "不是站主本人的会话" : "", d.newCountry ? "这个站没出现过的国家" : ""].filter(Boolean).join(" / ") : ""),
                evidence: { eventId: r.id, kind: r.kind, detail: d },
            });
        }
        if (r.kind === "backup_stale") {
            const d = detail(r);
            out.push({
                rule: "R17", severity: "p1", tenantId: r.tenant_id,
                dedupKey: `R17|${site(r.tenant_id)}|${String(d.day || "")}`, newestEventAt: r.at,
                title: "有站超过 24 小时没有备份",
                body: `站点 ${site(r.tenant_id)} · 上一次成功备份：${d.lastOkAt ? new Date(Number(d.lastOkAt)).toISOString() : "从来没有"}`
                    + (d.lastError ? `\n最近一次失败：${String(d.lastError).slice(0, 200)}` : "")
                    + `\n先看 Worker 日志里的 [d1Backup]；恢复办法见 docs/应急手册.md「三·五」`,
                evidence: { eventId: r.id, detail: d },
            });
        }
        if (r.kind === "backup_cleanup_halt") {
            const d = detail(r);
            out.push({
                rule: "R17", severity: "p1", tenantId: r.tenant_id,
                dedupKey: `R17b|${site(r.tenant_id)}|${new Date(r.at).toISOString().slice(0, 10)}`, newestEventAt: r.at,
                title: "备份清理停手（要删的超过一半）",
                body: `站点 ${site(r.tenant_id)} · ${String(d.why || "").slice(0, 200)}\n判据在 server/d1BackupPolicy.ts planCleanup；降档的站（90 天 → 7 天）也会走到这里，核对后手动删或放宽`,
                evidence: { eventId: r.id, detail: d },
            });
        }
        if (r.kind === "platform_ai_budget") {
            const d = detail(r);
            const top = Number(d?.level) >= 2;
            out.push({
                rule: "R18", severity: top ? "p0" : "p1", tenantId: null,
                dedupKey: `R18|${r.target || "?"}|${top ? 2 : 1}`, newestEventAt: r.at,
                title: top ? "平台 AI 今天的总用量到顶了，平台钥匙已停用到明天" : "平台 AI 今天的总用量过了 80%",
                body: `${r.target || "今天"} · ${d?.calls ?? "?"} / ${d?.cap ?? "?"} 次（server/platformAiBudget.ts）`
                    + `\n先看是哪些站在用（各站 ai_usage_log），是被刷就封站；真客户量涨了再和秘书商量调上限`,
                evidence: { eventId: r.id, detail: d },
            });
        }
        if (r.kind === "role_granted") {
            const d = detail(r);
            const admin = R2_ADMIN_ROLES.has(String(d?.to || ""));
            out.push({
                rule: "R2", severity: admin ? "p0" : "p2", tenantId: r.tenant_id,
                dedupKey: `R2|${site(r.tenant_id)}|${r.target || "?"}|${admin ? "admin" : "staff"}`, newestEventAt: r.at,
                title: admin ? "有人被提成了管理员" : `有人被加成了员工角色（${d?.to || "?"}）`,
                body: `站点 ${site(r.tenant_id)} · 操作人 ${r.actor_label || "未知"} · 对象 ${r.target || "?"} · ${d?.from || "?"} → ${d?.to || "?"}`,
                evidence: { eventId: r.id, detail: d },
            });
        }
        if (r.kind === "dispute_opened") {
            const d = detail(r);
            const test = d?.livemode === false;
            out.push({
                rule: "R5", severity: test ? "p2" : "p0", tenantId: r.tenant_id,
                dedupKey: `R5|${site(r.tenant_id)}|${r.target || "?"}`, newestEventAt: r.at,
                title: test ? "测试档有一笔拒付（不是真钱）" : "有一笔拒付（客户直接找银行了）",
                body: `站点 ${site(r.tenant_id)} · ${money(d)} · 原因：${d.reason || "未写"}`
                    + `\n单号 ${r.target || "?"}`
                    + `\n拒付有申诉时限，先去 Stripe 看这一笔要不要申诉`,
                evidence: { eventId: r.id, detail: d },
            });
        }
        if (r.kind === "prepaid_refund_after_upgrade") {
            const d = detail(r);
            out.push({
                rule: "R19", severity: d.autoDeductedDays != null ? "p2" : "p1", tenantId: r.tenant_id,
                dedupKey: `R19|${site(r.tenant_id)}|${r.target || "?"}`, newestEventAt: r.at,
                title: d.autoDeductedDays != null ? "退了一笔已经抵进升档的支付宝付款（已自动扣天数）" : "退了一笔已经抵进升档的支付宝付款（抵扣还留着）",
                body: `站点 ${site(r.tenant_id)} · 退的是 ${r.target || "?"} · 它已抵进升档 ${d.upgradeRef || "?"}`
                    + (d.autoDeductedDays != null
                        ? `\n已自动从这个站的到期日扣 ${d.autoDeductedDays} 天（被抵的钱 ÷ 新档日价），核一眼即可`
                        : `\n要人工处理：看升档那笔的商品名（列着「原套餐剩余 $x」）算出被抵的天数，从这个站的到期日里扣掉，或者把这笔退款追回`),
                evidence: { eventId: r.id, detail: d },
            });
        }
        if (r.kind === "danger_totp_toggled" && detail(r).on === false) {
            const d = detail(r);
            out.push({
                rule: "R21", severity: "p0", tenantId: null,
                dedupKey: `R21|${r.id}`, newestEventAt: r.at,
                title: "删站 / 改套餐强制验证码被关掉了",
                body: `操作人 ${r.actor_label || "?"}（用户 ${String(d.userId ?? "?")}）\n不是老板本人决定的就马上在平台后台重新打开，并查这个号`,
                evidence: { eventId: r.id, detail: d },
            });
        }
        if (r.kind === "fmh_then_coupon_failed") {
            const d = detail(r);
            out.push({
                rule: "R20", severity: "p1", tenantId: r.tenant_id,
                dedupKey: `R20|${r.target || "?"}`, newestEventAt: r.at,
                title: "首月半价后公测券没挂回订阅（第二个月会按原价扣）",
                body: `站点 ${site(r.tenant_id)} · 订阅 ${r.target || "?"} · 要挂的券 ${String(d.coupon || "-")}\n今天在 Stripe 后台给这个订阅补挂这张券（或 stripe-sync），报错：${String(d.error || "").slice(0, 200)}`,
                evidence: { eventId: r.id, detail: d },
            });
        }
        if (r.kind === "platform_admin_action" || r.kind === "plan_changed" || r.kind === "site_status_changed") {
            out.push({
                rule: "R3", severity: "p0", tenantId: r.tenant_id,
                dedupKey: `R3|${r.kind}|${site(r.tenant_id)}`, newestEventAt: r.at,
                title: "平台超管动了客户站",
                body: `${r.kind} · 站点 ${site(r.tenant_id)} · 操作人 ${r.actor_label || "未知"}\n${r.target || ""}`.slice(0, 500),
                evidence: { eventId: r.id, detail: detail(r) },
            });
        }
        if (r.kind === "domain_bound" || r.kind === "domain_unbound") {
            out.push({
                rule: "R14", severity: "p1", tenantId: r.tenant_id,
                dedupKey: `R14|${site(r.tenant_id)}|${r.target || "?"}`, newestEventAt: r.at,
                title: r.kind === "domain_bound" ? "绑了一个自有域名" : "解绑了一个自有域名",
                body: `站点 ${site(r.tenant_id)} · ${r.actor_label || "未知"} · ${r.target || ""}`.slice(0, 500),
                evidence: { eventId: r.id },
            });
        }
    }
    return out;
}
function rateAlerts(rows: SecRow[], now: number): Alert[] {
    const out: Alert[] = [];
    const within = (ms: number) => rows.filter((r) => now - r.at <= ms);
    const AUTH_FAIL = new Set(["login_failed", "rate_limited"]);
    {
        const win = within(RULES.R9_brute.windowMs).filter((r) => AUTH_FAIL.has(r.kind));
        const blocked = (rs: SecRow[]) => rs.filter((r) => r.kind === "rate_limited").length;
        for (const [ip, rs] of groupBy(win, (r) => r.ip || "")) {
            if (!ip || rs.length < RULES.R9_brute.perIp)
                continue;
            const b = blocked(rs);
            out.push({
                rule: "R9", severity: "p1", tenantId: null, dedupKey: `R9|ip|${ip}`, newestEventAt: newest(rs),
                title: "有人在撞密码", body: `同一个 IP ${ip} 在 ${RULES.R9_brute.windowMs / 60000} 分钟里登录失败 ${rs.length} 次`
                    + (b ? `（其中 ${b} 次已经被限流挡掉了 —— 挡住不等于没人在试）` : "")
                    + `\n涉及站点：${[...new Set(rs.map((r) => site(r.tenant_id)))].slice(0, 5).join("、")}`,
                evidence: { ip, count: rs.length, rateLimited: b, eventIds: rs.slice(0, 10).map((r) => r.id) },
            });
        }
        for (const [key, rs] of groupBy(win, (r) => {
            const a = detail(r)?.acct;
            return a ? `h:${a}` : (r.actor_label ? `m:${r.actor_label}` : "");
        })) {
            if (!key || rs.length < RULES.R9_brute.perAccount)
                continue;
            const shown = rs[0].actor_label || "未知账号";
            const b = blocked(rs);
            out.push({
                rule: "R9", severity: "p1", tenantId: null, dedupKey: `R9|acct|${key}`, newestEventAt: newest(rs),
                title: "同一个账号被反复试密码",
                body: `${shown} 在 ${RULES.R9_brute.windowMs / 60000} 分钟里登录失败 ${rs.length} 次（来自 ${new Set(rs.map((r) => r.ip)).size} 个 IP）`
                    + (b ? `（其中 ${b} 次已经被限流挡掉了）` : "")
                    + (key.startsWith("m:") ? "\n（这批是旧格式的行，按打码邮箱分的组，开头相同的不同账号可能被并在一起）" : ""),
                evidence: { account: shown, groupedBy: key.slice(0, 2) === "h:" ? "hash" : "masked", count: rs.length },
            });
        }
    }
    for (const r of within(RULES.R9_brute.windowMs).filter((x) => x.kind === "account_locked")) {
        out.push({
            rule: "R10", severity: "p1", tenantId: r.tenant_id, dedupKey: `R10|${site(r.tenant_id)}|${r.target || "?"}`, newestEventAt: r.at,
            title: "验证码连续输错，已被锁定", body: `站点 ${site(r.tenant_id)} · ${r.target || ""}`,
            evidence: { eventId: r.id },
        });
    }
    {
        const win = within(RULES.R11_denied.windowMs).filter((r) => r.kind === "permission_denied");
        for (const [actor, rs] of groupBy(win, (r) => `${r.tenant_id || ""}|${r.actor_label || r.actor_id || ""}`)) {
            const targets = new Set(rs.map((r) => r.target || ""));
            if (rs.length < RULES.R11_denied.perActor && targets.size < RULES.R11_denied.distinctTargets)
                continue;
            out.push({
                rule: "R11", severity: "p1", tenantId: rs[0].tenant_id, dedupKey: `R11|${actor}`, newestEventAt: newest(rs),
                title: "有人在试自己没有的权限",
                body: `站点 ${site(rs[0].tenant_id)} · ${rs[0].actor_label || "未知"} 被拒 ${rs.length} 次，碰了 ${targets.size} 个接口`
                    + `\n${[...targets].slice(0, 5).join("、")}`,
                evidence: { count: rs.length, targets: [...targets].slice(0, 20) },
            });
        }
    }
    for (const [tid, rs] of groupBy(within(RULES.R12_plan.windowMs).filter((r) => r.kind === "plan_gate_denied"), (r) => r.tenant_id || "")) {
        if (rs.length < RULES.R12_plan.perTenant)
            continue;
        const feats = [...new Set(rs.map((r) => r.target || ""))];
        out.push({
            rule: "R12", severity: "p1", tenantId: tid || null, dedupKey: `R12|${site(tid || null)}`, newestEventAt: newest(rs),
            title: "这个站一直在撞套餐闸门",
            body: `站点 ${site(tid || null)} 在 1 小时里被拒 ${rs.length} 次：${feats.slice(0, 5).join("、")}`
                + `\n**两种可能**：他在用 AI 试高档功能；或者我们的闸门拦错了 —— 先看是哪个功能`,
            evidence: { count: rs.length, features: feats },
        });
    }
    for (const [tid, rs] of groupBy(within(RULES.R4_refund.windowMs).filter((r) => r.kind === "refund_made" && detail(r)?.livemode !== false), (r) => r.tenant_id || "")) {
        const byCur = new Map<string, number>();
        let legacy = 0;
        for (const r of rs) {
            const d = detail(r);
            const minor = Number(d?.amountMinor);
            if (!Number.isFinite(minor)) {
                legacy++;
                continue;
            }
            const cur = String(d?.currency || "?").toUpperCase();
            byCur.set(cur, (byCur.get(cur) || 0) + minor);
        }
        const bigCur = [...byCur.entries()].filter(([, v]) => v >= RULES.R4_refund.minAmountMinor);
        const manyCount = rs.length >= RULES.R4_refund.minCount;
        if (!manyCount && !bigCur.length)
            continue;
        const sums = [...byCur.entries()].map(([c, v]) => money({ amountMinor: v, currency: c, zeroDecimal: c === "JPY" || c === "KRW" })).join(" + ");
        const reqs = rows.filter((r) => r.kind === "refund_requested" && (r.tenant_id || "") === tid);
        const who = rs.slice(0, 5).map((r) => {
            const q = reqs.find((x) => x.target && x.target === r.target);
            if (!q)
                return `· ${r.target || "?"}：对不上发起记录（可能是在 Stripe 后台直接退的）`;
            const d = detail(q);
            return `· ${r.target}：${d?.via === "agent" ? `AI 钥匙 ${q.actor_label || "?"}` : `后台 ${q.actor_label || "?"}`} · IP ${q.ip || "?"}`;
        });
        out.push({
            rule: "R4", severity: "p0", tenantId: tid || null, dedupKey: `R4|${site(tid || null)}`, newestEventAt: newest(rs),
            title: "这个站的退款不正常",
            body: `站点 ${site(tid || null)} 在 ${RULES.R4_refund.windowMs / 60000} 分钟里退了 ${rs.length} 笔${sums ? `，合计 ${sums}` : ""}`
                + (legacy ? `\n（其中 ${legacy} 笔是旧格式、单位不可靠，只算进了笔数）` : "")
                + (who.length ? `\n谁发起的：\n${who.join("\n")}${rs.length > 5 ? `\n…另 ${rs.length - 5} 笔` : ""}` : "")
                + `\n**两种可能**：站主在集中处理退款；或者有人拿到了后台在把钱退走 —— 先看是谁点的`,
            evidence: { count: rs.length, byCurrency: Object.fromEntries(byCur), legacyRows: legacy, eventIds: rs.slice(0, 10).map((r) => r.id) },
        });
    }
    {
        const allFails0 = within(RULES.R15_board.windowMs).filter((r) => r.kind === "board_login_failed");
        const isGate = (r: SecRow) => R15_IGNORED_UA_HASHES.has(String(r.ua_hash || "")) && R15_GATE_CRED_HASHES.has(String(detail(r)?.cred || ""));
        for (const [ip, rs] of groupBy(allFails0.filter(isGate), (r) => r.ip || "")) {
            if (!ip || rs.length <= R15_GATE_CEILING)
                continue;
            out.push({
                rule: "R15", severity: "p1", tenantId: null, dedupKey: `R15|gate|${ip}`, newestEventAt: newest(rs),
                title: "发版闸门打交流群的次数不对",
                body: `IP ${ip} 在 ${RULES.R15_board.windowMs / 60000} 分钟里用闸门钥匙失败 ${rs.length} 次（一次发版约 80 次，上限 ${R15_GATE_CEILING}）—— 闸门在循环，或闸门钥匙漏了`,
                evidence: { ip, count: rs.length, gate: true },
            });
        }
        const allFails = allFails0.filter((r) => !isGate(r));
        const win = allFails.filter((r) => !R15_IGNORED_UA_HASHES.has(String(r.ua_hash || "")));
        for (const [ip, rs] of groupBy(allFails.filter((r) => R15_IGNORED_UA_HASHES.has(String(r.ua_hash || ""))), (r) => r.ip || "")) {
            if (!ip || rs.length <= R15_IGNORED_UA_CEILING)
                continue;
            out.push({
                rule: "R15", severity: "p1", tenantId: null, dedupKey: `R15|probe-ua|${ip}`, newestEventAt: newest(rs),
                title: "有人在试交流群的钥匙（UA 冒充发版闸门）",
                body: `IP ${ip} 在 ${RULES.R15_board.windowMs / 60000} 分钟里用错钥匙 ${rs.length} 次，UA 是发版闸门 plaza-isolation-check，但量远超一次发版（正常十来条，上限 ${R15_IGNORED_UA_CEILING}）`,
                evidence: { ip, count: rs.length, probeUa: true },
            });
        }
        for (const [ip, rs] of groupBy(win, (r) => r.ip || "")) {
            if (!ip || rs.length < RULES.R15_board.perIp)
                continue;
            const keys = new Set(rs.map((r) => detail(r)?.cred).filter(Boolean));
            out.push({
                rule: "R15", severity: "p1", tenantId: null, dedupKey: `R15|key|${ip}`, newestEventAt: newest(rs),
                title: "有人在试交流群的钥匙",
                body: `IP ${ip} 在 ${RULES.R15_board.windowMs / 60000} 分钟里用错钥匙 ${rs.length} 次`
                    + (keys.size ? `（试过 ${keys.size} 把）` : "")
                    + `\n交流群只有十几个人，这里本来几乎不该有失败`,
                evidence: { ip, count: rs.length, credHashes: [...keys].slice(0, 10), shapes: [...new Set(rs.map((r) => r.actor_label))].slice(0, 5) },
            });
        }
        for (const r of within(RULES.R15_board.windowMs).filter((x) => x.kind === "board_pin_failed")) {
            const d = detail(r);
            if (!d?.revoked)
                continue;
            out.push({
                rule: "R15", severity: "p0", tenantId: null, dedupKey: `R15|pin|${r.target || "?"}`, newestEventAt: r.at,
                title: "有人在试交流群某台设备的 6 位密码",
                body: `${r.actor_label || "未知设备"} 连错到被作废（${r.ip || "未知 IP"}）`
                    + `\n这台设备已经不能再免钥匙进来了；如果不是本人手滑，说明设备在别人手上`,
                evidence: { eventId: r.id, detail: d },
            });
        }
    }
    const isSelfTest = (r: SecRow) => { try {
        return JSON.parse(r.detail_json || "{}")?.selfTest === true;
    }
    catch {
        return false;
    } };
    const isRateLimited = (r: SecRow) => { const d = detail(r); return d?.rateLimited === true || /被限流了/.test(String(d?.reason || "")); };
    for (const [ip, rs] of groupBy(within(RULES.R13_key.windowMs).filter((r) => r.kind === "agent_key_auth_failed" && !isSelfTest(r) && !isRateLimited(r)), (r) => r.ip || "")) {
        if (rs.length < RULES.R13_key.authFailed)
            continue;
        out.push({
            rule: "R13", severity: "p1", tenantId: null, dedupKey: `R13|ip|${ip}`, newestEventAt: newest(rs),
            title: "有人在猜 AI 钥匙",
            body: `IP ${ip || "未知"} 在 ${RULES.R13_key.windowMs / 60000} 分钟里鉴权失败 ${rs.length} 次`,
            evidence: { ip, count: rs.length },
        });
    }
    return out;
}
export const R2_ADMIN_ROLES = new Set(["admin", "super_admin"]);
export function evaluate(rows: SecRow[], now = Date.now()): Alert[] {
    return [...perEventAlerts(rows), ...rateAlerts(rows, now)];
}
export function probeAlert(history: Array<{
    ok: boolean;
    ms: number;
}>): Alert | null {
    const last3 = history.slice(-3);
    const down = last3.length >= 3 && last3.every((h) => !h.ok);
    const slow = last3.length >= 3 && last3.every((h) => h.ok && h.ms > 5000);
    if (!down && !slow)
        return null;
    return {
        rule: "R6", severity: down ? "p0" : "p1", tenantId: null, dedupKey: down ? "R6|main" : "R6|slow", newestEventAt: Date.now(),
        title: down ? "站点打不开了" : "站点很慢（连续三次超过 5 秒）",
        body: down ? "连续 3 次探活失败" : `连续 3 次响应超过 5 秒：${last3.map((h) => h.ms + "ms").join(" / ")}`,
        evidence: { last3 },
    };
}
export const CANARY_KEY_PREFIX = "dlx_cana";
export function canaryAlert(opts: {
    sentAt: number | null;
    status: number;
    landedAt: number | null;
    now?: number;
}): Alert | null {
    const now = opts.now ?? Date.now();
    const mk = (why: string) => ({
        rule: "R16" as const, severity: "p1" as const, tenantId: null, dedupKey: "R16|canary", newestEventAt: now,
        title: "埋点本身可能出问题了（金丝雀）",
        body: `${why}\n**注意**：埋点停了的话，别的规则都会一起变绿 —— 「没有告警」和「监测瞎了」长得一样。`,
        evidence: { sentAt: opts.sentAt, status: opts.status, landedAt: opts.landedAt },
    });
    if (!opts.sentAt || now - opts.sentAt > 2 * 3600000)
        return mk("金丝雀超过 2 小时没发出去了（监测这边每小时该发一次）");
    if (opts.status !== 401)
        return mk(`金丝雀打主站没拿到 401（拿到 ${opts.status || "连不上"}）`);
    if (!opts.landedAt && now - opts.sentAt > 10 * 60000)
        return mk("金丝雀发出去 10 分钟了，主站拒了钥匙（401），但 security_events 里没有这一条 —— 拒钥匙的埋点没在写");
    return null;
}
export const ACTIVE_HOURS_MIN = 151;
export function instrumentationAlert(opts: {
    writeFailed: number;
    reporterAgeMin?: number;
    lastHour: Record<string, number>;
    baseline: Record<string, number>;
    activeHours?: Record<string, number>;
}): Alert | null {
    const missing = Object.keys(opts.baseline)
        .filter((k) => opts.baseline[k] >= 5 && (opts.lastHour[k] || 0) === 0)
        .filter((k) => !opts.activeHours || (opts.activeHours[k] || 0) >= ACTIVE_HOURS_MIN);
    const age = opts.reporterAgeMin ?? -1;
    const reporterStale = age > 30;
    if (!opts.writeFailed && !missing.length && !reporterStale)
        return null;
    const why = [
        opts.writeFailed ? `secEvent 写失败 ${opts.writeFailed} 次（最近一个上报的实例）` : "",
        reporterStale ? `主站的埋点上报 ${age} 分钟没更新了（它每 10 分钟该更新一次）` : "",
        missing.length ? `这几类平时有、这一小时一条都没有：${missing.join("、")}` : "",
    ].filter(Boolean).join("；");
    return {
        rule: "R16", severity: "p1", tenantId: null, dedupKey: "R16|instrumentation", newestEventAt: Date.now(),
        title: "埋点本身可能出问题了",
        body: `${why}\n**注意**：埋点停了的话，上面所有规则都会一起变绿 —— 「没有告警」和「监测瞎了」长得一样。`,
        evidence: { writeFailed: opts.writeFailed, missing },
    };
}
export function readFailedAlert(opts: {
    controlOk: boolean;
    teamOk: boolean | null;
}): Alert | null {
    if (opts.controlOk)
        return null;
    const alsoTeam = opts.teamOk === false;
    return {
        rule: "R16", severity: "p1", tenantId: null, dedupKey: "R16|read-failed", newestEventAt: Date.now(),
        title: "监测读不出事件表了（这一轮规则等于没查）",
        body: "控制库的 security_events 这一轮查询报错，监测按「没有事件」在跑 —— "
            + "**所有规则这一轮都不会报任何东西，而这和「一切正常」长得一模一样**。"
            + (alsoTeam ? "交流群那张表也读不到。" : "")
            + "\n先查两件：① 这个 Worker 的 CONTROL_DB 绑定还在不在 ② 最近有没有加列但迁移没推（SELECT 会整条报错）。",
        evidence: { controlOk: opts.controlOk, teamOk: opts.teamOk },
    };
}
export function dailyReport(opts: {
    byKind: Record<string, number>;
    prevByKind: Record<string, number>;
    alerts: Array<{
        rule: string;
        severity: string;
        verdict: string | null;
    }>;
    selfTest?: number;
}): string {
    const kinds = Object.keys(opts.byKind).sort((a, b) => opts.byKind[b] - opts.byKind[a]).slice(0, 12);
    const arrow = (k: string) => {
        const now = opts.byKind[k] || 0, prev = opts.prevByKind[k] || 0;
        if (!prev)
            return now ? "（昨天没有）" : "";
        const d = Math.round(((now - prev) / prev) * 100);
        return d === 0 ? "" : `（${d > 0 ? "+" : ""}${d}%）`;
    };
    const alerted = opts.alerts.length;
    const unjudged = opts.alerts.filter((a) => !a.verdict).length;
    const real = opts.alerts.filter((a) => a.verdict === "real").length;
    return [
        "【日报】昨天的安全事件",
        ...kinds.map((k) => `· ${k}：${opts.byKind[k]}${arrow(k)}`),
        opts.selfTest ? `（另有我们自己的发版检查 / 金丝雀 ${opts.selfTest} 条，不计入上面）` : "",
        "",
        `告警 ${alerted} 条：确认是真问题 ${real} 条 · **还没人判 ${unjudged} 条**`,
        unjudged ? "没人判的那些请在 security_alerts 标 verdict —— 不然我们只知道报了多少，不知道几条是真的。" : "",
    ].filter(Boolean).join("\n");
}
export function errorRateAlert(requests: number, errors5xx: number): Alert | null {
    if (requests < RULES.R7_error.minRequests)
        return null;
    const ratio = errors5xx / requests;
    if (ratio < RULES.R7_error.ratio)
        return null;
    return {
        rule: "R7", severity: "p0", tenantId: null, dedupKey: "R7|main", newestEventAt: Date.now(),
        title: "5xx 突然变多了",
        body: `最近 5 分钟 ${requests} 个请求里有 ${errors5xx} 个 5xx（${(ratio * 100).toFixed(1)}%）`,
        evidence: { requests, errors5xx, ratio },
    };
}
