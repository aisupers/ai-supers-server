export const CONNECTOR_TOOL_IDS = ["node", "git", "python", "vscode", "claude-code", "codex"] as const;
const S = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
export async function connectorToolsSchema(db: D1Database) {
    await db.prepare("CREATE TABLE IF NOT EXISTS connector_tools (device_id INTEGER PRIMARY KEY, req INTEGER, phase TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL, asked_req INTEGER, asked_op TEXT, asked_at INTEGER)").run();
}
export function connectorToolsPick(v: unknown): string[] | "all" | null {
    if (v === "all")
        return "all";
    const a = [...new Set((Array.isArray(v) ? v : []).map((x) => String(x)).filter((x) => (CONNECTOR_TOOL_IDS as readonly string[]).includes(x)))];
    return a.length ? a : null;
}
export function connectorToolsClean(b: any): {
    req: number;
    phase: "check" | "install";
    data: Record<string, unknown>;
} | null {
    const phase = b?.phase === "install" ? "install" : b?.phase === "check" ? "check" : null;
    if (!phase)
        return null;
    const req = Math.floor(Number(b?.req));
    if (!(req >= 0 && req < 2 ** 31))
        return null;
    const ok = (id: unknown) => (CONNECTOR_TOOL_IDS as readonly string[]).includes(String(id));
    const tools = (Array.isArray(b?.tools) ? b.tools : []).slice(0, 12).filter((t: any) => ok(t?.id)).map((t: any) => ({ id: String(t.id), name: S(t.name, 40), installed: !!t.installed, version: S(t.version, 40) || null, loggedIn: t.loggedIn == null ? null : !!t.loggedIn,
        status: ["ok", "missing", "outdated", "untested", "not_needed"].includes(String(t.status)) ? String(t.status) : "untested", recommended: S(t.recommended, 40) || null, newer: S(t.newer, 40) || null }));
    const results = phase === "install" ? (Array.isArray(b?.results) ? b.results : []).slice(0, 12).filter((r: any) => ok(r?.id)).map((r: any) => ({ id: String(r.id), ok: !!r.ok, version: S(r.version, 40) || null, rolledBack: r.rolledBack == null ? null : S(r.rolledBack, 40), error: S(r.error, 300) || null, needsLogin: !!r.needsLogin })) : [];
    return { req, phase, data: { compat_from: S(b?.compat_from, 20), compat_ver: Math.floor(Number(b?.compat_ver)) || null, server: !!b?.server, busy: !!b?.busy, error: S(b?.error, 120) || null, tools, results } };
}
export async function connectorToolsReport(db: D1Database, deviceId: number, b: any, now = Date.now()) {
    const c = connectorToolsClean(b);
    if (!c)
        return { error: "bad" };
    await connectorToolsSchema(db);
    await db.prepare("INSERT INTO connector_tools (device_id, req, phase, data, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(device_id) DO UPDATE SET req = excluded.req, phase = excluded.phase, data = excluded.data, at = excluded.at").bind(deviceId, c.req, c.phase, JSON.stringify(c.data), now).run();
    return { ok: true };
}
export async function connectorToolsAsk(db: D1Database, deviceId: number, op: unknown, toolsIn: unknown, now = Date.now()): Promise<{
    frame: Record<string, unknown>;
    req: number;
} | {
    error: string;
}> {
    const o = op === "install" ? "install" : op === "check" ? "check" : null;
    if (!o)
        return { error: "bad_op" };
    const tools = o === "install" ? connectorToolsPick(toolsIn) : null;
    if (o === "install" && !tools)
        return { error: "bad_tools" };
    await connectorToolsSchema(db);
    const req = (now % 2000000000) + 1;
    await db.prepare("INSERT INTO connector_tools (device_id, phase, data, at, asked_req, asked_op, asked_at) VALUES (?, 'check', '{}', 0, ?, ?, ?) ON CONFLICT(device_id) DO UPDATE SET asked_req = excluded.asked_req, asked_op = excluded.asked_op, asked_at = excluded.asked_at").bind(deviceId, req, o, now).run();
    return { req, frame: o === "check" ? { t: "ctl", op: "tools", req } : { t: "ctl", op: "tools_install", req, tools } };
}
export async function connectorToolsGet(db: D1Database, deviceId: number) {
    await connectorToolsSchema(db);
    const r: any = await db.prepare("SELECT req, phase, data, at, asked_req, asked_op, asked_at FROM connector_tools WHERE device_id = ?").bind(deviceId).first();
    if (!r)
        return { last: null, asked: null };
    let data: any = {};
    try {
        data = JSON.parse(String(r.data || "{}"));
    }
    catch { }
    return { last: Number(r.at) > 0 ? { req: Number(r.req), phase: String(r.phase), at: Number(r.at), ...data } : null, asked: r.asked_req ? { req: Number(r.asked_req), op: String(r.asked_op), at: Number(r.asked_at), answered: Number(r.req) === Number(r.asked_req) } : null };
}
