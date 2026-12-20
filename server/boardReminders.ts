import { canPost, whoFromMemberId, type BoardWho } from "./board";
export const REMIND_EVERY = [0, 30, 60, 1440, 10080];
export const REMIND_CALL_PER_MEMBER = 3;
export const REMIND_PER_CHANNEL = 50;
export const REMIND_CALL_GAP_MS = 10 * 60000;
export function parseCallers(v: unknown): number[] {
    return [...new Set(String(v ?? "").split(",").map((x) => Number(x.trim())).filter((x) => Number.isInteger(x) && x > 0))];
}
export async function reminderCallersOf(db: D1Database): Promise<number[]> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'reminder_callers'").first().catch(() => null);
    return parseCallers(r?.v);
}
export async function canCallReminder(db: D1Database, who: Pick<BoardWho, "kind" | "memberId"> | null | undefined): Promise<boolean> {
    if (!who)
        return false;
    if (who.kind === "boss")
        return true;
    if (who.memberId == null)
        return false;
    return (await reminderCallersOf(db)).includes(Number(who.memberId));
}
export async function claimCallSlot(db: D1Database, now: number): Promise<boolean> {
    const r = await db.prepare("INSERT INTO board_config (k, v) VALUES ('reminder_last_call_at', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v WHERE CAST(board_config.v AS INTEGER) <= ?").bind(String(now), now - REMIND_CALL_GAP_MS).run().catch(() => null);
    return !!Number((r as any)?.meta?.changes);
}
function nextAfter(nextAt: number, everyMin: number, now: number): number {
    const step = everyMin * 60000;
    let t = nextAt + step;
    if (t <= now)
        t = now + step - ((now - nextAt) % step);
    return t;
}
export async function runDueReminders(db: D1Database, env: any, now = Date.now(), opts: {
    noCall?: boolean;
} = {}): Promise<number> {
    const due = ((await db.prepare("SELECT * FROM board_reminders WHERE active = 1 AND next_at <= ? ORDER BY next_at LIMIT 50").bind(now).all().catch(() => ({ results: [] as any[] }))).results || []) as any[];
    let sent = 0;
    for (const r of due) {
        const owner = r.created_by != null ? await whoFromMemberId(db, Number(r.created_by)) : null;
        if (!owner || !canPost(owner, String(r.channel))) {
            await db.prepare("UPDATE board_reminders SET active = 0 WHERE id = ? AND active = 1").bind(r.id).run().catch(() => { });
            continue;
        }
        const every = Number(r.every_min) || 0;
        const nx = every ? nextAfter(Number(r.next_at), every, now) : Number(r.next_at);
        const claim = await db.prepare("UPDATE board_reminders SET next_at = ?, active = ?, last_at = ?, fired = fired + 1 WHERE id = ? AND next_at = ? AND active = 1")
            .bind(nx, every ? 1 : 0, now, r.id, r.next_at).run();
        if (!Number((claim as any).meta?.changes))
            continue;
        const who = r.created_name ? `（${r.created_name} 设的${every ? "，" + label(every) : ""}）` : "";
        await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('提醒', '⏰ 提醒', ?, NULL, NULL, ?, 0, ?, NULL)")
            .bind(String(r.channel), `⏰ 提醒：${String(r.content)}${who}`, now).run();
        sent++;
        if (!opts.noCall && Number(r.call) && await canCallReminder(db, owner) && !quietHours(now) && env?.TWILIO_ACCOUNT_SID && env?.TWILIO_AUTH_TOKEN && env?.BOSS_PHONE && env?.TWILIO_FROM) {
            if (!(await claimCallSlot(db, now))) {
                console.log("[reminder call] 10 分钟内已打过一通，这次只发消息 · 提醒", r.id);
                continue;
            }
            try {
                await callPhone(env, String(r.content));
            }
            catch (e: any) {
                console.error("[reminder call]", e?.message);
            }
        }
    }
    return sent;
}
export const WS_REMIND_DUE_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_reminder_due (ws INTEGER PRIMARY KEY, next_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ix_ws_reminder_due_next ON ws_reminder_due(next_at)",
];
export async function wsReminderMark(home: D1Database, ws: number, nextAt: number): Promise<void> {
    if (!(ws > 0) || !Number.isFinite(nextAt))
        return;
    for (const q of WS_REMIND_DUE_SCHEMA)
        await home.prepare(q).run();
    await home.prepare("INSERT INTO ws_reminder_due (ws, next_at) VALUES (?, ?) ON CONFLICT(ws) DO UPDATE SET next_at = MIN(next_at, excluded.next_at)").bind(ws, Math.floor(nextAt)).run();
}
export async function runDueWsReminders(home: D1Database, env: any, wsDbOf: (ws: number) => Promise<D1Database | null>, now = Date.now()): Promise<number> {
    let due: any[] = [];
    try {
        due = ((await home.prepare("SELECT ws FROM ws_reminder_due WHERE next_at <= ? ORDER BY next_at LIMIT 20").bind(now).all()).results || []) as any[];
    }
    catch {
        return 0;
    }
    let sent = 0;
    for (const r of due) {
        const ws = Number(r.ws);
        const db = await wsDbOf(ws).catch(() => null);
        if (!db) {
            await home.prepare("DELETE FROM ws_reminder_due WHERE ws = ?").bind(ws).run();
            continue;
        }
        try {
            sent += await runDueReminders(db, env, now, { noCall: true });
        }
        catch (e: any) {
            console.error("[ws reminders]", ws, e?.message);
        }
        const nx: any = await db.prepare("SELECT MIN(next_at) n FROM board_reminders WHERE active = 1").first().catch(() => null);
        if (nx?.n == null)
            await home.prepare("DELETE FROM ws_reminder_due WHERE ws = ?").bind(ws).run();
        else
            await home.prepare("UPDATE ws_reminder_due SET next_at = ? WHERE ws = ?").bind(Math.max(Number(nx.n), now + 30000), ws).run();
    }
    return sent;
}
export function quietHours(now = Date.now()): boolean {
    const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hour12: false }).format(new Date(now))) % 24;
    return h >= 20 || h < 8;
}
export function label(everyMin: number): string {
    return ({ 30: "每 30 分钟", 60: "每小时", 1440: "每天", 10080: "每周" } as Record<number, string>)[everyMin] || "一次";
}
export async function callPhone(env: any, text: string, play?: string): Promise<void> {
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const say = play ? `<Play>${esc(play)}</Play><Pause length="1"/>` : `<Say language="cmn-CN" voice="Google.cmn-CN-Wavenet-A">您好，我是您的秘书晓雯。${esc(text.slice(0, 200))}</Say><Pause length="1"/>`;
    const sid = String(env.TWILIO_ACCOUNT_SID);
    await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
        method: "POST",
        headers: { Authorization: "Basic " + btoa(`${sid}:${env.TWILIO_AUTH_TOKEN}`), "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ To: String(env.BOSS_PHONE), From: String(env.TWILIO_FROM), Twiml: `<Response>${say}${say}</Response>` }),
    });
}
