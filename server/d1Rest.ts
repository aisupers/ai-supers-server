type RestCfg = {
    accountId: string;
    databaseId: string;
    apiToken: string;
};
let liveToken = "";
export function setD1RestToken(token: string | undefined | null): void { liveToken = String(token || "").trim(); }
const SLOW_MS = 2000;
async function noteSlow(cfg: RestCfg, ms: number, status: number): Promise<void> {
    try {
        console.warn(`[d1Rest] slow/limited db=${cfg.databaseId.slice(0, 8)} status=${status} ${ms}ms token=${liveToken ? "d1" : "shared"}`);
        const { getPlatformD1 } = await import("./db");
        const p = getPlatformD1();
        if (!p)
            return;
        const t = new Date(Math.floor(Date.now() / 300000) * 300000).toISOString().slice(0, 16);
        const key = `d1rest_slow:${t}`;
        const row: any = await p.prepare("SELECT value FROM system_settings WHERE setting_key = ?").bind(key).first();
        let v: any = {};
        try {
            v = JSON.parse(String(row?.value || "{}"));
        }
        catch {
            v = {};
        }
        v.n = (v.n || 0) + 1;
        v.max = Math.max(v.max || 0, ms);
        if (status === 429)
            v.n429 = (v.n429 || 0) + 1;
        v.dbs = Array.from(new Set([...(v.dbs || []), cfg.databaseId.slice(0, 8)])).slice(0, 20);
        v.token = liveToken ? "d1" : "shared";
        await p.prepare("INSERT INTO system_settings (setting_key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(setting_key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt")
            .bind(key, JSON.stringify(v), Date.now()).run();
        const cut = `d1rest_slow:${new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 16)}`;
        await p.prepare("DELETE FROM system_settings WHERE setting_key >= 'd1rest_slow:' AND setting_key < ?").bind(cut).run();
    }
    catch { }
}
async function callD1(cfg: RestCfg, path: "query" | "raw", sql: string, params: unknown[]): Promise<any[]> {
    const t0 = Date.now();
    const resp = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cfg.accountId}/d1/database/${cfg.databaseId}/${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${liveToken || cfg.apiToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ sql, params }),
    });
    const ms = Date.now() - t0;
    if (ms > SLOW_MS || resp.status === 429)
        void noteSlow(cfg, ms, resp.status);
    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok || data?.success === false) {
        const msg = (data?.errors || []).map((e: any) => `${e.code}:${e.message}`).join("; ") || `HTTP ${resp.status}`;
        throw new Error(`D1 REST 失败: ${msg}`);
    }
    return data.result || [];
}
class RestStatement {
    constructor(private cfg: RestCfg, private sql: string, private params: unknown[] = []) { }
    _parts(): {
        sql: string;
        params: unknown[];
    } { return { sql: this.sql, params: this.params }; }
    bind(...values: unknown[]): RestStatement {
        return new RestStatement(this.cfg, this.sql, values);
    }
    async all<T = Record<string, unknown>>(): Promise<{
        results: T[];
        success: true;
        meta: any;
    }> {
        const r = await callD1(this.cfg, "query", this.sql, this.params);
        const first = r[0] || {};
        return { results: (first.results || []) as T[], success: true, meta: first.meta || {} };
    }
    async first<T = unknown>(column?: string): Promise<T | null> {
        const { results } = await this.all<any>();
        const row = results[0];
        if (!row)
            return null;
        return (column ? row[column] : row) as T;
    }
    async run(): Promise<{
        success: true;
        meta: any;
    }> {
        const r = await callD1(this.cfg, "query", this.sql, this.params);
        return { success: true, meta: (r[0] || {}).meta || {} };
    }
    async raw<T = unknown[]>(options?: {
        columnNames?: boolean;
    }): Promise<T[]> {
        const r = await callD1(this.cfg, "raw", this.sql, this.params);
        const first: any = r[0] || {};
        const rows: T[] = (first.results?.rows || []) as T[];
        if (options?.columnNames && first.results?.columns) {
            return [first.results.columns as unknown as T, ...rows];
        }
        return rows;
    }
}
export function d1Rest(cfg: RestCfg): D1Database {
    const api: any = {
        prepare: (sql: string) => new RestStatement(cfg, sql),
        batch: async (statements: any[]) => {
            const parts = statements.map((st: any) => (typeof st?._parts === "function" ? st._parts() : null));
            const allPlain = parts.length > 1 && parts.every((p) => p && (!p.params || p.params.length === 0));
            if (allPlain) {
                try {
                    const joined = parts.map((p) => String(p!.sql).trim().replace(/;+$/, "")).join(";\n");
                    const r = await callD1(cfg, "query", joined, []);
                    if (Array.isArray(r) && r.length === parts.length) {
                        return r.map((x: any) => ({ results: x?.results || [], success: true, meta: x?.meta || {} }));
                    }
                }
                catch { }
            }
            const out: any[] = [];
            for (const st of statements)
                out.push(await st.all());
            return out;
        },
        exec: async (sql: string) => {
            const r = await callD1(cfg, "query", sql, []);
            return { count: r.length, duration: 0 };
        },
        dump: async () => { throw new Error("D1 REST 不支持 dump"); },
        withSession: () => api,
        __rest: true,
        __databaseId: cfg.databaseId,
    };
    return api as D1Database;
}
export async function execSqlScript(cfg: RestCfg, script: string, opts?: {
    maxBytesPerCall?: number;
}): Promise<{
    statements: number;
    calls: number;
}> {
    const maxBytes = opts?.maxBytesPerCall ?? 45000;
    const cleaned = script
        .split("\n")
        .filter((l) => !l.trim().startsWith("--"))
        .join("\n");
    const statements = cleaned
        .split(/;\s*(?:\n|$)/)
        .map((s) => s.trim())
        .filter(Boolean);
    let calls = 0;
    let buf: string[] = [];
    let size = 0;
    const flush = async () => {
        if (!buf.length)
            return;
        await callD1(cfg, "query", buf.join(";\n") + ";", []);
        calls++;
        buf = [];
        size = 0;
    };
    for (const st of statements) {
        if (size + st.length > maxBytes && buf.length)
            await flush();
        buf.push(st);
        size += st.length + 2;
    }
    await flush();
    return { statements: statements.length, calls };
}
export async function createD1Database(cfg: {
    accountId: string;
    apiToken: string;
}, name: string): Promise<{
    ok: true;
    databaseId: string;
} | {
    ok: false;
    error: string;
}> {
    const resp = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cfg.accountId}/d1/database`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.apiToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
    });
    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok || data?.success === false) {
        const msg = (data?.errors || []).map((e: any) => `${e.code}:${e.message}`).join("; ") || `HTTP ${resp.status}`;
        return { ok: false, error: msg };
    }
    return { ok: true, databaseId: data.result?.uuid || data.result?.id };
}
