function slot(windowSec: number) { const now = Math.floor(Date.now() / 1000); const win = Math.floor(now / windowSec); return { win, exp: (win + 1) * windowSec, now }; }
export async function boardRateOver(db: D1Database, key: string, max: number, windowSec: number): Promise<boolean> {
    try {
        const { win } = slot(windowSec);
        const r: any = await db.prepare("SELECT hits FROM board_rate WHERE k = ? AND win = ?").bind(key, win).first();
        return Number(r?.hits || 0) >= max;
    }
    catch {
        return false;
    }
}
export async function boardRateHit(db: D1Database, key: string, windowSec: number): Promise<number> {
    try {
        const { win, exp, now } = slot(windowSec);
        const r: any = await db.prepare("INSERT INTO board_rate (k, win, hits, exp) VALUES (?, ?, 1, ?) ON CONFLICT(k, win) DO UPDATE SET hits = hits + 1 RETURNING hits").bind(key, win, exp).first();
        if (Math.random() < 0.02)
            db.prepare("DELETE FROM board_rate WHERE exp < ?").bind(now).run().catch(() => { });
        return Number(r?.hits || 1);
    }
    catch {
        return 0;
    }
}
export async function boardRateTake(db: D1Database, key: string, max: number, windowSec: number): Promise<boolean> {
    const n = await boardRateHit(db, key, windowSec);
    return n > max;
}
