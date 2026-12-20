export type RetentionPolicy = {
    days: number;
    monthlyMonths: number;
};
export const BACKUP_RETENTION: Record<string, RetentionPolicy> = {
    free: { days: 7, monthlyMonths: 0 },
    trial: { days: 7, monthlyMonths: 0 },
    starter: { days: 14, monthlyMonths: 3 },
    pro: { days: 30, monthlyMonths: 12 },
    unlimited: { days: 90, monthlyMonths: 12 },
    internal: { days: 90, monthlyMonths: Infinity },
};
export const SKIP_MAX_DAYS = 7;
export function retentionFor(plan: {
    kind: "plan";
    plan: string;
} | {
    kind: "single";
} | {
    kind: "unknown";
}): RetentionPolicy | null {
    if (plan.kind !== "plan")
        return null;
    return BACKUP_RETENTION[plan.plan] ?? null;
}
export const VOLATILE_TABLES = new Set(["cron_run_logs", "backup_health"]);
export const VOLATILE_SETTING_KEYS = ["cron_lite_rotate", "cron_rest_cursor", "d1_backup_last", "d1_backup_fail"];
export async function backupFingerprint(sql: string): Promise<string> {
    const keep: string[] = [];
    const f = fingerprintLineFilter((l) => { keep.push(l); });
    for (const line of sql.split("\n"))
        await f.push(line);
    f.end();
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(keep.join("\n")));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function fingerprintLineFilter(emit: (line: string) => void | Promise<void>) {
    const HEADER = /^-- (Generated at: |Tables: |Database: |Table: |=+$|⚠️ 跳过 |.*D1 Backup)/;
    const STMT = /^(INSERT INTO|CREATE|DROP|DELETE|PRAGMA|BEGIN|COMMIT|UPDATE|ALTER)\b/i;
    let cur: string | null = null;
    let pending: string[] = [];
    return {
        async push(line: string) {
            if (pending.length && line.trim() !== "") {
                if (!(STMT.test(line) || HEADER.test(line)))
                    for (const p of pending)
                        await emit(p);
                pending = [];
            }
            const ins = /^INSERT INTO\s+[`"']?([A-Za-z0-9_]+)[`"']?/.exec(line);
            if (ins)
                cur = ins[1];
            else if (STMT.test(line))
                cur = null;
            let skip = false;
            if (cur === null && HEADER.test(line))
                skip = true;
            else if (cur === null && line.trim() === "") {
                pending.push(line);
                return;
            }
            else if (cur && VOLATILE_TABLES.has(cur))
                skip = true;
            else if (cur === "sqlite_sequence" && [...VOLATILE_TABLES].some((t) => line.includes(`'${t}'`)))
                skip = true;
            else if (cur === "system_settings" && VOLATILE_SETTING_KEYS.some((k2) => line.includes(`'${k2}'`)))
                skip = true;
            if (!skip)
                await emit(line);
            if (line.trimEnd().endsWith(";"))
                cur = null;
        },
        end() { pending = []; },
    };
}
export type DailySnapshot = {
    key: string;
    date: string;
    fp?: string | null;
};
export function dailySnapshots(objects: Array<{
    key: string;
    customMetadata?: Record<string, string>;
}>): DailySnapshot[] {
    const out: DailySnapshot[] = [];
    for (const o of objects) {
        const m = /^backups\/d1\/(\d{4}-\d{2}-\d{2})\.sql\.gz(\.enc)?$/.exec(o.key);
        if (m)
            out.push({ key: o.key, date: m[1], fp: o.customMetadata?.fp || null });
    }
    return out.sort((a, b) => b.date.localeCompare(a.date));
}
export function shouldSkip(latest: DailySnapshot | undefined, fp: string, now: Date): DailySnapshot | null {
    if (!latest?.fp || latest.fp !== fp)
        return null;
    const age = Math.round((Date.parse(now.toISOString().slice(0, 10) + "T00:00:00Z") - Date.parse(`${latest.date}T00:00:00Z`)) / 86400000);
    return age < SKIP_MAX_DAYS ? latest : null;
}
const monthsBetween = (a: Date, b: Date) => (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
export function planCleanup(snaps: DailySnapshot[], policy: RetentionPolicy, now: Date): {
    del: DailySnapshot[];
    kept: number;
    halted?: string;
} {
    const sorted = [...snaps].sort((a, b) => b.date.localeCompare(a.date));
    const del: DailySnapshot[] = [];
    sorted.forEach((s, i) => {
        if (i === 0)
            return;
        const d = new Date(`${s.date}T00:00:00Z`);
        const ageDays = Math.round((Date.parse(now.toISOString().slice(0, 10) + "T00:00:00Z") - d.getTime()) / 86400000);
        if (ageDays <= policy.days)
            return;
        if (s.date.endsWith("-01") && policy.monthlyMonths > 0 && monthsBetween(d, now) <= policy.monthlyMonths)
            return;
        del.push(s);
    });
    if (del.length * 2 > sorted.length) {
        return { del: [], kept: sorted.length, halted: `要删 ${del.length} 份、现存 ${sorted.length} 份（超过一半），停手没删` };
    }
    return { del, kept: sorted.length - del.length };
}
