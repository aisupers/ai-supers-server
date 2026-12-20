const T = {
    offline: {
        zh: ["连不上网络，或者平台暂时打不开。检查一下网络，连上后会自动重试。", "现在重试", "retry"],
        en: ["Can't reach the internet or the platform right now. Check the network — it retries by itself once you're back online.", "Try again now", "retry"],
    },
    tls: {
        zh: ["这台电脑和平台之间的安全连接建不起来（常见原因：电脑时间不对，或公司网络拦了）。先把电脑时间调准再试。", "现在重试", "retry"],
        en: ["A secure connection to the platform couldn't be made (usually the computer's clock is wrong, or a company network blocks it). Fix the clock and try again.", "Try again now", "retry"],
    },
    not_paired: {
        zh: ["这台电脑还没连到你的工作台。点下面的按钮，用超级 App 扫一下出现的二维码。", "连接到我的工作台", "pair"],
        en: ["This computer isn't connected to your workspace yet. Press the button and scan the code with the AISupers App.", "Connect to my workspace", "pair"],
    },
    pair_expired: {
        zh: ["二维码过期了（5 分钟有效）。再点一次生成新的。", "重新生成", "pair"],
        en: ["The code expired (it lasts 5 minutes). Make a new one.", "New code", "pair"],
    },
    pair_denied: {
        zh: ["手机上点了「拒绝」，这台电脑没有连上。要连的话再来一次。", "再试一次", "pair"],
        en: ["It was declined on the phone, so this computer isn't connected. Try again if you meant to connect it.", "Try again", "pair"],
    },
    revoked: {
        zh: ["工作台的主人把这台电脑断开了。要再用，重新连接一次。", "重新连接", "pair"],
        en: ["The workspace owner disconnected this computer. Connect it again to keep using it.", "Connect again", "pair"],
    },
    no_runtime: {
        zh: ["这台电脑还没装运行环境（Node.js）。点这里一键装官方版。", "一键安装", "tools"],
        en: ["This computer doesn't have the runtime (Node.js) yet. Install the official one with one click.", "Install", "tools"],
    },
    no_program: {
        zh: ["这个 AI 要用的程序还没装。点这里一键装（官方版本）。", "一键安装", "tools"],
        en: ["The program this AI needs isn't installed. Install the official version with one click.", "Install", "tools"],
    },
    not_logged_in: {
        zh: ["这个 AI 的程序装好了，但还没登录你的账号。在这台电脑上打开它，按提示在浏览器里登录一次就行。", null, null],
        en: ["The program is installed but not signed in to your account. Open it on this computer and sign in once in the browser.", null, null],
    },
    key_missing: {
        zh: ["这个 AI 的成员钥匙还没到这台电脑。等一会儿会自动下发，或在 App 里把这个 AI 重新挂到这台电脑。", null, null],
        en: ["This AI's member key hasn't reached this computer yet. It arrives by itself shortly, or re-assign the AI to this computer in the App.", null, null],
    },
    folder_unwritable: {
        zh: ["这个 AI 的文件夹写不进去（权限不够或磁盘满了）。腾点空间或换个有权限的账号运行。", null, null],
        en: ["The AI's folder can't be written (no permission, or the disk is full). Free up space or run it as a user who can write there.", null, null],
    },
    not_running: {
        zh: ["连接器现在没在后台运行。打开「开机自动运行」，以后重启电脑它也会自己起来。", "开机自动运行", "autostart"],
        en: ["The connector isn't running in the background. Turn on \"start with the computer\" so it comes back after every restart.", "Start with the computer", "autostart"],
    },
    port_busy: {
        zh: ["窗口要用的本机端口被别的程序占了，已经自动换了一个；如果还打不开，重启一下电脑。", null, null],
        en: ["The local port for this window was taken by another program; another one was picked. If it still doesn't open, restart the computer.", null, null],
    },
    unknown: {
        zh: ["出了点问题，已经记进日志。可以先重试；还不行就在 App 里给技术支持发一份诊断包。", "现在重试", "retry"],
        en: ["Something went wrong and was written to the log. Try again; if it keeps happening, send a diagnostics bundle to support from the App.", "Try again now", "retry"],
    },
};
export const UI_CODES = Object.keys(T);
export function codeOf(e) {
    if (!e)
        return "unknown";
    if (typeof e === "string")
        return T[e] ? e : "unknown";
    if (e.revoked)
        return "revoked";
    if (e.code === "access_denied")
        return "pair_denied";
    if (e.code === "expired_token")
        return "pair_expired";
    if (e.code && T[e.code])
        return e.code;
    const m = String(e.message || e);
    if (/expired_token|expired/i.test(m))
        return "pair_expired";
    if (/access_denied|denied/i.test(m))
        return "pair_denied";
    if (/certificate|CERT_|SSL|TLS/i.test(m))
        return "tls";
    if (/can't reach|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|fetch failed|network/i.test(m))
        return "offline";
    if (/EADDRINUSE/.test(m))
        return "port_busy";
    return "unknown";
}
export function human(e, lang = "zh") {
    const code = codeOf(e), row = T[code][String(lang).startsWith("zh") ? "zh" : "en"];
    return { code, msg: row[0], next: row[1] ? { label: row[1], action: row[2] } : null };
}
