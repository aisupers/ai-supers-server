export const TODO_STEP_MAX = 60;
export const TODO_ETA_MAX = 20;
export const TODO_PROG_ALTERS = [
    "ALTER TABLE board_todos ADD COLUMN step TEXT",
    "ALTER TABLE board_todos ADD COLUMN eta TEXT",
    "ALTER TABLE board_todos ADD COLUMN prog_at INTEGER",
];
export function progText(v: unknown, max: number): string | null {
    if (v == null)
        return null;
    const s = String(v).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
    return s ? Array.from(s).slice(0, max).join("") : null;
}
export async function todoProgSchema(db: D1Database): Promise<void> {
    for (const sql of TODO_PROG_ALTERS) {
        try {
            await db.prepare(sql).run();
        }
        catch { }
    }
}
export function progLine(t: {
    status?: string;
    step?: string | null;
    eta?: string | null;
}): string {
    if (t.status !== "doing")
        return "";
    const p: string[] = [];
    if (t.step)
        p.push(t.step);
    if (t.eta)
        p.push(`预计 ${t.eta} 好`);
    return p.join(" · ");
}
