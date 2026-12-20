import { WIN_MORE } from "./winText.js";
import { createServer } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { qrSvg } from "./qr.js";
import { human } from "./uiText.js";
import { redact } from "./redact.js";
export const UI_PORT = 18742;
export function pairBase(raw) {
    const v = String(raw || "").trim();
    if (!v)
        return null;
    try {
        const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
        const local = u.hostname === "127.0.0.1" || u.hostname === "localhost";
        if (u.protocol !== "https:" && !(u.protocol === "http:" && local))
            return false;
        if (u.username || u.password)
            return false;
        return u.origin + u.pathname.replace(/\/+$/, "");
    }
    catch {
        return false;
    }
}
const PORT_TRIES = 10;
const same = (a, b) => { const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || "")); return x.length === y.length && timingSafeEqual(x, y); };
export async function startLocalUi({ dir, port = UI_PORT, status, doctor, pair, onPaired, actions = {}, settings = null, logs = null, toolsStatus = null, log = () => { }, lang = "zh", multi = null }) {
    const token = randomBytes(24).toString("base64url");
    const codes = new Map();
    const newCode = () => { const c = randomBytes(16).toString("hex"); for (const [k, v] of codes)
        if (v < Date.now())
            codes.delete(k); codes.set(c, Date.now() + 60000); return c; };
    const sessions = new Set();
    let pairing = null;
    async function startPairing(add = false, base = null) {
        if (pairing && !pairing.error && !pairing.done && pairing.expiresAt > Date.now() && !!pairing.add === add && (pairing.base || null) === base)
            return pairing;
        const P = add ? multi.addPairing(base) : pair;
        const s = await P.start();
        pairing = { user_code: String(s.user_code), uri: s.verification_uri_complete || s.verification_uri, expiresAt: Date.now() + (s.expires_in || 300) * 1000, add, base };
        const mine = pairing;
        P.poll(s).then(async (r) => { mine.done = true; mine.ws = r.ws_name || null; if (add)
            await multi.onPaired?.(r, P.base);
        else
            await onPaired?.(r); log(`paired from the window — workspace ${r.ws_name || r.ws_id || ""}${add ? " (added)" : ""}`); })
            .catch((e) => { mine.error = human(e, lang); });
        return pairing;
    }
    function withHelp(a) {
        if (a.health === "ok")
            return { ...a, help: null };
        const help = human(a.code || "unknown", lang);
        if (help.next?.action === "tools")
            help.next = { ...help.next, action: `tools:${a.program === "codex" ? "codex" : "claude-code"}` };
        return { ...a, help };
    }
    function view(st) {
        const ais = (st.ais || []).map(withHelp);
        let problem = null;
        if (!st.paired) {
            problem = human(pairing?.error?.code || "not_paired", lang);
            if (problem.next?.action === "retry")
                problem.next = { ...problem.next, action: "pair" };
        }
        else if (st.revoked)
            problem = human("revoked", lang);
        else if (st.platform && st.platform.ok === false)
            problem = human(st.platform.error ? { message: st.platform.error } : "offline", lang);
        else if (!st.running)
            problem = human("not_running", lang);
        const p = (!st.paired || pairing?.add) && pairing && !pairing.done && !pairing.error ? { code: pairing.user_code.replace(/(\d{4})(\d{4})/, "$1 $2"), qr: pairing.uri ? qrSvg(pairing.uri, { scale: 5 }) : null, expiresAt: pairing.expiresAt, add: !!pairing.add } : null;
        if (st.paired && pairing?.add && pairing.error)
            problem = pairing.error;
        return { ...st, ais, problem, pairing: p, justPaired: pairing?.done ? pairing.ws || true : null };
    }
    const server = createServer(async (req, res) => {
        const send = (code, body, type = "application/json; charset=utf-8") => { res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-frame-options": "DENY", "referrer-policy": "no-referrer" }); res.end(typeof body === "string" ? body : JSON.stringify(body)); };
        try {
            const u = new URL(req.url, "http://127.0.0.1");
            const host = String(req.headers.host || "").replace(/:\d+$/, "");
            if (host !== "127.0.0.1" && host !== "localhost")
                return send(403, { error: "forbidden" });
            const oc = u.searchParams.get("c");
            if (req.method === "GET" && u.pathname === "/" && oc) {
                const exp = codes.get(oc);
                codes.delete(oc);
                if (!exp || exp < Date.now())
                    return send(403, "This link was used or expired. Open the window again with: aisupers-connector open", "text/plain; charset=utf-8");
                const sid = randomBytes(24).toString("base64url");
                if (sessions.size > 50)
                    sessions.clear();
                sessions.add(sid);
                return send(200, PAGE(lang, sid), "text/html; charset=utf-8");
            }
            const h = String(req.headers["x-ui-token"] || ""), isMaster = same(h, token), bySession = !!h && sessions.has(h);
            if (req.method === "POST" && u.pathname === "/local/code" && isMaster)
                return send(200, { code: newCode() });
            if (!isMaster && !bySession)
                return send(403, "Open this window with: aisupers-connector open", "text/plain; charset=utf-8");
            if (req.method === "GET" && u.pathname === "/local/status")
                return send(200, view(await status()));
            if (req.method === "GET" && u.pathname === "/local/ai-status")
                return send(200, { ais: (await doctor()).map(withHelp) });
            if (req.method === "GET" && u.pathname === "/local/settings" && settings)
                return send(200, await settings.get());
            if (req.method === "GET" && u.pathname === "/local/logs" && logs)
                return send(200, { lines: (await logs(Math.max(1, Math.min(500, Number(u.searchParams.get("n")) || 200)))).map((l) => redact(String(l))) });
            if (req.method === "GET" && u.pathname === "/local/tools-status" && toolsStatus)
                return send(200, { tools: await toolsStatus() });
            if (req.method === "POST") {
                if (u.pathname === "/local/pair") {
                    const add = u.searchParams.get("add") === "1" && !!multi, base = add ? pairBase(u.searchParams.get("base")) : null;
                    if (base === false)
                        return send(400, { error: "bad_url" });
                    try {
                        await startPairing(add, base);
                    }
                    catch (e) {
                        pairing = { error: human(e, lang), add };
                    }
                    return send(200, view(await status()));
                }
                if (u.pathname === "/local/unpair" && multi) {
                    if (u.searchParams.get("confirm") !== "1")
                        return send(400, { error: "confirm" });
                    const id = String(u.searchParams.get("ws") || "");
                    if (!((await status()).workspaces || []).some((w) => w.id === id))
                        return send(404, { error: "not_found" });
                    try {
                        await multi.unpair(id);
                        return send(200, { ok: true });
                    }
                    catch (e) {
                        return send(200, { ok: false, msg: human(e, lang).msg });
                    }
                }
                if (u.pathname === "/local/autostart" && actions.autostart) {
                    try {
                        return send(200, { ok: true, msg: await actions.autostart() });
                    }
                    catch (e) {
                        return send(200, { ok: false, msg: String(e.message).slice(0, 300) });
                    }
                }
                if (u.pathname === "/local/retry" && actions.retry) {
                    actions.retry();
                    return send(200, { ok: true });
                }
                if (u.pathname === "/local/settings" && settings)
                    return send(200, await settings.set(u.searchParams.get("k"), u.searchParams.get("v")));
                if (u.pathname === "/local/diag" && actions.diag) {
                    try {
                        return send(200, { ok: true, ...(await actions.diag()) });
                    }
                    catch (e) {
                        return send(200, { ok: false, msg: String(e.message).slice(0, 300) });
                    }
                }
                if ((u.pathname === "/local/restart" || u.pathname === "/local/quit") && u.searchParams.get("confirm") !== "1")
                    return send(400, { error: "confirm" });
                if (u.pathname === "/local/restart" && actions.restart) {
                    send(200, { ok: true });
                    return setTimeout(() => actions.restart(), 300);
                }
                if (u.pathname === "/local/quit" && actions.quit) {
                    send(200, { ok: true });
                    return setTimeout(() => actions.quit(), 300);
                }
                if (u.pathname === "/local/tools" && actions.tools) {
                    const id = u.searchParams.get("id");
                    try {
                        return send(200, { ok: true, msg: await actions.tools(id) });
                    }
                    catch (e) {
                        return send(200, { ok: false, msg: String(e.message).slice(0, 300) });
                    }
                }
            }
            send(404, { error: "not_found" });
        }
        catch (e) {
            log(`window: ${e.message}`);
            send(500, { error: human(e, lang) });
        }
    });
    let bound = null;
    for (let p = port; p < port + PORT_TRIES && bound == null; p++) {
        bound = await new Promise((resolve) => {
            server.once("error", (e) => resolve(e.code === "EADDRINUSE" ? null : Promise.reject(e)));
            server.listen(p, "127.0.0.1", () => resolve(p));
        });
    }
    if (bound == null)
        throw Object.assign(new Error(`ports ${port}–${port + PORT_TRIES - 1} are all taken`), { code: "port_busy" });
    const url = `http://127.0.0.1:${bound}/`;
    try {
        writeFileSync(join(dir, "ui.json"), JSON.stringify({ port: bound, url, token, pid: process.pid }) + "\n", { mode: 0o600 });
    }
    catch { }
    let closed = false;
    const close = () => { if (closed)
        return; closed = true; try {
        server.close();
    }
    catch { } try {
        rmSync(join(dir, "ui.json"), { force: true });
    }
    catch { } };
    return { port: bound, url, token, openUrl: () => `${url}?c=${newCode()}`, close };
}
const PAGE = (lang, sid) => `<!doctype html><html lang="${lang.startsWith("zh") ? "zh" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AISupers Connector</title><style>
:root{--bg:#f6f7f9;--card:#fff;--fg:#14161a;--mute:#6b7280;--line:#e5e7eb;--ok:#16a34a;--warn:#d97706;--bad:#dc2626;--btn:#111827;--btnfg:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#171a21;--fg:#e8eaed;--mute:#9aa0a6;--line:#2a2f3a;--btn:#e8eaed;--btnfg:#111}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 -apple-system,system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
main{max-width:560px;margin:0 auto;padding:16px 16px 24px}h1{font-size:20px;margin:0 0 12px}
nav{display:flex;gap:6px;overflow-x:auto;margin-bottom:14px}nav button{margin:0;background:var(--card);color:var(--fg);border:1px solid var(--line);padding:7px 12px;font-size:14px;white-space:nowrap}nav button.on{background:var(--btn);color:var(--btnfg);border-color:var(--btn)}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:14px}
.code{font-size:34px;letter-spacing:4px;font-weight:700;text-align:center;margin:8px 0}.qr{display:flex;justify-content:center}.qr svg{width:220px;height:220px;border-radius:8px}
.mute{color:var(--mute);font-size:13px}.row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--line)}.row:first-child{border-top:0}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px}.ok{background:var(--ok)}.warn{background:var(--warn)}.bad{background:var(--bad)}
button{background:var(--btn);color:var(--btnfg);border:0;border-radius:10px;padding:10px 16px;font-size:15px;cursor:pointer;margin-top:10px}button.dan{background:var(--bad);color:#fff}
select,input{font:inherit;padding:6px 8px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg)}
pre{white-space:pre-wrap;word-break:break-all;font-size:12px;max-height:360px;overflow:auto;margin:0}
</style></head><body><main><h1 id="h"></h1><nav id="nav"></nav><div id="app"></div></main><script>
const ZH=${JSON.stringify(lang.startsWith("zh"))},TK=${JSON.stringify(sid)},H={headers:{"x-ui-token":TK}};
let L=ZH?{title:"AISupers 连接器",scan:"用超级 App 扫一扫，或在 App「电脑与连接器 → 添加电脑」输入：",valid:"5 分钟内有效",conn:"已连上",ws:"工作台",notconn:"正在连接…",ais:"这台电脑上的 AI",none:"还没有 AI 挂到这台电脑（在 App 里把 AI 分配到这台电脑）",ready:"可以干活",check:"重新检查",paired:"连上了！可以关掉这个窗口。",
 tabs:["首页","AI","装工具","设置","诊断"],ver:"版本",running:(k,n)=>k+" 个能干活 · 共 "+n+" 个",tools:"这台电脑上的工具",inst:"装",upg:"升级",st:{ok:"正常",missing:"没装",outdated:"版本旧",untested:"没测",not_needed:"用不到"},
 set:{autoUpdate:"自动更新",sleepGuard:"防睡眠（接电源时）",maxParallel:"同时最多几个 AI 干活",redactLogs:"日志去密码",platformUrl:"连接的服务器"},auto:"自动",on:"开",off:"关",locked:"不能改",unpaired:"已配对时不能改：要换服务器，先在 App 里断开，再重新配对",integ:"连接器少了 / 改了 %1 个文件，多半是杀毒软件隔离了：在杀毒软件里把「AISupers 连接器」加进信任（白名单），再重装一次连接器。",safe:"安全模式：连接器连续出错 %1 次，现在只保持连接、不跑 AI。查清原因后重启连接器就恢复。",srvWarn:"只填你自己的服务器：连上以后，那台服务器能让这台电脑上的 AI 干活、装工具、执行命令。别人让你改的不要改。",save:"保存",restartNeed:"改过的设置要重启连接器才生效",restart:"现在重启连接器",
 autostart:"开机自启",asOn:"已开",asOff:"没开",asBtn:"打开开机自启",diag:"诊断",doctor:"跑一次自检",mkdiag:"生成诊断包",logs:"最近的日志（已去掉密码）",quit:"退出连接器",
 quitQ:"退出后这台电脑上的 AI 都收不到消息了，确定吗？（下次开机会自己起来）",restartQ:"重启连接器？这几秒里 AI 收不到消息，窗口要重新打开。",bye:"连接器已退出。要再开：重新开机，或运行 aisupers-connector run",rs:"正在重启…几秒后用 aisupers-connector open 重新打开窗口",
 err:{locked:"这一项不能改",unpair_first:"已配对时不能换服务器",bad_value:"值不对",unknown_setting:"没有这一项"},installing:"正在安装，可能要几分钟…",working:"正在生成…",uploaded:"（已上传，技术支持能看到）",cancel:"取消"}
:{title:"AISupers Connector",scan:"Scan with the AISupers App, or enter this in App → Computers & connector → Add computer:",valid:"valid for 5 minutes",conn:"Connected",ws:"Workspace",notconn:"Connecting…",ais:"AIs on this computer",none:"No AI is assigned to this computer yet (assign one in the App)",ready:"Ready",check:"Check again",paired:"Connected! You can close this window.",
 tabs:["Home","AIs","Tools","Settings","Diagnose"],ver:"Version",running:(k,n)=>k+" ready · "+n+" in all",tools:"Tools on this computer",inst:"Install",upg:"Update",st:{ok:"OK",missing:"Missing",outdated:"Outdated",untested:"Not checked",not_needed:"Not needed"},
 set:{autoUpdate:"Automatic updates",sleepGuard:"Keep awake (on power)",maxParallel:"AIs working at the same time",redactLogs:"Mask passwords in logs",platformUrl:"Server"},auto:"Auto",on:"On",off:"Off",locked:"can't be changed",unpaired:"Can't change while paired: disconnect in the App, then pair again",integ:"%1 of the connector's files are missing or changed — most likely an antivirus quarantined them. Add \\"AISupers Connector\\" to your antivirus's trusted list, then reinstall the connector.",safe:"Safe mode: the connector went wrong %1 times in a row, so it only stays connected and runs no AI. Restart it once the cause is fixed.",srvWarn:"Only enter your own server: once connected, that server can make the AIs here work, install tools and run commands on this computer. Don't change it because someone asked you to.",save:"Save",restartNeed:"Changed settings take effect after the connector restarts",restart:"Restart the connector now",
 autostart:"Start at boot",asOn:"On",asOff:"Off",asBtn:"Turn on start at boot",diag:"Diagnose",doctor:"Run a self-check",mkdiag:"Make a diagnostics bundle",logs:"Recent log (passwords masked)",quit:"Quit the connector",
 quitQ:"After quitting, the AIs on this computer won't get any messages. Quit? (It starts again at the next boot.)",restartQ:"Restart the connector? AIs miss messages for a few seconds and this window has to be opened again.",bye:"The connector has quit. To start it again: restart the computer, or run aisupers-connector run",rs:"Restarting… open the window again in a few seconds with: aisupers-connector open",
 err:{locked:"This one can't be changed",unpair_first:"Can't switch servers while paired",bad_value:"Bad value",unknown_setting:"No such setting"},installing:"Installing — this can take a few minutes…",working:"Working…",uploaded:" (uploaded for support)",cancel:"Cancel"};
//  质检3：窗口七语 —— 中 / 英在上面，繁中 / 西 / 越 / 日 / 韩在 winText.js（WIN_MORE），按浏览器语言挑（和下面 M 同一个判法）；「N 个能干活」用 %1 / %2
{const LX=${JSON.stringify(WIN_MORE)},nl=(navigator.language||"en").toLowerCase(),k=/^zh-(hant|tw|hk|mo)/.test(nl)?"zh-hant":nl.slice(0,2),x=LX[k];
 if(x){Object.assign(L,x);const r=x.running;L.running=(a,b)=>String(r).replace("%1",a).replace("%2",b)}}
// #7318 A2 several workspaces: 7 languages, picked from the browser
const ML={zh:{srv:"这个工作台在哪个服务器",srvPh:"留空 = 官方（ai.aisupers.app）；自己的服务器填它的网址",go:"出码",bad:"网址不对：要以 https:// 开头",no:"取消",add:"再连一个工作台",addHint:"再连一个工作台：用那个工作台的超级 App 扫下面的码（已经连着的不受影响）",un:"断开",unQ:"断开「%1」？这台电脑上的 AI 就收不到这个工作台的消息了，别的工作台不受影响。",on:"在线",off:"正在连接…",rev:"已被主人断开",n:"%1 个工作台",plat:"平台"},
 "zh-hant":{srv:"這個工作台在哪個伺服器",srvPh:"留空 = 官方（ai.aisupers.app）；自己的伺服器填它的網址",go:"出碼",bad:"網址不對：要以 https:// 開頭",no:"取消",add:"再連一個工作台",addHint:"再連一個工作台：用那個工作台的超級 App 掃下面的碼（已經連著的不受影響）",un:"斷開",unQ:"斷開「%1」？這台電腦上的 AI 就收不到這個工作台的訊息了，別的工作台不受影響。",on:"在線",off:"正在連接…",rev:"已被主人斷開",n:"%1 個工作台",plat:"平台"},
 en:{srv:"Which server is this workspace on",srvPh:"Leave empty for the official one (ai.aisupers.app); for your own server, its address",go:"Get a code",bad:"That address doesn't look right: it must start with https://",no:"Cancel",add:"Connect another workspace",addHint:"Connect another workspace: scan this code with that workspace's AISupers App (the ones already connected stay as they are)",un:"Disconnect",unQ:"Disconnect “%1”? The AIs on this computer will stop getting that workspace's messages; the other workspaces are not affected.",on:"Online",off:"Connecting…",rev:"Disconnected by the owner",n:"%1 workspaces",plat:"Platform"},
 es:{srv:"En qué servidor está este espacio",srvPh:"Vacío = el oficial (ai.aisupers.app); para tu propio servidor, su dirección",go:"Obtener código",bad:"La dirección no es válida: debe empezar por https://",no:"Cancelar",add:"Conectar otro espacio",addHint:"Conectar otro espacio: escanea este código con la App AISupers de ese espacio (los ya conectados siguen igual)",un:"Desconectar",unQ:"¿Desconectar «%1»? Las IA de este equipo dejarán de recibir mensajes de ese espacio; los demás no cambian.",on:"En línea",off:"Conectando…",rev:"Desconectado por el propietario",n:"%1 espacios",plat:"Plataforma"},
 vi:{srv:"Không gian này ở máy chủ nào",srvPh:"Để trống = máy chủ chính thức (ai.aisupers.app); máy chủ riêng thì điền địa chỉ của nó",go:"Lấy mã",bad:"Địa chỉ không đúng: phải bắt đầu bằng https://",no:"Hủy",add:"Kết nối thêm một không gian",addHint:"Kết nối thêm một không gian: quét mã này bằng App AISupers của không gian đó (các không gian đã kết nối vẫn giữ nguyên)",un:"Ngắt kết nối",unQ:"Ngắt «%1»? AI trên máy này sẽ không nhận tin nhắn của không gian đó nữa; các không gian khác không bị ảnh hưởng.",on:"Trực tuyến",off:"Đang kết nối…",rev:"Chủ đã ngắt kết nối",n:"%1 không gian",plat:"Nền tảng"},
 ja:{srv:"このワークスペースのサーバー",srvPh:"空欄 = 公式（ai.aisupers.app）。自前のサーバーはそのアドレス",go:"コードを表示",bad:"アドレスが正しくありません：https:// で始めてください",no:"キャンセル",add:"もう一つワークスペースに接続",addHint:"もう一つワークスペースに接続：そのワークスペースの AISupers アプリでこのコードをスキャン（接続済みのものはそのまま）",un:"切断",unQ:"「%1」を切断しますか？このコンピュータの AI はそのワークスペースのメッセージを受け取らなくなります。ほかのワークスペースはそのままです。",on:"オンライン",off:"接続中…",rev:"オーナーが切断しました",n:"%1 個のワークスペース",plat:"プラットフォーム"},
 ko:{srv:"이 워크스페이스가 있는 서버",srvPh:"비워 두면 공식 서버(ai.aisupers.app), 자체 서버는 그 주소",go:"코드 받기",bad:"주소가 올바르지 않습니다: https:// 로 시작해야 합니다",no:"취소",add:"워크스페이스 하나 더 연결",addHint:"워크스페이스 하나 더 연결: 그 워크스페이스의 AISupers 앱으로 이 코드를 스캔하세요 (이미 연결된 곳은 그대로)",un:"연결 끊기",unQ:"‘%1’ 연결을 끊을까요? 이 컴퓨터의 AI가 그 워크스페이스의 메시지를 받지 않게 됩니다. 다른 워크스페이스는 그대로입니다.",on:"온라인",off:"연결 중…",rev:"소유자가 연결을 끊었습니다",n:"워크스페이스 %1개",plat:"플랫폼"}};
const NL=(navigator.language||"en").toLowerCase(),M=ML[/^zh-(hant|tw|hk|mo)/.test(NL)?"zh-hant":NL.slice(0,2)]||(ZH?ML.zh:ML.en);
document.getElementById("h").textContent=L.title;
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const post=(p,q)=>fetch(p+(q?"?"+q:""),{method:"POST",headers:{"x-ui-token":TK}}).then(r=>r.json());
const get=p=>fetch(p,H).then(r=>r.json());
let tab=0,note="",dirty=false,dead="",addForm=false;function alertBox(m){note=m||"";}
async function act(a){if(a==="pair")await post("/local/pair");else if(a==="addws"){addForm=true;note="";return draw()}else if(a==="addno"){addForm=false;return draw()}
 else if(a==="addgo"){const v=(document.getElementById("srv")||{}).value||"";const r=await post("/local/pair","add=1&base="+encodeURIComponent(v));if(r&&r.error==="bad_url"){alertBox(M.bad);return draw()}addForm=false}else if(a==="autostart"){const r=await post("/local/autostart");alertBox(r.msg)}else if(a==="retry")await post("/local/retry");else if(a.startsWith("tools")){alertBox(L.installing);draw();const r=await post("/local/tools","id="+encodeURIComponent(a.split(":")[1]||"node"));alertBox(r.msg)}
 else if(a==="diag"){alertBox(L.working);draw();const r=await post("/local/diag");alertBox(r.ok?(r.path||"")+(r.uploaded?L.uploaded:""):r.msg)}
 else if(a==="restart"||a==="quit"){if(!(await ask(a==="quit"?L.quitQ:L.restartQ,a==="quit"?L.quit:L.restart)))return;const r=await post("/local/"+a,"confirm=1");if(r.ok){dead=a==="quit"?L.bye:L.rs;return draw()}}
 load()}
// in-page confirm (not the browser dialog: headless checks and some shells dismiss it on their own)
function ask(q,ok){return new Promise(res=>{const w=document.createElement("div");w.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px";
 w.innerHTML='<div class="card" style="max-width:420px;margin:0"><div></div><div style="display:flex;gap:10px;justify-content:flex-end"><button data-x="0" style="background:var(--card);color:var(--fg);border:1px solid var(--line)">'+esc(L.cancel)+'</button><button class="dan" data-x="1"></button></div></div>';
 w.querySelector(".card div").textContent=q;w.querySelector('[data-x="1"]').textContent=ok;
 w.onclick=e=>{const x=e.target.dataset&&e.target.dataset.x;if(e.target===w||x!=null){w.remove();res(x==="1")}};document.body.appendChild(w)})}
function btn(n){return n?'<button data-a="'+esc(n.action)+'">'+esc(n.label)+"</button>":""}
let last={},extra={};
function home(s){let h="";if(s.integrity)h+='<div class="card" style="border-color:var(--bad)"><b>'+esc(L.integ.replace("%1",s.integrity.bad))+"</b></div>";if(s.safeMode)h+='<div class="card" style="border-color:var(--bad)"><b>'+esc(L.safe.replace("%1",s.safeMode.crashes))+"</b><br>"+btn({action:"restart",label:L.restart})+"</div>";if(s.justPaired)h+='<div class="card"><b>'+esc(L.paired)+"</b></div>";
 if(s.pairing){h+='<div class="card">'+(s.pairing.add?'<b>'+esc(M.addHint)+'</b><br>':'')+'<div class="mute">'+esc(L.scan)+'</div><div class="qr">'+(s.pairing.qr||"")+'</div><div class="code">'+esc(s.pairing.code)+'</div><div class="mute" style="text-align:center">'+esc(L.valid)+"</div></div>"}
 else if(s.problem)h+='<div class="card">'+esc(s.problem.msg)+"<br>"+btn(s.problem.next)+"</div>";
 if((s.workspaces||[]).length)return h+wsList(s);
 if(s.paired){const ok=(s.ais||[]).filter(a=>a.health==="ok").length;h+='<div class="card"><div class="row"><span>'+esc(L.ws)+"</span><b>"+esc(s.workspace||"")+'</b></div>'+(s.joined?'<div class="mute" style="padding:0 0 10px">'+esc(s.joined.split(String.fromCharCode(10))[ZH?0:1]||"")+"</div>":"")+'<div class="row"><span><span class="dot '+(s.connected?"ok":"warn")+'"></span>'+esc(s.connected?L.conn:L.notconn)+'</span></div><div class="row"><span>'+esc(L.ver)+"</span><span>"+esc(s.version||"")+'</span></div><div class="row"><span>'+esc(L.ais)+"</span><span>"+esc(L.running(ok,(s.ais||[]).length))+"</span></div></div>"}
 return h}
// #7318 A2 one card per connected workspace (name, platform, online, AIs) + disconnect each + connect another one
function wsList(s){let h=(s.workspaces.length>1?'<div class="mute" style="margin:0 0 8px">'+esc(M.n.replace("%1",s.workspaces.length))+" · "+esc(L.ver)+" "+esc(s.version||"")+"</div>":"");
 for(const w of s.workspaces){const ok=(w.ais||[]).filter(a=>a.health==="ok").length,st=w.revoked?["bad",M.rev]:w.connected?["ok",M.on]:["warn",M.off];
  h+='<div class="card"><div class="row"><b>'+esc(w.name)+'</b><span><span class="dot '+st[0]+'"></span>'+esc(st[1])+"</span></div>"+(w.platform?'<div class="row"><span>'+esc(M.plat)+'</span><span class="mute">'+esc(w.platform)+"</span></div>":"")
   +'<div class="row"><span>'+esc(L.ais)+"</span><span>"+esc(L.running(ok,(w.ais||[]).length))+"</span></div>"+'<button class="dan" data-u="'+esc(w.id)+'" data-n="'+esc(w.name)+'">'+esc(M.un)+"</button></div>"}
 if(addForm)return h+'<div class="card"><b>'+esc(M.add)+'</b><div class="mute" style="margin:8px 0 6px">'+esc(M.srv)+'</div><input id="srv" style="width:100%;box-sizing:border-box" placeholder="'+esc(M.srvPh)+'"><div style="display:flex;gap:10px">'+btn({action:"addgo",label:M.go})+' <button data-a="addno" style="background:var(--card);color:var(--fg);border:1px solid var(--line)">'+esc(M.no)+"</button></div></div>";
 return h+'<button data-a="addws">'+esc(M.add)+"</button>"}
function ais(s){let h='<div class="card"><b>'+esc(L.ais)+"</b>";if(!(s.ais||[]).length)h+='<div class="mute">'+esc(L.none)+"</div>";
 for(const a of s.ais||[])h+='<div class="row"><div><span class="dot '+(a.health==="ok"?"ok":"bad")+'"></span>'+esc(a.name||("AI "+a.ai))+' <span class="mute">'+esc(a.program||"")+(a.version?" v"+esc(a.version):"")+"</span>"+(a.help?'<div class="mute">'+esc(a.help.msg)+"</div>"+btn(a.help.next):"")+"</div><span>"+(a.health==="ok"?esc(L.ready):"")+"</span></div>";
 return h+'<button data-a="recheck">'+esc(L.check)+"</button></div>"}
function tools(){const t=extra.tools;if(!t)return'<div class="card mute">…</div>';let h='<div class="card"><b>'+esc(L.tools)+"</b>";
 for(const x of t)h+='<div class="row"><div>'+esc(x.name)+' <span class="mute">'+esc(L.st[x.status]||x.status)+(x.version?" v"+esc(x.version):"")+"</span></div>"+(x.status==="missing"||x.status==="outdated"?'<button data-a="tools:'+esc(x.id)+'">'+esc(x.status==="missing"?L.inst:L.upg)+"</button>":"")+"</div>";
 return h+"</div>"}
function sets(s){const g=extra.settings;if(!g)return'<div class="card mute">…</div>';let h='<div class="card"><div class="row"><span>'+esc(L.autostart)+"</span><span>"+esc(s.autostart&&s.autostart!=="none"?L.asOn:L.asOff)+"</span></div>"+(s.autostart&&s.autostart!=="none"?"":btn({action:"autostart",label:L.asBtn}))+"</div>";
 h+='<div class="card">';for(const x of g.settings){h+='<div class="row"><span>'+esc(L.set[x.key]||x.key)+"</span>";
  if(x.locked)h+='<span class="mute">'+esc(x.kind==="bool"?(x.value?L.on:L.off):(x.value??""))+" · "+esc(x.key==="platformUrl"?L.unpaired:L.locked)+"</span>";
  else if(x.kind==="bool")h+='<select data-k="'+x.key+'"><option value="on"'+(x.value?" selected":"")+">"+esc(L.on)+'</option><option value="off"'+(x.value?"":" selected")+">"+esc(L.off)+"</option></select>";
  else if(x.kind==="parallel"){h+='<select data-k="'+x.key+'"><option value="auto">'+esc(L.auto)+"</option>";for(let n=1;n<=16;n++)h+='<option value="'+n+'"'+(x.value===n?" selected":"")+">"+n+"</option>";h+="</select>"}
  else h+='<span><input data-k="'+x.key+'" value="'+esc(x.value||"")+'" size="22"></span>';
  if(x.key==="platformUrl"&&!x.locked)h+='</div><div class="mute" style="color:var(--bad)">'+esc(L.srvWarn);
  h+="</div>"}
 h+="</div>";if(dirty)h+='<div class="card">'+esc(L.restartNeed)+"<br>"+btn({action:"restart",label:L.restart})+"</div>";return h}
function diag(){let h='<div class="card"><b>'+esc(L.diag)+"</b><br>"+btn({action:"recheck",label:L.doctor})+" "+btn({action:"diag",label:L.mkdiag})+"</div>";
 h+='<div class="card"><b>'+esc(L.logs)+'</b><pre>'+esc((extra.logs||[]).join("\\n"))+"</pre></div>";
 return h+'<div class="card"><button class="dan" data-a="quit">'+esc(L.quit)+"</button></div>"}
function draw(){const n=document.getElementById("nav");n.innerHTML=L.tabs.map((t,i)=>'<button data-t="'+i+'"'+(i===tab?' class="on"':"")+">"+esc(t)+"</button>").join("");
 for(const b of n.querySelectorAll("button"))b.onclick=()=>{tab=Number(b.dataset.t);note="";draw();more()};
 const s=last;let h=dead?'<div class="card">'+esc(dead)+"</div>":"";if(!dead){if(note)h+='<div class="card mute">'+esc(note)+"</div>";h+=[home,ais,tools,sets,diag][tab](s)}
 document.getElementById("app").innerHTML=h;
 for(const b of document.querySelectorAll("#app button[data-u]"))b.onclick=async()=>{if(!(await ask(M.unQ.replace("%1",b.dataset.n),M.un)))return;const r=await post("/local/unpair","ws="+encodeURIComponent(b.dataset.u)+"&confirm=1");if(r&&r.ok===false)alertBox(r.msg);load()};
 for(const b of document.querySelectorAll("#app button[data-a]"))b.onclick=()=>b.dataset.a==="recheck"?fetch("/local/ai-status",H).then(load):act(b.dataset.a);
 for(const e of document.querySelectorAll("#app [data-k]"))e.onchange=async()=>{const r=await post("/local/settings","k="+encodeURIComponent(e.dataset.k)+"&v="+encodeURIComponent(e.value));if(r.error)alertBox(L.err[r.error]||r.error);else{dirty=dirty||!!r.needsRestart;note=""}await more();draw()}}
async function more(){try{if(tab===2)extra.tools=(await get("/local/tools-status")).tools;if(tab===3)extra.settings=await get("/local/settings");if(tab===4)extra.logs=(await get("/local/logs?n=200")).lines}catch{}draw()}
async function load(){if(dead)return;try{last=await get("/local/status");if(!document.querySelector("#app input:focus,#app select:focus"))draw()}catch{}}
load();setInterval(load,2500);
</script></body></html>`;
