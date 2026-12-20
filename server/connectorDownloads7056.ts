export const CONNECTOR_R2_PREFIX = "connector/";
const ART_RE = /^\d{1,4}\.\d{1,4}\.\d{1,4}\/aisupers-connector(-tray)?-(darwin|linux|win32)-(x64|arm64|universal)(\.(?:tgz|tar\.gz|exe|zip|dmg))?$/;
const TYPES: Record<string, string> = { json: "application/json; charset=utf-8", sig: "text/plain; charset=utf-8", sh: "text/x-shellscript; charset=utf-8", ps1: "text/plain; charset=utf-8" };
export function connectorDownloadPlan(path: string): {
    key: string;
    type: string;
    cache: string;
} | null {
    const p = String(path || "").replace(/^\/+/, "");
    if (p === "latest.json")
        return { key: CONNECTOR_R2_PREFIX + p, type: TYPES.json, cache: "no-store" };
    if (p === "latest.json.sig")
        return { key: CONNECTOR_R2_PREFIX + p, type: TYPES.sig, cache: "no-store" };
    if (p === "install.sh" || p === "install.ps1")
        return { key: CONNECTOR_R2_PREFIX + p, type: TYPES[p.split(".")[1]], cache: "public, max-age=300" };
    if (ART_RE.test(p))
        return { key: CONNECTOR_R2_PREFIX + p, type: "application/octet-stream", cache: "public, max-age=31536000, immutable" };
    return null;
}
export async function connectorDownload(bucket: R2Bucket | undefined, path: string): Promise<Response> {
    const plan = connectorDownloadPlan(path);
    if (!plan || !bucket)
        return new Response("not found", { status: 404 });
    const obj = await bucket.get(plan.key);
    if (!obj)
        return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    const name = plan.key.split("/").pop() || "file";
    return new Response(obj.body, { headers: { "Content-Type": plan.type, "Cache-Control": plan.cache, "Access-Control-Allow-Origin": "*", "X-Content-Type-Options": "nosniff", ...(plan.type === "application/octet-stream" ? { "Content-Disposition": `attachment; filename="${name}"` } : {}) } });
}
const APEX_HOSTS = new Set(["aisupers.app", "www.aisupers.app"]);
const APEX_PATHS = new Set(["/connect/install.sh", "/connect/install.ps1", "/connect", "/connect.md"]);
export function connectorApexRedirect(env: any, url: string, method: string): string | null {
    if (method !== "GET" && method !== "HEAD")
        return null;
    let u: URL;
    try {
        u = new URL(url);
    }
    catch {
        return null;
    }
    if (!APEX_HOSTS.has(u.hostname.toLowerCase()) || !APEX_PATHS.has(u.pathname))
        return null;
    const host = String(env?.BOARD_HOST || "").toLowerCase();
    if (!/^[a-z0-9.-]+$/.test(host))
        return null;
    const lang = u.pathname === "/connect" ? String(u.searchParams.get("lang") || "") : "";
    return `https://${host}${u.pathname}${/^[a-z]{2}(-[a-z]{2,4})?$/i.test(lang) ? `?lang=${lang}` : ""}`;
}
