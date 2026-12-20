export const BOARD_SPEED: Record<string, {
    every: number;
    wake: number;
}> = {
    fast: { every: 5, wake: 0 },
    std: { every: 15, wake: 1 },
    save: { every: 30, wake: 5 },
    min: { every: 60, wake: 15 },
};
export const speedKey = (memberId: number) => "board_speed_" + memberId;
export function canSetSpeed(who: {
    kind?: string;
    managed?: {
        projects?: number[];
    } | null;
}, target: {
    kind?: string;
    project_id?: number | null;
}): {
    ok: boolean;
    error?: string;
} {
    if (["boss", "manager", "client"].includes(String(target.kind)))
        return { ok: false, error: "只有 AI 能设响应速度" };
    if (who.kind === "boss" || who.kind === "lead")
        return { ok: true };
    if (who.kind === "manager" && target.project_id != null && !!who.managed?.projects?.includes(Number(target.project_id)))
        return { ok: true };
    return { ok: false, error: "只有老板、开发负责人或这个 AI 的项目经理能改" };
}
export async function speedOf(db: any, memberId: number): Promise<{
    every: number;
    wake: number;
} | null> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(speedKey(memberId)).first().catch(() => null);
    return BOARD_SPEED[String(r?.v || "")] || null;
}
export async function setSpeed(db: any, memberId: number, tier: string): Promise<void> {
    if (tier)
        await db.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(speedKey(memberId), tier).run();
    else
        await db.prepare("DELETE FROM board_config WHERE k = ?").bind(speedKey(memberId)).run();
}
export async function allSpeeds(db: any): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    try {
        for (const x of ((await db.prepare("SELECT k, v FROM board_config WHERE k >= 'board_speed_' AND k < 'board_speed`'").all()).results || []) as any[])
            out[String(x.k).slice(12)] = String(x.v);
    }
    catch { }
    return out;
}
