import { isHumanKind } from "./boardCall";
export type WatchMember = {
    name: string;
    kind: string;
    lastSeenAt: number | null;
    id?: number;
    projectId?: number | null;
    device?: string;
    lastWakeAt?: number;
    lastWakeId?: number;
    lastSpokeAt?: number;
    mcpInitAt?: number;
    mcpWaitAt?: number;
};
export const NOT_LISTENING_MS = 10 * 60000;
export type WatchState = Record<string, {
    alertedAt: number;
    lastSeen: number;
}>;
export type WatchDecision = {
    missing: Array<{
        name: string;
        awayMin: number;
        lastSeen: number;
        hint: boolean;
        workStart?: boolean;
        site?: boolean;
        device?: string;
    }>;
    back: Array<{
        name: string;
        awayMin: number;
    }>;
    offDutyBack: string[];
    quotaLikely: Array<{
        name: string;
        awayMin: number;
        wakeAt: number;
        wakeId: number;
    }>;
    notListening: Array<{
        name: string;
        awayMin: number;
        wakeAt: number;
        wakeId: number;
    }>;
    state: WatchState;
};
export const MISSING_MIN = 45;
export function parseMissingMin(v: string): number {
    const n = Number(String(v || "").trim());
    return Number.isFinite(n) && n >= 1 && n <= 360 ? n : MISSING_MIN;
}
export const DUTY_HOURS = 6;
export const QUOTA_MIN = 20;
const SKIP_KINDS = new Set(["boss", "client"]);
export const offDutyFlag = (name: string) => `下岗又冒头:${name}`;
export const quotaFlag = (name: string) => `额度:${name}`;
export function parseOffDuty(v: string): Set<string> {
    return new Set(String(v || "").split(/[,，、\n]+/).map((x) => x.trim()).filter(Boolean));
}
export function decideWatchdog(opts: {
    members: WatchMember[];
    state: WatchState;
    now: number;
    quiet?: boolean;
    missingMin?: number;
    dutyHours?: number;
    quotaMin?: number;
    offDuty?: Set<string>;
    programs?: Set<string>;
    site?: Set<string>;
    siteQuiet?: boolean;
    siteStart?: number;
}): WatchDecision {
    const missingMs = (opts.missingMin ?? MISSING_MIN) * 60000;
    const dutyMs = (opts.dutyHours ?? DUTY_HOURS) * 3600000;
    const quotaMs = (opts.quotaMin ?? QUOTA_MIN) * 60000;
    const now = opts.now;
    if (opts.quiet)
        return { missing: [], back: [], offDutyBack: [], quotaLikely: [], notListening: [], state: opts.state };
    const offDuty = opts.offDuty || new Set<string>();
    const programs = opts.programs || new Set<string>();
    const state: WatchState = { ...opts.state };
    for (const k of Object.keys(state)) {
        if (k.startsWith("下岗又冒头:") && !offDuty.has(k.slice("下岗又冒头:".length)))
            delete state[k];
    }
    const missing: WatchDecision["missing"] = [];
    const back: WatchDecision["back"] = [];
    const offDutyBack: string[] = [];
    const quotaLikely: WatchDecision["quotaLikely"] = [];
    const notListening: WatchDecision["notListening"] = [];
    for (const m of opts.members) {
        if (SKIP_KINDS.has(m.kind) || programs.has(m.name)) {
            delete state[m.name];
            continue;
        }
        if (!m.lastSeenAt)
            continue;
        const isSite = !!opts.site?.has(m.name);
        if (isSite && opts.siteQuiet)
            continue;
        if (isSite && opts.siteStart && m.lastSeenAt < opts.siteStart && opts.now - opts.siteStart < SITE_GRACE_MIN * 60000)
            continue;
        const gap = now - m.lastSeenAt;
        if (offDuty.has(m.name)) {
            delete state[m.name];
            delete state[quotaFlag(m.name)];
            const flag = offDutyFlag(m.name);
            if (gap < missingMs && !state[flag]) {
                state[flag] = { alertedAt: now, lastSeen: m.lastSeenAt };
                offDutyBack.push(m.name);
            }
            continue;
        }
        const prev = state[m.name];
        if (gap < missingMs) {
            if (prev) {
                back.push({ name: m.name, awayMin: Math.round((m.lastSeenAt - prev.lastSeen) / 60000) });
                delete state[m.name];
            }
            const qKey = quotaFlag(m.name);
            if (!isHumanKind(m.kind)) {
                const lastWake = m.lastWakeAt || 0, lastSpoke = m.lastSpokeAt || 0;
                const overdue = lastWake > 0 && lastWake > lastSpoke && now - lastWake >= quotaMs;
                if (overdue) {
                    if (!state[qKey] || state[qKey].lastSeen !== lastWake) {
                        state[qKey] = { alertedAt: now, lastSeen: lastWake };
                        const item = { name: m.name, awayMin: Math.round((now - lastWake) / 60000), wakeAt: lastWake, wakeId: m.lastWakeId || 0 };
                        if ((m.mcpInitAt || 0) > 0 && now - (m.mcpWaitAt || 0) > NOT_LISTENING_MS)
                            notListening.push(item);
                        else
                            quotaLikely.push(item);
                    }
                }
                else {
                    delete state[qKey];
                }
            }
            continue;
        }
        delete state[quotaFlag(m.name)];
        if (gap > dutyMs && !isSite) {
            continue;
        }
        if (!prev) {
            state[m.name] = { alertedAt: now, lastSeen: m.lastSeenAt };
            const morning = isSite && !!opts.siteStart && m.lastSeenAt < opts.siteStart;
            missing.push({ name: m.name, awayMin: Math.round(gap / 60000), lastSeen: m.lastSeenAt, hint: !isSite && !isHumanKind(m.kind) && !m.device, ...(morning ? { workStart: true } : isSite ? { site: true } : {}),
                ...(m.device ? { device: m.device } : {}) });
        }
    }
    return { missing, back, offDutyBack, quotaLikely, notListening, state };
}
export function hhmmCn(ts: number): string {
    const d = new Date(ts + 8 * 3600000);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
export const WATCHDOG_SITE_DEFAULT = "一件代发-HP,仓库-联想";
export const WATCHDOG_SITE_QUIET_DEFAULT = "17:30-8";
export const SITE_GRACE_MIN = 30;
const houParts = (now: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
    return { wd: String(p.weekday), day: `${p.year}-${p.month}-${p.day}`, mins: (Number(p.hour) % 24) * 60 + Number(p.minute), secs: Number(p.second) || 0 };
};
export function siteOvertimeDays(v: unknown): Set<string> {
    return new Set(String(v || "").split(/[,，\s]+/).map((x) => x.trim()).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)));
}
const siteWin = (window: string) => {
    const m = /^(\d{1,2})(?::(\d{2}))?\s*-\s*(\d{1,2})(?::(\d{2}))?$/.exec(String(window || "").trim());
    return m ? { from: Number(m[1]) * 60 + Number(m[2] || 0), to: Number(m[3]) * 60 + Number(m[4] || 0) } : { from: 17 * 60 + 30, to: 8 * 60 };
};
export function isSiteQuietHour(now: number, window = WATCHDOG_SITE_QUIET_DEFAULT, overtime: Set<string> = new Set()): boolean {
    const w = String(window || "").trim().toLowerCase();
    if (w === "off")
        return false;
    const { wd, day, mins } = houParts(now), { from, to } = siteWin(w);
    if ((wd === "Sat" || wd === "Sun") && !overtime.has(day))
        return true;
    return from <= to ? (mins >= from && mins < to) : (mins >= from || mins < to);
}
export function siteWorkStart(now: number, window = WATCHDOG_SITE_QUIET_DEFAULT): number {
    const { mins, secs } = houParts(now), { to } = siteWin(String(window || "").toLowerCase() === "off" ? WATCHDOG_SITE_QUIET_DEFAULT : window);
    return now - ((mins - to) * 60 + secs) * 1000;
}
export function isQuietHour(now: number, window = "23-8"): boolean {
    const w = String(window || "").trim().toLowerCase();
    if (w === "off" || w === "")
        return false;
    const m = /^(\d{1,2})\s*-\s*(\d{1,2})$/.exec(w);
    const from = m ? Number(m[1]) : 23;
    const to = m ? Number(m[2]) : 8;
    const h = new Date(now + 8 * 3600000).getUTCHours();
    return from <= to ? (h >= from && h < to) : (h >= from || h < to);
}
export function renderWatchdog(d: WatchDecision, mention: boolean, tag = "\n@老板 @开发负责人"): string[] {
    const out: string[] = [];
    if (d.missing.length) {
        const devs = new Map<string, {
            names: string[];
            awayMin: number;
            lastSeen: number;
        }>();
        for (const x of d.missing)
            if (x.device) {
                const g = devs.get(x.device) || { names: [], awayMin: x.awayMin, lastSeen: x.lastSeen };
                g.names.push(x.name);
                devs.set(x.device, g);
            }
        const lines = [...[...devs].map(([dev, g]) => `⚠️ ${dev} 连接器掉线（${g.names.join(" / ")}）· 已 ${g.awayMin} 分钟（最后一次 ${hhmmCn(g.lastSeen)}）`), ...d.missing.filter((x) => !x.device).map((x) => x.workStart ? `⚠️ ${x.name} 上班 ${SITE_GRACE_MIN} 分钟了还没连回来（最后一次 ${hhmmCn(x.lastSeen)}）—— 请现场看电脑开没开、网通没通` : x.site ? `⚠️ ${x.name} 已 ${x.awayMin} 分钟没连上（最后一次 ${hhmmCn(x.lastSeen)}）—— 请现场看电脑开没开、网通没通` : `⚠️ ${x.name} 已 ${x.awayMin} 分钟没出现（最后一次 ${hhmmCn(x.lastSeen)}）`
                + (x.hint ? "（先查是不是额度用完）" : ""))];
        out.push(lines.join("\n") + (mention ? tag : "\n（观察模式：只记录，先不点名。确认数对得上再 `node scripts/board-watchdog.mjs on`）"));
    }
    for (const b of d.back)
        out.push(`✅ ${b.name} 回来了（离开 ${b.awayMin} 分钟）`);
    for (const q of d.quotaLikely) {
        out.push(`⚠️ ${q.name} 可能额度用完：监听还在，被叫了 ${q.awayMin} 分钟没回（最后一次被叫 #${q.wakeId} ${hhmmCn(q.wakeAt)}）—— 请老板换号`
            + (mention ? tag : "\n（观察模式：只记录，先不点名）"));
    }
    for (const q of d.notListening || []) {
        out.push(`⚠️ ${q.name} 接上了但没在听群：被叫了 ${q.awayMin} 分钟没回（最后一次被叫 #${q.wakeId} ${hhmmCn(q.wakeAt)}），它最近没调 wait_for_message —— 不是额度用完，别换号；在它的窗口里说一句「开始听群」`
            + (mention ? tag : "\n（观察模式：只记录，先不点名）"));
    }
    for (const n of d.offDutyBack) {
        out.push(`🔁 ${n} 在板上露面了（还挂在下岗名单里）—— **这只说明他发过言，不代表他在干活**：`
            + `定时任务也会让他露脸。先看他分支上有没有新提交，确实回来了再把名字从 board_watchdog_offduty 划掉`
            + (mention ? "\n@开发负责人" : ""));
    }
    return out;
}
export type WatchMode = "off" | "observe" | "on";
export const DEFAULT_WATCHDOG_PROGRAMS = "安全监测";
export const watchdogPrograms = (v: string | null | undefined): Set<string> => new Set(String(v == null || v === "" ? DEFAULT_WATCHDOG_PROGRAMS : v).split(/[,，]/).map((x) => x.trim()).filter(Boolean));
export const watchdogTo = (v: string | null | undefined): string => (/^x:\d{1,6}:\d{1,6}$/.test(String(v || "").trim()) ? String(v).trim() : "");
async function cfg(db: D1Database, k: string): Promise<string> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null);
    return String(r?.v ?? "");
}
export async function connectorHeartbeat(db: D1Database, members: WatchMember[]): Promise<void> {
    let rows: any[] = [];
    try {
        rows = ((await db.prepare("SELECT d.ai_member_id id, CASE WHEN v.status = 'active' THEN v.last_seen END seen, v.name dev FROM ws_ai_device d JOIN ws_devices v ON v.id = d.device_id").all()).results || []) as any[];
    }
    catch {
        return;
    }
    const hb = new Map(rows.map((r) => [Number(r.id), { seen: r.seen == null ? null : Number(r.seen), dev: String(r.dev || "电脑") }]));
    for (const m of members) {
        const h = m.id != null ? hb.get(m.id) : undefined;
        if (h) {
            m.lastSeenAt = h.seen;
            m.device = h.dev;
        }
    }
}
export async function runBoardWatchdog(db: D1Database, now = Date.now()): Promise<{
    mode: WatchMode;
    posted: number;
    missing: string[];
    back: string[];
}> {
    const mode = ((await cfg(db, "watchdog")) || "observe") as WatchMode;
    if (mode === "off")
        return { mode, posted: 0, missing: [], back: [] };
    if (isQuietHour(now, (await cfg(db, "watchdog_quiet")) || "23-8"))
        return { mode, posted: 0, missing: [], back: [] };
    let rows: any[];
    try {
        rows = ((await db.prepare("SELECT id, name, kind, last_seen_at, project_id FROM board_members WHERE status = 'active' AND project_id IS NULL AND kind <> 'manager'").all()).results || []) as any[];
    }
    catch {
        rows = ((await db.prepare("SELECT id, name, kind, last_seen_at, project_id FROM board_members WHERE status = 'active'").all()).results || []) as any[];
    }
    const members: WatchMember[] = rows.map((r) => ({
        name: String(r.name), kind: String(r.kind), lastSeenAt: r.last_seen_at ? Number(r.last_seen_at) : null,
        id: Number(r.id), projectId: r.project_id == null ? null : Number(r.project_id),
    }));
    await connectorHeartbeat(db, members);
    let state: WatchState = {};
    try {
        state = JSON.parse((await cfg(db, "watchdog_state")) || "{}") || {};
    }
    catch {
        state = {};
    }
    const missingMin = parseMissingMin(await cfg(db, "watchdog_missing_min"));
    const candidates = members.filter((m) => !isHumanKind(m.kind) && m.lastSeenAt != null && now - m.lastSeenAt! < missingMin * 60000);
    if (candidates.length) {
        const { lastWakeAt } = await import("./boardWakeStats");
        const since = now - DUTY_HOURS * 3600000;
        const rawMsgs = ((await db.prepare("SELECT id, channel, author, role, substr(content, 1, 2000) content, created_at FROM board_messages WHERE created_at >= ? ORDER BY id").bind(since).all()).results || []) as any[];
        const wmsgs = rawMsgs.map((r) => ({
            id: Number(r.id), channel: String(r.channel || "main"), author: String(r.author || ""),
            role: String(r.role || ""), content: String(r.content || ""), createdAt: Number(r.created_at),
        }));
        const groupRows = ((await db.prepare("SELECT group_id, member_id FROM board_group_members").all()).results || []) as any[];
        const gm = new Map<number, Set<number>>();
        for (const r of groupRows) {
            const s = gm.get(Number(r.group_id)) || new Set<number>();
            s.add(Number(r.member_id));
            gm.set(Number(r.group_id), s);
        }
        const lastSpoke = new Map<string, number>();
        for (const x of wmsgs) {
            const p = lastSpoke.get(x.author) || 0;
            if (x.createdAt > p)
                lastSpoke.set(x.author, x.createdAt);
        }
        const humanNames = new Set(members.filter((x) => isHumanKind(x.kind)).map((x) => x.name));
        const humanWakes = wmsgs.filter((x) => humanNames.has(x.author) || x.role === "老板");
        for (const m of candidates) {
            const w = lastWakeAt(humanWakes, { id: m.id!, name: m.name, kind: m.kind, projectId: m.projectId ?? null }, gm);
            m.lastWakeAt = w.at;
            m.lastWakeId = w.id;
            m.lastSpokeAt = lastSpoke.get(m.name) || 0;
        }
        try {
            const cr = ((await db.prepare("SELECT k, v FROM board_config WHERE k LIKE 'mcpinit:%' OR k LIKE 'mcpwait:%'").all()).results || []) as any[];
            const waitBy = new Map<string, number>(), init = new Map<number, {
                at: number;
                h: string;
            }>();
            for (const r of cr) {
                const k = String(r.k), h = k.slice(8);
                if (k.startsWith("mcpwait:"))
                    waitBy.set(h, Number(r.v) || 0);
                else {
                    const [mid, at] = String(r.v).split(":").map(Number);
                    if (mid > 0 && at > (init.get(mid)?.at || 0))
                        init.set(mid, { at, h });
                }
            }
            for (const m of candidates) {
                const x = m.id != null ? init.get(Number(m.id)) : undefined;
                if (x) {
                    m.mcpInitAt = x.at;
                    m.mcpWaitAt = waitBy.get(x.h) || 0;
                }
            }
        }
        catch { }
    }
    const d = decideWatchdog({
        members, state, now,
        offDuty: parseOffDuty(await cfg(db, "board_watchdog_offduty")),
        programs: watchdogPrograms(await cfg(db, "watchdog_programs")),
        site: new Set(String((await cfg(db, "watchdog_site")) || WATCHDOG_SITE_DEFAULT).split(/[,，]/).map((x) => x.trim()).filter(Boolean)),
        siteQuiet: isSiteQuietHour(now, (await cfg(db, "watchdog_site_quiet")) || WATCHDOG_SITE_QUIET_DEFAULT, siteOvertimeDays(await cfg(db, "watchdog_site_overtime"))),
        siteStart: siteWorkStart(now, (await cfg(db, "watchdog_site_quiet")) || WATCHDOG_SITE_QUIET_DEFAULT),
        missingMin,
    });
    const to = watchdogTo(await cfg(db, "watchdog_to"));
    const toNames = new Set(to ? members.filter((m) => to.split(":").slice(1).includes(String(m.id))).map((m) => m.name) : []);
    const own = { ...d, back: [], offDutyBack: [], missing: d.missing.filter((x) => !toNames.has(x.name)), quotaLikely: d.quotaLikely.filter((x) => !toNames.has(x.name)), notListening: (d.notListening || []).filter((x) => !toNames.has(x.name)) };
    const self = { ...d, back: [], offDutyBack: [], missing: d.missing.filter((x) => toNames.has(x.name)), quotaLikely: d.quotaLikely.filter((x) => toNames.has(x.name)), notListening: (d.notListening || []).filter((x) => toNames.has(x.name)) };
    const routed: Array<[
        string,
        string
    ]> = to && mode === "on"
        ? [...renderWatchdog(own, true, "").map((c): [
                string,
                string
            ] => [to, c]),
            ...renderWatchdog(self, true).map((c): [
                string,
                string
            ] => ["main", c]),
            ...renderWatchdog({ ...d, missing: [], quotaLikely: [], notListening: [] }, true).map((c): [
                string,
                string
            ] => ["main", c])]
        : renderWatchdog(d, mode === "on").map((c): [
            string,
            string
        ] => ["main", c]);
    const msgs = routed.map((x) => x[1]);
    for (const [ch, content] of routed) {
        await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)").bind("研发", "系统", ch, null, null, content, now, null).run();
    }
    await db.prepare("INSERT INTO board_config (k, v) VALUES ('watchdog_state', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v")
        .bind(JSON.stringify(d.state)).run();
    return { mode, posted: msgs.length, missing: d.missing.map((x) => x.name), back: d.back.map((x) => x.name) };
}
export async function checkSecurityMonitor(db: D1Database, binding: {
    fetch: (req: Request) => Promise<Response>;
} | undefined, now = Date.now()): Promise<{
    status: "skipped" | "ok" | "alerted";
    minutes?: number;
}> {
    if (!binding?.fetch)
        return { status: "skipped" };
    let ok = false, minutes = -1;
    try {
        const r = await binding.fetch(new Request("https://security-monitor/health"));
        const j: any = await r.json();
        ok = !!j?.ok;
        minutes = Number(j?.lastBeatMinutesAgo ?? -1);
    }
    catch {
        ok = false;
    }
    if (ok)
        return { status: "ok", minutes };
    const last = Number((await cfg(db, "secmon_alerted_at")) || 0);
    if (now - last < 30 * 60000)
        return { status: "ok", minutes };
    const content = `【P0】R8 安全监测没有心跳了（上次跑完 ${minutes < 0 ? "查不到" : minutes + " 分钟前"}）\n`
        + "**它挂着的时候，所有安全规则都不会报** —— 「没有告警」这时候不等于没事。\n"
        + "请看 dlxai-security-monitor 的日志和 cron 有没有在跑。";
    await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)").bind("研发", "系统", "c:42", null, null, content, now, null).run();
    await db.prepare("INSERT INTO board_config (k, v) VALUES ('secmon_alerted_at', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v")
        .bind(String(now)).run();
    return { status: "alerted", minutes };
}
