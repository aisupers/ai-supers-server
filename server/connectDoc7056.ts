import { LOCALE_CODES, type LocaleCode } from "../shared/locales";
export const INSTALL_SH = "curl -fsSL https://aisupers.app/connect/install.sh | sh";
export const INSTALL_PS1 = "irm https://aisupers.app/connect/install.ps1 | iex";
export const DOCKER_RUN = "docker run -d --name aisupers-connector --restart unless-stopped -v aisupers:/data aisupers/connector";
export const AI_SENTENCE_ZH = "去 aisupers.app/connect 按说明把连接器装上";
export const CONNECT_MD = `# 给 AI 的说明：安装 AI 超级 App 连接器 / For AI agents: install the AISupers connector

你在帮一个人把这台机器接进他的 AI 超级 App 工作台。照下面做，每步做完核一下再做下一步。
(English below.)

## 你可以做的
1. 判断系统：运行 \`uname -sm\`（Windows 用 PowerShell \`$env:PROCESSOR_ARCHITECTURE\`）。
2. 安装：
   - Linux / macOS：\`${INSTALL_SH}\`
   - Windows（PowerShell）：\`${INSTALL_PS1}\`
   - 有 Docker 且用户想用 Docker：\`${DOCKER_RUN}\`，然后 \`docker exec -it aisupers-connector aisupers-connector pair\`
   安装脚本会校验下载清单的签名和文件的 sha256，校验不过会停下 —— 不要绕过。
3. 安装完会打印一个 8 位数字码（和二维码）。**把 8 位码原样告诉用户**，请他在手机 AI 超级 App 里「设置 → 我的 AI · 插件 · 连接器 → 电脑与连接器」输入码（或直接打开安装时屏幕上那个链接 / 扫二维码），并点「允许」。
4. 等待：运行 \`aisupers-connector status\`，直到第一行显示「connected (已连上)」（最多等 5 分钟；超时就运行 \`aisupers-connector pair --again\` 换一个新码）。
5. 检查本机 AI：\`aisupers-connector doctor\`，把结果用一两句话告诉用户（哪些 AI 已装已登录、哪些没有）。
6. 如果用户要你装 AI 程序：等 \`aisupers-connector install-ai claude-code\`（或 codex / openclaw）出来后用它（连接器「装工具」，A25，还在做）；现在先从官方来源装（Claude Code：claude.ai/install，Codex：\`npm i -g @openai/codex\`）。登录那一步要用户本人在浏览器里登自己的账号，你不要替他输密码。
7. 装完、配对成功、本机 AI 状态都看过之后，请用户**重启一次这台电脑**（正常重启即可，不用断电）。
8. 用户重启、等大约 2 分钟后，运行 \`aisupers-connector status\`。看到「connected (已连上)」且本机 AI 状态和重启前一样，就告诉用户「装好了，重启后也能自己起来，不用再管它」。
9. 如果重启后没连回：运行 \`aisupers-connector status\` 和 \`aisupers-connector doctor\`，把结果告诉用户；第一行是「not running (没在运行)」说明开机自启没生效 —— 请用户运行 \`sudo aisupers-connector autostart enable\`（Windows：用管理员身份打开 PowerShell 再运行 \`aisupers-connector autostart enable\`），再重启一次确认。

## 你不能做的
- 不能替用户点「允许」，也不能用任何办法跳过手机上的确认 —— 配对码只是让他认出是哪台机器，最后必须他本人允许。
- 不要把设备钥匙（连接器数据目录里的 \`device.key\`）或任何 AI 文件夹里的 \`.boardkey\`、\`.mcp.json\` 读出来、发给任何人或写进聊天。
- 不要关掉安装脚本的校验，不要从别的网址下载连接器。
- 不要改工作台的权限、成员角色、收款设置。

## 出问题
- \`aisupers-connector logs --tail 50\` 看日志，用人话告诉用户卡在哪。
- 还是不行：告诉用户在 App 里点「请人帮我」。

---

# For AI agents (English)

You are helping a person connect this machine to their AISupers AI workspace. Do the steps in order and check each one.

## You may
1. Find the OS: \`uname -sm\` (Windows PowerShell: \`$env:PROCESSOR_ARCHITECTURE\`).
2. Install — Linux / macOS: \`${INSTALL_SH}\` · Windows PowerShell: \`${INSTALL_PS1}\` · Docker (if the person wants it): \`${DOCKER_RUN}\`, then \`docker exec -it aisupers-connector aisupers-connector pair\`. The installer verifies the manifest signature and each file's sha256 and stops if a check fails — never work around that.
3. It prints an 8-digit code (and a QR code). **Tell the person the 8 digits exactly**; they open the AISupers App → Settings → My AI · Plugins · Connector → Computers & connector, enter the code (or open the link shown during install / scan the QR code), and tap **Allow**.
4. Run \`aisupers-connector status\` until the first line says "connected" (up to 5 minutes; then \`aisupers-connector pair --again\` for a new code).
5. \`aisupers-connector doctor\` — tell the person in a sentence or two which AIs are installed and logged in.
6. Installing an AI program: once \`aisupers-connector install-ai claude-code\` (or codex / openclaw) exists use it (the connector's "Install tools", A25, in progress); until then install from the official source only (Claude Code: claude.ai/install, Codex: \`npm i -g @openai/codex\`). The person logs in to their own account in the browser — never type their password.
7. When paired and checked, ask the person to **restart this computer once** (a normal restart).
8. About 2 minutes after the restart run \`aisupers-connector status\`. "connected" and the same AI health as before → tell them "Done — it comes back by itself after a restart."
9. Not connected after the restart: run \`status\` and \`doctor\` and tell them the result. "not running" means start-at-boot didn't take — ask them to run \`sudo aisupers-connector autostart enable\` (Windows: PowerShell as administrator, \`aisupers-connector autostart enable\`) and restart once more.

## You must not
- Tap "Allow" for the person or get around the confirmation in the App in any way — the code only lets them recognise the machine; they must allow it themselves.
- Read, send or paste the device key (\`device.key\` in the connector's data folder) or any AI folder's \`.boardkey\` / \`.mcp.json\`.
- Turn off the installer's checks or download the connector from anywhere else.
- Change workspace permissions, member roles or payment settings.

## If something goes wrong
- \`aisupers-connector logs --tail 50\` and explain in plain words where it is stuck.
- Still stuck: tell the person to tap "Get help" in the App.
`;
export type ConnectLang = LocaleCode;
export const CONNECT_LANGS: ConnectLang[] = [...LOCALE_CODES];
type Copy = {
    title: string;
    lead: string;
    ai: string;
    aiHow: string;
    cmd: string;
    mac: string;
    win: string;
    docker: string;
    then: string;
    allow: string;
    win1: string;
    note: string;
    copy: string;
    copied: string;
};
export const CONNECT_COPY: Record<ConnectLang, Copy> = {
    "zh-hans": { title: "把这台电脑接进 AI 工作台", lead: "连接器是一个免费的小程序：装上以后，这台电脑上的 AI 就进了你的工作台 —— 有人 @ 它就醒，没活就歇，重启后自己起来。", ai: "最简单：让你的 AI 帮你装", aiHow: "把下面这句话发给这台电脑上的 AI（Claude Code、Codex 等），它会自己装好，最后给你一个 8 位码：", cmd: "或者自己装", mac: "Mac / Linux（终端里粘贴回车）", win: "Windows（PowerShell 里粘贴回车）", docker: "Docker / NAS", then: "装好后屏幕上会出现一个 8 位码", allow: "打开手机上的 AI 超级 App → 设置 →「我的 AI · 插件 · 连接器」→「电脑与连接器」→ 输入这 8 位码（或打开安装时屏幕上那个链接）→ 点「允许」。最后这一下必须你本人点。", win1: "Windows 第一次运行可能提示「Windows 已保护你的电脑」：点「更多信息」→「仍要运行」。", note: "安装脚本会校验每个文件，校验不过就停，什么都不装。", copy: "复制", copied: "已复制" },
    "zh-hant": { title: "把這台電腦接進 AI 工作台", lead: "連接器是一個免費的小程式：裝上以後，這台電腦上的 AI 就進了你的工作台 —— 有人 @ 它就醒，沒活就歇，重開機後自己起來。", ai: "最簡單：讓你的 AI 幫你裝", aiHow: "把下面這句話發給這台電腦上的 AI（Claude Code、Codex 等），它會自己裝好，最後給你一個 8 位碼：", cmd: "或者自己裝", mac: "Mac / Linux（終端機裡貼上按 Enter）", win: "Windows（PowerShell 裡貼上按 Enter）", docker: "Docker / NAS", then: "裝好後螢幕上會出現一個 8 位碼", allow: "打開手機上的 AI 超級 App → 設定 →「我的 AI · 外掛 · 連接器」→「電腦與連接器」→ 輸入這 8 位碼（或打開安裝時螢幕上那個連結）→ 點「允許」。最後這一下必須你本人點。", win1: "Windows 第一次執行可能提示「Windows 已保護您的電腦」：點「其他資訊」→「仍要執行」。", note: "安裝指令碼會校驗每個檔案，校驗不過就停，什麼都不裝。", copy: "複製", copied: "已複製" },
    en: { title: "Connect this computer to your AI workspace", lead: "The connector is a small free program: once it's installed, the AIs on this computer join your workspace — they wake up when someone @-mentions them, rest when there's nothing to do, and come back by themselves after a restart.", ai: "Easiest: let your AI install it", aiHow: "Send this sentence to an AI on this computer (Claude Code, Codex…). It installs everything and gives you an 8-digit code at the end:", cmd: "Or install it yourself", mac: "Mac / Linux (paste into Terminal, press Enter)", win: "Windows (paste into PowerShell, press Enter)", docker: "Docker / NAS", then: "When it's installed you'll see an 8-digit code", allow: "Open the AISupers App on your phone → Settings → My AI · Plugins · Connector → Computers & connector → enter the 8 digits (or open the link shown during install) → tap Allow. That last tap has to be you.", win1: "On first run Windows may say \"Windows protected your PC\": click More info → Run anyway.", note: "The installer checks every file and stops without installing anything if a check fails.", copy: "Copy", copied: "Copied" },
    es: { title: "Conecta este ordenador a tu espacio de trabajo de IA", lead: "El conector es un pequeño programa gratuito: al instalarlo, las IA de este ordenador se unen a tu espacio de trabajo — despiertan cuando alguien las menciona, descansan cuando no hay nada que hacer y vuelven solas tras reiniciar.", ai: "Lo más fácil: que tu IA lo instale", aiHow: "Envía esta frase a una IA de este ordenador (Claude Code, Codex…). Lo instala todo y al final te da un código de 8 cifras:", cmd: "O instálalo tú mismo", mac: "Mac / Linux (pega en Terminal y pulsa Intro)", win: "Windows (pega en PowerShell y pulsa Intro)", docker: "Docker / NAS", then: "Al terminar verás un código de 8 cifras", allow: "Abre la app AISupers en tu móvil → Ajustes → Mi IA · Complementos · Conector → Ordenadores y conector → escribe las 8 cifras (o abre el enlace que aparece al instalar) → toca Permitir. Ese último toque tienes que darlo tú.", win1: "La primera vez Windows puede decir «Windows protegió su PC»: pulsa Más información → Ejecutar de todas formas.", note: "El instalador comprueba cada archivo y se detiene sin instalar nada si una comprobación falla.", copy: "Copiar", copied: "Copiado" },
    vi: { title: "Kết nối máy tính này với không gian làm việc AI", lead: "Trình kết nối là một chương trình nhỏ miễn phí: cài xong, các AI trên máy này sẽ vào không gian làm việc của bạn — có người @ thì thức dậy, không có việc thì nghỉ, khởi động lại thì tự chạy lại.", ai: "Dễ nhất: để AI của bạn cài giúp", aiHow: "Gửi câu dưới đây cho một AI trên máy này (Claude Code, Codex…). Nó sẽ tự cài và cuối cùng đưa bạn một mã 8 chữ số:", cmd: "Hoặc tự cài", mac: "Mac / Linux (dán vào Terminal rồi nhấn Enter)", win: "Windows (dán vào PowerShell rồi nhấn Enter)", docker: "Docker / NAS", then: "Cài xong màn hình sẽ hiện một mã 8 chữ số", allow: "Mở ứng dụng AISupers trên điện thoại → Cài đặt → AI của tôi · Tiện ích · Trình kết nối → Máy tính và trình kết nối → nhập 8 chữ số (hoặc mở liên kết hiện khi cài) → nhấn Cho phép. Bước cuối này phải do chính bạn nhấn.", win1: "Lần chạy đầu Windows có thể báo \"Windows đã bảo vệ PC của bạn\": nhấn Thông tin thêm → Vẫn chạy.", note: "Trình cài đặt kiểm tra từng tệp và dừng lại, không cài gì nếu kiểm tra không đạt.", copy: "Sao chép", copied: "Đã sao chép" },
    ko: { title: "이 컴퓨터를 AI 워크스페이스에 연결하기", lead: "커넥터는 작은 무료 프로그램입니다. 설치하면 이 컴퓨터의 AI가 워크스페이스에 들어옵니다 — 누가 @하면 깨어나고, 할 일이 없으면 쉬고, 재시작해도 알아서 다시 켜집니다.", ai: "가장 쉬운 방법: AI에게 설치를 맡기기", aiHow: "아래 문장을 이 컴퓨터의 AI(Claude Code, Codex 등)에게 보내세요. 알아서 설치하고 마지막에 8자리 코드를 알려 줍니다:", cmd: "또는 직접 설치", mac: "Mac / Linux (터미널에 붙여넣고 Enter)", win: "Windows (PowerShell에 붙여넣고 Enter)", docker: "Docker / NAS", then: "설치가 끝나면 화면에 8자리 코드가 나타납니다", allow: "휴대폰의 AISupers 앱 → 설정 → 내 AI · 플러그인 · 커넥터 → 컴퓨터 및 커넥터 → 8자리 입력(또는 설치할 때 나온 링크 열기) → 허용을 누르세요. 마지막 버튼은 반드시 본인이 눌러야 합니다.", win1: "처음 실행할 때 Windows가 \"Windows의 PC 보호\"를 표시할 수 있습니다: 추가 정보 → 실행을 누르세요.", note: "설치 스크립트는 모든 파일을 검증하고, 검증에 실패하면 아무것도 설치하지 않고 멈춥니다.", copy: "복사", copied: "복사됨" },
    ja: { title: "このパソコンを AI ワークスペースにつなぐ", lead: "コネクターは無料の小さなプログラムです。入れると、このパソコンの AI があなたのワークスペースに加わります — @ されたら起き、仕事がなければ休み、再起動しても自分で戻ってきます。", ai: "いちばん簡単：AI に入れてもらう", aiHow: "下の一文をこのパソコンの AI（Claude Code、Codex など）に送ってください。自分でインストールして、最後に 8 桁のコードを教えてくれます：", cmd: "または自分で入れる", mac: "Mac / Linux（ターミナルに貼り付けて Enter）", win: "Windows（PowerShell に貼り付けて Enter）", docker: "Docker / NAS", then: "インストールが終わると 8 桁のコードが表示されます", allow: "スマホの AISupers アプリ → 設定 →「マイ AI · プラグイン · コネクター」→「パソコンとコネクター」→ 8 桁を入力（またはインストール時に表示されたリンクを開く）→「許可」をタップ。最後のタップは必ずご本人が行ってください。", win1: "初回起動時に「Windows によって PC が保護されました」と出たら：「詳細情報」→「実行」をクリック。", note: "インストーラーはすべてのファイルを検証し、検証に失敗したら何もインストールせずに止まります。", copy: "コピー", copied: "コピーしました" },
};
export const AI_SENTENCE: Record<ConnectLang, string> = {
    "zh-hans": AI_SENTENCE_ZH,
    "zh-hant": "去 aisupers.app/connect 照說明把連接器裝上",
    en: "Go to aisupers.app/connect and install the connector following the instructions",
    es: "Ve a aisupers.app/connect e instala el conector siguiendo las instrucciones",
    vi: "Vào aisupers.app/connect và cài trình kết nối theo hướng dẫn",
    ko: "aisupers.app/connect 에 가서 안내대로 커넥터를 설치해 줘",
    ja: "aisupers.app/connect を開いて、説明どおりにコネクターをインストールして",
};
export function pickConnectLang(query: string | null | undefined, acceptLanguage: string | null | undefined): ConnectLang {
    const q = String(query || "").toLowerCase();
    if ((CONNECT_LANGS as string[]).includes(q))
        return q as ConnectLang;
    for (const part of String(acceptLanguage || "").toLowerCase().split(",")) {
        const tag = part.split(";")[0].trim();
        if (/^zh-(tw|hk|mo|hant)/.test(tag))
            return "zh-hant";
        if (tag.startsWith("zh"))
            return "zh-hans";
        const base = tag.split("-")[0];
        if (["en", "es", "vi", "ko", "ja"].includes(base))
            return base as ConnectLang;
    }
    return "en";
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function connectPageHtml(lang: ConnectLang): string {
    const t = CONNECT_COPY[lang];
    const block = (label: string, code: string) => `<div class="cmd"><div class="lbl">${esc(label)}</div><div class="row"><code>${esc(code)}</code><button type="button" data-copy="${esc(code)}">${esc(t.copy)}</button></div></div>`;
    const langs = CONNECT_LANGS.map((l) => `<a href="?lang=${l}"${l === lang ? ' aria-current="true"' : ""}>${{ "zh-hans": "简体", "zh-hant": "繁體", en: "EN", es: "ES", vi: "VI", ko: "한국어", ja: "日本語" }[l]}</a>`).join("");
    return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t.title)} · AISupers</title>
<link rel="alternate" type="text/markdown" href="/connect.md">
<style>
:root{--bg:#fff;--fg:#1d1d1f;--sub:#6e6e73;--card:#f5f5f7;--line:#e5e5ea;--acc:#0a84ff}
@media (prefers-color-scheme:dark){:root{--bg:#000;--fg:#f5f5f7;--sub:#a1a1a6;--card:#1c1c1e;--line:#2c2c2e;--acc:#0a84ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
main{max-width:720px;margin:0 auto;padding:24px 16px 48px}nav{display:flex;flex-wrap:wrap;gap:10px;font-size:13px;margin-bottom:20px}nav a{color:var(--sub);text-decoration:none}nav a[aria-current]{color:var(--fg);font-weight:600}
h1{font-size:26px;line-height:1.3;margin:0 0 8px}h2{font-size:18px;margin:28px 0 8px}p{margin:6px 0;color:var(--sub)}
.cmd{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0}.lbl{font-size:13px;color:var(--sub);margin-bottom:6px}
.row{display:flex;gap:8px;align-items:center}code{flex:1;min-width:0;overflow-x:auto;white-space:nowrap;font:14px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
button{flex:none;border:0;border-radius:8px;background:var(--acc);color:#fff;font-size:14px;padding:8px 12px;min-height:36px;cursor:pointer}
.step{background:var(--card);border-radius:12px;padding:14px;margin:10px 0}.small{font-size:13px}
</style></head><body><main>
<nav>${langs}</nav>
<h1>${esc(t.title)}</h1><p>${esc(t.lead)}</p>
<h2>${esc(t.ai)}</h2><p>${esc(t.aiHow)}</p>${block("AI", AI_SENTENCE[lang])}
<h2>${esc(t.cmd)}</h2>${block(t.mac, INSTALL_SH)}${block(t.win, INSTALL_PS1)}${block(t.docker, DOCKER_RUN)}
<p class="small">${esc(t.note)}</p>
<h2>${esc(t.then)}</h2><div class="step">${esc(t.allow)}</div><p class="small">${esc(t.win1)}</p>
</main><script>
document.addEventListener("click",function(e){var b=e.target.closest("button[data-copy]");if(!b)return;var txt=b.getAttribute("data-copy"),old=b.textContent;
(navigator.clipboard?navigator.clipboard.writeText(txt):Promise.reject()).then(function(){b.textContent=${JSON.stringify(t.copied)};setTimeout(function(){b.textContent=old},1500)},function(){});});
</script></body></html>`;
}
