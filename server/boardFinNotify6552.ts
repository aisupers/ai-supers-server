export const FIN_NOTIFY_CH = "c:200";
export const FIN_NOTIFY_AUTHOR = "记账";
const SCHEMA = "CREATE TABLE IF NOT EXISTS fin_notify_sent (k TEXT PRIMARY KEY, at INTEGER NOT NULL)";
const str = (v: unknown) => (v == null ? "" : String(v));
const one = (v: unknown, max: number) => Array.from(str(v).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim()).slice(0, max).join("");
export function finMoney(cents: number, cur = "USD"): string {
    const n = Math.abs(Math.round(cents)) / 100, sign = cents < 0 ? "−" : cents > 0 ? "+" : "";
    const body = n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return cur === "USD" ? `${sign}$${body}` : `${sign}${body} ${cur}`;
}
const tail = (acct: string) => { const m = /··\s*(\w{2,6})\s*$/.exec(acct); return m ? "·" + m[1] : one(acct, 30); };
const mmdd = (day: string) => (/^\d{4}-(\d{2})-(\d{2})$/.test(day) ? day.slice(5) : day);
export type FinRow = {
    day: string;
    description: string;
    amount_cents: number;
    currency: string;
    account: string;
    category: string;
    receipt_id: string | null;
    no_receipt?: number;
};
export const FIN_NO_RECEIPT_CATS = ["bank_fee", "transfer"];
const missing = (r: FinRow) => r.amount_cents < 0 && !r.receipt_id && !Number(r.no_receipt) && !FIN_NO_RECEIPT_CATS.includes(r.category);
const isTransfer = (r: FinRow) => r.category === "transfer";
export const FIN_NOTIFY_SHOW = 20;
const lineOf = (r: FinRow, cats?: Map<string, string>) => `${mmdd(r.day)} ${one(r.description, 32) || "—"} ${finMoney(r.amount_cents, r.currency)} ${catOf(r.category, cats)} ${tail(r.account)}${missing(r) ? " ⚠" : ""}`;
let CAT: Map<string, string> | null = null;
async function catNames(): Promise<Map<string, string>> { if (!CAT)
    CAT = new Map((await import("./boardFinTxn6523")).TXN_CATEGORIES.map((c: any) => [String(c.k), String(c.zh)])); return CAT; }
const catOf = (k: string, m?: Map<string, string>) => (m && m.get(k)) || one(k, 20) || "待分类";
export function finNewText(rows: FinRow[], cats?: Map<string, string>, o: {
    first?: boolean;
    today?: string;
} = {}): string {
    const all = [...rows].sort((a, b) => b.day.localeCompare(a.day) || a.amount_cents - b.amount_cents);
    const cut = o.today && !o.first ? new Date(Date.parse(o.today + "T12:00:00Z") - 7 * 86400000).toISOString().slice(0, 10) : "";
    const rs = cut ? all.filter((r) => r.day >= cut) : all, old = cut ? all.filter((r) => r.day < cut) : [];
    const range = (xs: FinRow[]) => (xs.length ? `${mmdd(xs[xs.length - 1].day)} ~ ${mmdd(xs[0].day)}` : "");
    const miss = rs.filter(missing).length;
    const head = o.first ? `🏦 首次连上银行：导入 ${rs.length} 笔历史流水（${range(rs)}）${miss ? `· ⚠缺票 ${miss} 笔` : ""}` : `🏦 银行新流水 ${rs.length} 笔${miss ? ` · ⚠缺票 ${miss} 笔` : ""}`;
    const out = rs.length || o.first ? [head, ...rs.slice(0, FIN_NOTIFY_SHOW).map((r) => lineOf(r, cats))] : [];
    if (rs.length > FIN_NOTIFY_SHOW)
        out.push(`其余 ${rs.length - FIN_NOTIFY_SHOW} 笔在记账里看`);
    if (old.length)
        out.push(`${out.length ? "" : "🏦 "}另补到 ${old.length} 笔旧流水（${range(old)}），在记账里看`);
    return out.join("\n");
}
export function finDailyText(day: string, rows: FinRow[], bals: {
    name: string;
    mask: string;
    current: number | null;
    available: number | null;
    currency: string;
}[]): string {
    const tr = rows.filter(isTransfer), inc = rows.filter((r) => r.amount_cents > 0 && !isTransfer(r)), exp = rows.filter((r) => r.amount_cents < 0 && !isTransfer(r));
    const sum = (xs: FinRow[]) => xs.reduce((a, r) => a + r.amount_cents, 0), miss = exp.filter(missing).length;
    const out = [`📊 记账日报 · ${mmdd(day)}（昨天）`, `收入 ${finMoney(sum(inc))}（${inc.length} 笔）· 支出 ${finMoney(sum(exp))}（${exp.length} 笔）${miss ? `· ⚠缺票 ${miss} 笔` : ""}${tr.length ? `\n内部转账 ${tr.length} 笔，不计入收支` : ""}`];
    if (bals.length) {
        out.push("余额：");
        for (const b of bals.slice(0, 20)) {
            const v = b.current ?? b.available;
            if (v == null)
                continue;
            out.push(`${one(b.name, 30)}${b.mask ? " ·" + one(b.mask, 6) : ""}  ${finMoney(Math.round(v * 100), b.currency).replace(/^\+/, "")}`);
        }
    }
    return out.join("\n");
}
export function finUncatText(un: {
    short: string;
    day: string;
    party: string;
    amount: number;
    currency: string;
    guessName: string;
}[]): string {
    const money = (v: number, c: string) => (v < 0 ? "−" : "+") + (c === "USD" ? "$" : c + " ") + Math.abs(v).toFixed(2);
    return [`还有 ${un.length} 笔没分类（回一句「短号 是 类别」就改，如「${un[0].short} 是 餐饮」）：`, ...un.map((u) => `· ${u.short} · ${u.day.slice(5)} · ${u.party} · ${money(u.amount, u.currency)}${u.guessName ? " · 猜：" + u.guessName : ""}`)].join("\n");
}
export async function finPost(env: any, db: D1Database, text: string, now = Date.now()): Promise<void> {
    await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', ?, ?, 'system', NULL, ?, 0, ?, NULL)")
        .bind(FIN_NOTIFY_AUTHOR, FIN_NOTIFY_CH, text.slice(0, 4000), now).run();
    try {
        const { publishNew } = await import("./boardHub");
        await publishNew(env, db, null);
    }
    catch { }
}
export async function finNotifyNew(env: any, db: D1Database, person: number, ids: string[], now = Date.now()): Promise<number> {
    if (!ids.length)
        return 0;
    const boss = await (await import("./boardFinance")).finBossOf(db).catch(() => 0);
    if (!boss || person !== boss)
        return 0;
    const rows = ((((await db.prepare("SELECT day, description, amount_cents, currency, account, category, receipt_id, no_receipt FROM ws_fin_txns WHERE owner_member = ? AND id IN (SELECT value FROM json_each(?)) AND deleted_at IS NULL").bind(person, JSON.stringify(ids.slice(0, 500))).all()) as any).results) || []) as FinRow[];
    if (!rows.length)
        return 0;
    const before: any = await db.prepare("SELECT COUNT(*) AS n FROM ws_fin_txns WHERE owner_member = ? AND src = 'plaid' AND deleted_at IS NULL AND id NOT IN (SELECT value FROM json_each(?))").bind(person, JSON.stringify(ids.slice(0, 500))).first().catch(() => null);
    const text = finNewText(rows, await catNames(), { first: !Number(before?.n), today: finChicago(now).day });
    if (!text)
        return 0;
    await finPost(env, db, text, now);
    return rows.length;
}
export function finChicago(now: number): {
    day: string;
    hour: number;
    yesterday: string;
} {
    const d = new Date(now), day = d.toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
    const hour = Number(d.toLocaleString("en-US", { timeZone: "America/Chicago", hour: "numeric", hourCycle: "h23" }));
    const y = new Date(Date.parse(day + "T12:00:00Z") - 86400000).toISOString().slice(0, 10);
    return { day, hour, yesterday: y };
}
export async function finDailyTick(env: any, db: D1Database, now = Date.now(), balances?: (owner: number) => Promise<any[]>): Promise<boolean> {
    const t = finChicago(now);
    if (t.hour !== 8)
        return false;
    await db.prepare(SCHEMA).run();
    const boss = await (await import("./boardFinance")).finBossOf(db).catch(() => 0);
    if (!boss)
        return false;
    const PL = await import("./boardPlaid6523");
    if (!(await PL.plaidItems(db, boss)).length)
        return false;
    const k = "daily:" + t.day;
    const ins: any = await db.prepare("INSERT OR IGNORE INTO fin_notify_sent (k, at) VALUES (?, ?)").bind(k, now).run();
    if (!Number(ins?.meta?.changes))
        return false;
    const rows = ((((await db.prepare("SELECT day, description, amount_cents, currency, account, category, receipt_id, no_receipt FROM ws_fin_txns WHERE owner_member = ? AND day = ? AND deleted_at IS NULL").bind(boss, t.yesterday).all()) as any).results) || []) as FinRow[];
    const bals = balances ? await balances(boss) : PL.plaidReady(env) ? await PL.plaidBalances(env, db, boss) : [];
    await finPost(env, db, finDailyText(t.yesterday, rows, bals), now);
    const un = await (await import("./boardFinTxn6523")).txnUncatList(db, boss, 30, t.day.slice(0, 4) + "-01-01").catch(() => []);
    if (un.length)
        await finPost(env, db, finUncatText(un), now);
    return true;
}
