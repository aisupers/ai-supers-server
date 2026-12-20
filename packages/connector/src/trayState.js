import { TRAY_MORE } from "./winText.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
export const TRAY_TEXT = {
    zh: { open: "打开连接器窗口", quit: "退出连接器", cancel: "取消", quitAsk: "退出后这台电脑上的 AI 都收不到消息了，确定吗？", quitDetail: "下次开机（登录）会自己起来。", closeTray: "关掉这个图标",
        ok: "已连上 · AI 都能干活", connecting: "正在连接…", unpaired: "还没配对：打开窗口扫码", aiBad: "有 AI 起不来：打开窗口看怎么办", revoked: "已被主人断开：要重新配对", down: "连接器没在运行（重新开机，或运行 aisupers-connector run）",
        revokedWs: "「%1」已被主人断开：打开窗口重新连接", aiBadWs: "「%1」有 AI 起不来：打开窗口看怎么办", connectingWs: "「%1」正在重新连接…", okMulti: "已连上 %1 个工作台 · AI 都能干活" },
    en: { open: "Open the connector window", quit: "Quit the connector", cancel: "Cancel", quitAsk: "After quitting, the AIs on this computer won't get any messages. Quit?", quitDetail: "It starts again at the next boot / login.", closeTray: "Hide this icon",
        ok: "Connected · every AI is ready", connecting: "Connecting…", unpaired: "Not paired yet: open the window and scan", aiBad: "An AI can't start: open the window to see what to do", revoked: "Disconnected by the owner: pair again", down: "The connector isn't running (restart the computer, or run aisupers-connector run)",
        revokedWs: "\"%1\" was disconnected by the owner: open the window to pair again", aiBadWs: "\"%1\" has an AI that can't start: open the window to see what to do", connectingWs: "\"%1\" is reconnecting…", okMulti: "Connected to %1 workspaces · every AI is ready" },
};
Object.assign(TRAY_TEXT, TRAY_MORE);
export const trayLang = (locale) => {
    const l = String(locale || "").toLowerCase();
    if (/^zh[-_](hant|tw|hk|mo)/.test(l))
        return "zh-hant";
    if (/^zh/.test(l))
        return "zh";
    return TRAY_TEXT[l.slice(0, 2)] ? l.slice(0, 2) : "en";
};
const aiIsBad = (ais) => (ais || []).some((a) => a.health && a.health !== "ok" && a.health !== "unknown");
export function trayView(st, lang = "zh") {
    const T = TRAY_TEXT[lang] || TRAY_TEXT.en;
    if (!st || st.running === false)
        return { color: "red", tip: T.down };
    const ws = Array.isArray(st.workspaces) ? st.workspaces : [];
    if (ws.length > 0) {
        const revokedWs = ws.find((w) => w.revoked);
        if (revokedWs)
            return { color: "red", tip: T.revokedWs.replace("%1", revokedWs.name || revokedWs.id) };
        const aiBadWs = ws.find((w) => aiIsBad(w.ais));
        if (aiBadWs)
            return { color: "red", tip: T.aiBadWs.replace("%1", aiBadWs.name || aiBadWs.id) };
        const connecting = ws.filter((w) => !w.connected);
        if (connecting.length > 0) {
            const sep = lang === "zh" ? "、" : ", ";
            const names = connecting.map((w) => w.name || w.id).join(sep);
            return { color: "yellow", tip: T.connectingWs.replace("%1", names) };
        }
        return { color: "green", tip: ws.length >= 2 ? T.okMulti.replace("%1", String(ws.length)) : T.ok };
    }
    if (st.revoked)
        return { color: "red", tip: T.revoked };
    if (!st.paired)
        return { color: "yellow", tip: T.unpaired };
    if (aiIsBad(st.ais))
        return { color: "red", tip: T.aiBad };
    if (!st.connected)
        return { color: "yellow", tip: T.connecting };
    return { color: "green", tip: T.ok };
}
const aliveDefault = (pid) => { try {
    process.kill(pid, 0);
    return true;
}
catch {
    return false;
} };
export function readUi(dir, { alive = aliveDefault } = {}) {
    try {
        const u = JSON.parse(readFileSync(join(dir, "ui.json"), "utf8"));
        const port = Number(u.port), pid = Number(u.pid);
        if (!(Number.isInteger(port) && port > 0 && port < 65536 && typeof u.token === "string" && u.token && Number.isInteger(pid) && pid > 0))
            return null;
        return alive(pid) ? { port, token: u.token } : null;
    }
    catch {
        return null;
    }
}
const RGB = { green: [22, 163, 74], yellow: [217, 119, 6], red: [220, 38, 38] };
export function dotBitmap(color, size = 16) {
    const [r, g, b] = RGB[color] || RGB.red, buf = Buffer.alloc(size * size * 4), c = (size - 1) / 2, rad = size * 0.36;
    for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
            const d = Math.hypot(x - c, y - c), a = Math.max(0, Math.min(1, rad + 0.5 - d)), i = (y * size + x) * 4;
            buf[i] = b;
            buf[i + 1] = g;
            buf[i + 2] = r;
            buf[i + 3] = Math.round(a * 255);
        }
    return buf;
}
