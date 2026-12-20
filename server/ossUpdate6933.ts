export type UpdAction = "status" | "check" | "auto" | "now";
export async function ossIsOwner(control: D1Database, who: {
    ws?: number | null;
    memberId?: number | null;
    id?: number | null;
} | null): Promise<boolean> {
    if (!who || !who.ws)
        return false;
    const sub: any = await control.prepare("SELECT v FROM oss_kv WHERE k = 'owner_sub'").first().catch(() => null);
    if (!sub?.v)
        return false;
    const acc: any = await control.prepare("SELECT workspace_id, member_id FROM board_accounts WHERE platform_open_id = ? ORDER BY created_at LIMIT 1").bind("oss:" + String(sub.v)).first().catch(() => null);
    const mid = Number(who.memberId ?? who.id);
    return !!acc && Number(acc.workspace_id) === Number(who.ws) && Number(acc.member_id) === mid;
}
export async function ossUpdaterCall(env: any, action: UpdAction, on?: boolean, f: typeof fetch = fetch): Promise<{
    status: number;
    body: any;
}> {
    const base = String(env?.OSS_UPDATER_URL || ""), token = String(env?.OSS_UPDATER_TOKEN || "");
    if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(base) || !token)
        return { status: 200, body: { unavailable: true } };
    const path = action === "status" ? "/status" : action === "check" ? "/check" : action === "auto" ? "/auto" : "/update";
    const r = await f(base + path, {
        method: action === "status" ? "GET" : "POST",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: action === "auto" ? JSON.stringify({ on: !!on }) : action === "status" ? undefined : "{}",
        signal: AbortSignal.timeout(60000),
    }).catch(() => null);
    if (!r)
        return { status: 502, body: { error: "updater_unreachable" } };
    return { status: r.status === 202 ? 202 : r.ok ? 200 : 502, body: await r.json().catch(() => ({})) };
}
export async function ossPubReleaseResponse(bucket: R2Bucket | undefined, ver: string, file: string): Promise<Response | null> {
    const key = ossPubReleaseKey(ver, file);
    if (!key)
        return null;
    if (!bucket)
        return new Response(JSON.stringify({ error: "Unavailable" }), { status: 503, headers: { "content-type": "application/json" } });
    const obj = await bucket.get(key);
    if (!obj)
        return null;
    return new Response(obj.body, { headers: {
            "content-type": file.endsWith(".tar.gz") ? "application/gzip" : file.endsWith(".sig") ? "text/plain; charset=utf-8" : "application/json; charset=utf-8",
            "cache-control": ver === "latest" ? "no-store" : "public, max-age=300",
            "x-content-type-options": "nosniff",
            "access-control-allow-origin": "*",
        } });
}
export function ossPubReleaseKey(ver: string, file: string): string | null {
    if (ver === "latest")
        return file === "manifest.json" ? "pub/latest/manifest.json" : null;
    const m = /^v(\d{1,4}\.\d{1,4}\.\d{1,6})$/.exec(ver);
    if (!m)
        return null;
    return ["manifest.json", "files.json", `oss-${m[1]}.tar.gz`, `oss-${m[1]}.tar.gz.sig`].includes(file) ? `pub/${ver}/${file}` : null;
}
