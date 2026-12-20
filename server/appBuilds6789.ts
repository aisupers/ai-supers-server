export const APP_BUILDS_KEY = "app_builds";
export const APP_UPD_BEHIND = 2;
const MAX = 20;
export type AppBuildsApp = {
    id: string;
    all: string[];
    ext: string[];
};
export type AppBuildsCfg = {
    at: number;
    apps: Record<string, AppBuildsApp>;
};
const num = (v: unknown) => (typeof v === "string" && /^\d{1,14}$/.test(v) ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(num).filter(Boolean))].sort((a, b) => Number(b) - Number(a)).slice(0, MAX) : []);
export function appBuildsClean(raw: unknown): AppBuildsCfg {
    let o: any = raw;
    if (typeof raw === "string") {
        try {
            o = JSON.parse(raw);
        }
        catch {
            o = null;
        }
    }
    const apps: Record<string, AppBuildsApp> = {};
    if (o && typeof o === "object" && o.apps && typeof o.apps === "object") {
        for (const [b, a] of Object.entries<any>(o.apps)) {
            if (!/^[a-z0-9.]{3,80}$/i.test(b) || !a || typeof a !== "object")
                continue;
            const id = /^\d{1,14}$/.test(String(a.id ?? "")) ? String(a.id) : "";
            if (!id)
                continue;
            apps[b] = { id, all: list(a.all), ext: list(a.ext) };
        }
    }
    return { at: Number(o?.at) > 0 ? Number(o.at) : 0, apps };
}
export function appBundleForHost(host: string): string {
    return /(?!)/.test(String(host || "")) ? "ai.dlxai.team.beta" : "ai.dlxai.team";
}
export function appBehind(mine: unknown, builds: readonly string[]): number {
    const m = num(String(mine ?? ""));
    if (!m)
        return 0;
    return builds.filter((b) => Number(b) > Number(m)).length;
}
export function appBuildsView(cfg: AppBuildsCfg, host: string, isBoss: boolean): {
    id: string;
    builds: string[];
} | null {
    const a = cfg.apps[appBundleForHost(host)];
    if (!a)
        return null;
    return { id: a.id, builds: isBoss ? a.all : a.ext };
}
export async function appBuildsGet(db: D1Database): Promise<AppBuildsCfg> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(APP_BUILDS_KEY).first().catch(() => null);
    return appBuildsClean(r?.v ?? null);
}
