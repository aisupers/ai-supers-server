export const APP_INSTALL_HOSTS: ReadonlySet<string> = new Set(["aisupers.app", "www.aisupers.app"]);
const PATHS: Readonly<Record<string, string>> = Object.freeze({
    "/install": "/board/butler-install.sh",
    "/install.ps1": "/board/butler-install.ps1",
});
export const DEFAULT_INSTALL_TARGET_HOST = "ai.aisupers.app";
const HOST_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
export const APP_INSTALL_CMDS = Object.freeze({
    mac: "curl -fsSL https://aisupers.app/connect/install.sh | sh",
    win: "irm https://aisupers.app/connect/install.ps1 | iex",
});
export function installRedirectTarget(env: any, url: string, method: string): string | null {
    if (method !== "GET" && method !== "HEAD")
        return null;
    let u: URL;
    try {
        u = new URL(url);
    }
    catch {
        return null;
    }
    if (!APP_INSTALL_HOSTS.has(u.hostname.toLowerCase()))
        return null;
    const to = PATHS[u.pathname];
    if (!to)
        return null;
    const cfg = String(env?.BOARD_HOST || "").trim().toLowerCase();
    const host = HOST_RE.test(cfg) ? cfg : DEFAULT_INSTALL_TARGET_HOST;
    return `https://${host}${to}`;
}
