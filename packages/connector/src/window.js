import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readDeviceKey, readConfig } from "./paths.js";
import { readJoined, joinedLine } from "./joined.js";
import { VERSION } from "./api.js";
export function wantWindow({ platform = process.platform, env = process.env, docker = existsSync("/.dockerenv") } = {}) {
    if (env.AISUPERS_NO_WINDOW === "1" || docker || env.AISUPERS_STAY_UP === "1")
        return false;
    return platform !== "linux" || !!(env.DISPLAY || env.WAYLAND_DISPLAY);
}
const aisFrom = (me, health) => (me?.ais || []).map((ai) => {
    const h = health.get(Number(ai.ai_id)) || {};
    return { ai: Number(ai.ai_id), name: ai.name || null, program: ai.program, health: h.health || "unknown", code: h.code || null, msg: h.msg || null, version: h.program_ver || null };
});
export function windowStatusFrom(c) {
    const s = c.state;
    return {
        paired: true, running: true, revoked: !!s.revoked, version: VERSION, safeMode: s.safeMode ? { crashes: s.safeMode.crashes } : null, integrity: s.integrity?.ok === false ? { bad: s.integrity.bad } : null,
        connected: !!s.link?.online,
        workspace: s.me?.ws_name || (s.me?.ws_id != null ? `#${s.me.ws_id}` : null),
        owner: s.joined?.owner || null, joined: s.joined ? joinedLine(s.joined) : null,
        platform: s.platform || null, autostart: s.autostart,
        ais: aisFrom(s.me, s.health),
    };
}
export function windowStatusFromFiles(dir, { alive = (pid) => { try {
    process.kill(pid, 0);
    return true;
}
catch {
    return false;
} } } = {}) {
    let st = null;
    try {
        st = JSON.parse(readFileSync(join(dir, "state.json"), "utf8"));
    }
    catch { }
    const running = !!(st?.pid && !st.stopped && alive(st.pid));
    return {
        paired: !!readDeviceKey(dir), running, revoked: !!st?.revoked, version: VERSION,
        connected: running && !!st?.connected, workspace: st?.workspace || readJoined(dir)?.ws_name || null, platform: st?.platform || null, autostart: st?.autostart || "none",
        ...(() => { const j = readDeviceKey(dir) ? readJoined(dir) : null; return { owner: j?.owner || null, joined: j ? joinedLine(j) : null }; })(),
        ais: (st?.ais || []).map((a) => ({ ai: a.ai, name: a.name, program: a.program, health: a.health, code: null, msg: a.msg })),
    };
}
export function windowStatusMulti(host, { fromFiles = windowStatusFromFiles, fromConnector = windowStatusFrom } = {}) {
    const rows = (host?.list?.() || []).map(({ id, dir, c }) => {
        const s = c ? fromConnector(c) : fromFiles(dir);
        let platform = null;
        try {
            platform = new URL(readConfig(dir).platformUrl).host;
        }
        catch { }
        return {
            id: String(id), name: s.workspace || String(id), platform, owner: s.owner || null, joined: s.joined || null,
            connected: !!s.connected, revoked: !!s.revoked, running: s.running !== false,
            platformErr: s.platform && s.platform.ok === false ? String(s.platform.error || "offline") : null,
            ais: s.ais || [], _s: s,
        };
    });
    if (!rows.length)
        return { paired: false, running: true, revoked: false, version: VERSION, connected: false, workspace: null, ais: [], workspaces: [] };
    const first = rows[0]._s;
    return { ...first, paired: true, workspaces: rows.map(({ _s, ...w }) => w) };
}
export function multiUiOptions(host) {
    return {
        status: async () => windowStatusMulti(host),
        multi: { addPairing: (base) => host.addPairing(base ? { base } : {}), onPaired: (r, base) => host.onPaired(r, base), unpair: (id) => host.unpair(id) },
    };
}
export function openBrowser(url, { platform = process.platform, exec = execFile } = {}) {
    if (process.env.AISUPERS_NO_BROWSER === "1")
        return Promise.resolve(false);
    const [bin, args] = platform === "darwin" ? ["open", [url]] : platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
    return new Promise((resolve) => exec(bin, args, { windowsHide: true }, (err) => resolve(!err)));
}
