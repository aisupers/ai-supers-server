import { PROVIDERS, PROVIDER_IDS, FEATURES, FEATURE_IDS } from "../server/ossKeys107962";
type L = Record<string, string>;
export const KEYS_I18N: Record<string, L> = {
    zh: { t: "接口钥匙", back: "‹ 返回", intro: "要第三方钥匙的功能在这里填一次就自动打开。钥匙加密存在这台服务器上，填完只显示后 4 位，谁都看不到原文。", none: "没填", set: "已填", broken: "解不开，请重填", usedFor: "用在", month: "本月调用", times: "次", tested: "上次测", test: "测一下", fill: "填钥匙", replace: "换一把", clear: "清除", save: "保存", cancel: "取消", getKey: "去申请钥匙 ›", saved: "已保存", cleared: "已清除", clearAsk: "确定清除这把钥匙？用到它的功能会关掉。", working: "正在测…",
        c_ok: "能用 ✓", c_key: "钥匙不对，或者没有权限", c_quota: "余额不足或额度用完了", c_net: "连不上对方服务器，稍后再试", c_bad: "对方拒绝了这次请求", c_not_set: "还没填",
        e_missing: "要填", e_format: "格式不对", e_no_enc_key: "服务器还没有加密钥匙（WS_AI_ENC_KEY），请装机的人按安装文档设置", e_owner_only: "只有这台服务器的主人能管理接口钥匙。", e_login: "请先在本机登录。", e_slow_down: "操作太频繁，一小时后再试", e_fail: "没连上服务器，稍后再试", e_page_only: "清除只能在这一页点",
        f_key: "API 钥匙", f_base: "接口地址（不填 = OpenAI 官方）", f_model: "模型（不填用默认）", f_from: "发件地址（域名要在 Resend 里验证过）",
        x_stt: "语音转文字", x_translate: "翻译", x_moderation: "自动审查", x_image: "生图（封面）", x_email: "邀请信 / 通知邮件", on: "开着", off: "关着" },
    "zh-hant": { t: "介面金鑰", back: "‹ 返回", intro: "需要第三方金鑰的功能在這裡填一次就自動開啟。金鑰加密存在這台伺服器上，填完只顯示後 4 位，誰都看不到原文。", none: "未填", set: "已填", broken: "解不開，請重填", usedFor: "用在", month: "本月呼叫", times: "次", tested: "上次測試", test: "測一下", fill: "填金鑰", replace: "換一把", clear: "清除", save: "儲存", cancel: "取消", getKey: "去申請金鑰 ›", saved: "已儲存", cleared: "已清除", clearAsk: "確定清除這把金鑰？用到它的功能會關閉。", working: "正在測…",
        c_ok: "能用 ✓", c_key: "金鑰不對，或者沒有權限", c_quota: "餘額不足或額度用完了", c_net: "連不上對方伺服器，稍後再試", c_bad: "對方拒絕了這次請求", c_not_set: "還沒填",
        e_missing: "要填", e_format: "格式不對", e_no_enc_key: "伺服器還沒有加密金鑰（WS_AI_ENC_KEY），請安裝的人按安裝文件設定", e_owner_only: "只有這台伺服器的主人能管理介面金鑰。", e_login: "請先在本機登入。", e_slow_down: "操作太頻繁，一小時後再試", e_fail: "沒連上伺服器，稍後再試", e_page_only: "清除只能在這一頁點",
        f_key: "API 金鑰", f_base: "介面地址（不填 = OpenAI 官方）", f_model: "模型（不填用預設）", f_from: "寄件地址（網域要在 Resend 裡驗證過）",
        x_stt: "語音轉文字", x_translate: "翻譯", x_moderation: "自動審查", x_image: "生圖（封面）", x_email: "邀請信 / 通知郵件", on: "開著", off: "關著" },
    en: { t: "API keys", back: "‹ Back", intro: "Features that need a third-party key turn on as soon as you add it here. Keys are stored encrypted on this server; after saving only the last 4 characters are shown.", none: "Not set", set: "Set", broken: "Can't be read, please re-enter", usedFor: "Used for", month: "Calls this month", times: "", tested: "Last test", test: "Test", fill: "Add key", replace: "Replace", clear: "Clear", save: "Save", cancel: "Cancel", getKey: "Get a key ›", saved: "Saved", cleared: "Cleared", clearAsk: "Clear this key? Features that use it will turn off.", working: "Testing…",
        c_ok: "Works ✓", c_key: "Wrong key, or it has no permission", c_quota: "Out of credit or quota", c_net: "Could not reach the provider, try again later", c_bad: "The provider refused the request", c_not_set: "Not set yet",
        e_missing: "is required", e_format: "has the wrong format", e_no_enc_key: "This server has no encryption key (WS_AI_ENC_KEY) yet. Whoever installed it should set one as described in the install guide.", e_owner_only: "Only the owner of this server can manage API keys.", e_login: "Please sign in on this device first.", e_slow_down: "Too many attempts, try again in an hour", e_fail: "Could not reach the server, try again later", e_page_only: "Keys can only be cleared on this page",
        f_key: "API key", f_base: "Endpoint (empty = official OpenAI)", f_model: "Model (empty = default)", f_from: "From address (domain verified in Resend)",
        x_stt: "Speech to text", x_translate: "Translation", x_moderation: "Auto moderation", x_image: "Image generation (covers)", x_email: "Invite / notification email", on: "On", off: "Off" },
    es: { t: "Claves de API", back: "‹ Volver", intro: "Las funciones que necesitan una clave de terceros se activan en cuanto la añades aquí. Las claves se guardan cifradas en este servidor; después de guardar solo se ven los últimos 4 caracteres.", none: "Sin configurar", set: "Configurada", broken: "No se puede leer, vuelve a introducirla", usedFor: "Se usa para", month: "Llamadas este mes", times: "", tested: "Última prueba", test: "Probar", fill: "Añadir clave", replace: "Cambiar", clear: "Borrar", save: "Guardar", cancel: "Cancelar", getKey: "Conseguir una clave ›", saved: "Guardada", cleared: "Borrada", clearAsk: "¿Borrar esta clave? Las funciones que la usan se desactivarán.", working: "Probando…",
        c_ok: "Funciona ✓", c_key: "Clave incorrecta o sin permiso", c_quota: "Sin saldo o cuota agotada", c_net: "No se pudo contactar con el proveedor, inténtalo más tarde", c_bad: "El proveedor rechazó la solicitud", c_not_set: "Aún no configurada",
        e_missing: "es obligatorio", e_format: "tiene un formato incorrecto", e_no_enc_key: "Este servidor aún no tiene clave de cifrado (WS_AI_ENC_KEY). Quien lo instaló debe configurarla según la guía de instalación.", e_owner_only: "Solo el propietario de este servidor puede gestionar las claves de API.", e_login: "Primero inicia sesión en este dispositivo.", e_slow_down: "Demasiados intentos, inténtalo dentro de una hora", e_fail: "No se pudo contactar con el servidor, inténtalo más tarde", e_page_only: "Las claves solo se pueden borrar en esta página",
        f_key: "Clave de API", f_base: "Endpoint (vacío = OpenAI oficial)", f_model: "Modelo (vacío = predeterminado)", f_from: "Remitente (dominio verificado en Resend)",
        x_stt: "Voz a texto", x_translate: "Traducción", x_moderation: "Moderación automática", x_image: "Generación de imágenes (portadas)", x_email: "Correos de invitación / avisos", on: "Activada", off: "Desactivada" },
    vi: { t: "Khóa API", back: "‹ Quay lại", intro: "Các tính năng cần khóa của bên thứ ba sẽ tự bật ngay khi bạn thêm khóa ở đây. Khóa được mã hóa trên máy chủ này; sau khi lưu chỉ hiện 4 ký tự cuối.", none: "Chưa nhập", set: "Đã nhập", broken: "Không đọc được, hãy nhập lại", usedFor: "Dùng cho", month: "Lượt gọi tháng này", times: "", tested: "Lần thử gần nhất", test: "Thử", fill: "Nhập khóa", replace: "Đổi khóa", clear: "Xóa", save: "Lưu", cancel: "Hủy", getKey: "Lấy khóa ›", saved: "Đã lưu", cleared: "Đã xóa", clearAsk: "Xóa khóa này? Các tính năng dùng nó sẽ tắt.", working: "Đang thử…",
        c_ok: "Dùng được ✓", c_key: "Khóa sai hoặc không có quyền", c_quota: "Hết số dư hoặc hạn mức", c_net: "Không kết nối được nhà cung cấp, thử lại sau", c_bad: "Nhà cung cấp từ chối yêu cầu", c_not_set: "Chưa nhập",
        e_missing: "là bắt buộc", e_format: "sai định dạng", e_no_enc_key: "Máy chủ chưa có khóa mã hóa (WS_AI_ENC_KEY). Người cài đặt cần thiết lập theo hướng dẫn cài đặt.", e_owner_only: "Chỉ chủ máy chủ này mới quản lý được khóa API.", e_login: "Hãy đăng nhập trên thiết bị này trước.", e_slow_down: "Thao tác quá nhiều, thử lại sau một giờ", e_fail: "Không kết nối được máy chủ, thử lại sau", e_page_only: "Chỉ có thể xóa khóa trên trang này",
        f_key: "Khóa API", f_base: "Địa chỉ API (trống = OpenAI chính thức)", f_model: "Mô hình (trống = mặc định)", f_from: "Địa chỉ gửi (tên miền đã xác minh trong Resend)",
        x_stt: "Chuyển giọng nói thành văn bản", x_translate: "Dịch", x_moderation: "Kiểm duyệt tự động", x_image: "Tạo ảnh (ảnh bìa)", x_email: "Email mời / thông báo", on: "Đang bật", off: "Đang tắt" },
    ko: { t: "API 키", back: "‹ 뒤로", intro: "외부 키가 필요한 기능은 여기에서 키를 한 번 입력하면 바로 켜집니다. 키는 이 서버에 암호화되어 저장되며, 저장 후에는 마지막 4자리만 보입니다.", none: "미입력", set: "입력됨", broken: "읽을 수 없습니다. 다시 입력하세요", usedFor: "사용처", month: "이번 달 호출", times: "회", tested: "마지막 테스트", test: "테스트", fill: "키 입력", replace: "교체", clear: "삭제", save: "저장", cancel: "취소", getKey: "키 발급받기 ›", saved: "저장됨", cleared: "삭제됨", clearAsk: "이 키를 삭제할까요? 이 키를 쓰는 기능이 꺼집니다.", working: "테스트 중…",
        c_ok: "사용 가능 ✓", c_key: "키가 틀렸거나 권한이 없습니다", c_quota: "잔액 또는 한도가 부족합니다", c_net: "제공업체에 연결할 수 없습니다. 잠시 후 다시 시도하세요", c_bad: "제공업체가 요청을 거부했습니다", c_not_set: "아직 입력하지 않음",
        e_missing: "필수 항목입니다", e_format: "형식이 올바르지 않습니다", e_no_enc_key: "이 서버에 아직 암호화 키(WS_AI_ENC_KEY)가 없습니다. 설치한 분이 설치 안내에 따라 설정해야 합니다.", e_owner_only: "이 서버의 소유자만 API 키를 관리할 수 있습니다.", e_login: "먼저 이 기기에서 로그인하세요.", e_slow_down: "시도가 너무 많습니다. 한 시간 후 다시 시도하세요", e_fail: "서버에 연결할 수 없습니다. 잠시 후 다시 시도하세요", e_page_only: "키 삭제는 이 페이지에서만 할 수 있습니다",
        f_key: "API 키", f_base: "엔드포인트(비우면 OpenAI 공식)", f_model: "모델(비우면 기본값)", f_from: "보내는 주소(Resend에서 인증된 도메인)",
        x_stt: "음성 텍스트 변환", x_translate: "번역", x_moderation: "자동 검토", x_image: "이미지 생성(표지)", x_email: "초대 / 알림 메일", on: "켜짐", off: "꺼짐" },
    ja: { t: "API キー", back: "‹ 戻る", intro: "外部のキーが必要な機能は、ここでキーを一度入力するとすぐに有効になります。キーはこのサーバーに暗号化して保存され、保存後は末尾 4 文字だけが表示されます。", none: "未設定", set: "設定済み", broken: "読み取れません。もう一度入力してください", usedFor: "用途", month: "今月の呼び出し", times: "回", tested: "前回のテスト", test: "テスト", fill: "キーを入力", replace: "差し替え", clear: "削除", save: "保存", cancel: "キャンセル", getKey: "キーを取得 ›", saved: "保存しました", cleared: "削除しました", clearAsk: "このキーを削除しますか？使っている機能はオフになります。", working: "テスト中…",
        c_ok: "使えます ✓", c_key: "キーが違うか、権限がありません", c_quota: "残高または利用枠が足りません", c_net: "提供元に接続できません。しばらくしてからお試しください", c_bad: "提供元がリクエストを拒否しました", c_not_set: "まだ設定されていません",
        e_missing: "は必須です", e_format: "の形式が正しくありません", e_no_enc_key: "このサーバーにはまだ暗号化キー（WS_AI_ENC_KEY）がありません。インストールした方がインストールガイドに従って設定してください。", e_owner_only: "このサーバーのオーナーだけが API キーを管理できます。", e_login: "先にこの端末でログインしてください。", e_slow_down: "操作が多すぎます。1 時間後にもう一度お試しください", e_fail: "サーバーに接続できません。しばらくしてからお試しください", e_page_only: "キーの削除はこのページでのみできます",
        f_key: "API キー", f_base: "エンドポイント（空欄 = OpenAI 公式）", f_model: "モデル（空欄 = 既定）", f_from: "送信元アドレス（Resend で認証済みのドメイン）",
        x_stt: "音声文字起こし", x_translate: "翻訳", x_moderation: "自動審査", x_image: "画像生成（表紙）", x_email: "招待 / 通知メール", on: "オン", off: "オフ" },
};
export const KEYS_LANGS = Object.keys(KEYS_I18N);
export function providerFeatures(): Record<string, string[]> {
    const o: Record<string, string[]> = {};
    for (const p of PROVIDER_IDS)
        o[p] = FEATURE_IDS.filter((f) => FEATURES[f].needs.includes(p));
    return o;
}
export const KEYS_PAGE_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
export function keysPage(): string {
    const data = { L: KEYS_I18N, pf: providerFeatures(), labels: Object.fromEntries(PROVIDER_IDS.map((p) => [p, PROVIDERS[p].label])) };
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>API keys</title>
<style>:root{--bg:#f5f6f8;--card:#fff;--text:#1d2129;--sub:#6b7280;--acc:#1f4fd1;--line:#e5e7eb;--ok:#15803d;--bad:#b91c1c;--hl:#fff7d6}@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#1a1d24;--text:#e8eaed;--sub:#9aa0a6;--acc:#6d9bff;--line:#2a2e37;--ok:#4ade80;--bad:#f87171;--hl:#3a3218}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.55 -apple-system,"PingFang SC","Noto Sans",sans-serif;padding:16px}.w{max-width:560px;margin:0 auto}
a{color:var(--acc);text-decoration:none}a.bk{display:inline-block;margin-bottom:10px}h1{font-size:21px;margin:0 0 6px}.intro{color:var(--sub);font-size:14px;margin:0 0 14px}
.c{background:var(--card);border-radius:14px;padding:14px 16px;margin-bottom:12px;scroll-margin-top:12px}.c:target{box-shadow:0 0 0 2px var(--acc);background:linear-gradient(var(--hl),var(--card) 60%)}
.h{display:flex;justify-content:space-between;align-items:center;gap:10px}.h b{font-size:17px}.pill{font-size:13px;padding:2px 10px;border-radius:999px;background:var(--line);color:var(--sub);white-space:nowrap}.pill.on{background:var(--ok);color:#fff}.pill.bad{background:var(--bad);color:#fff}
small{display:block;color:var(--sub);font-size:13px;margin-top:4px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;font-size:15px;font-weight:600;border:0;border-radius:10px;padding:9px 14px;cursor:pointer;background:var(--line);color:var(--text)}button.p{background:var(--acc);color:#fff}button.d{color:var(--bad)}button:disabled{opacity:.5;cursor:default}
label{display:block;font-size:13px;color:var(--sub);margin:10px 0 4px}input{display:block;width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;font:15px ui-monospace,monospace;background:var(--bg);color:var(--text)}
.res{margin-top:8px;font-size:14px}.res.ok{color:var(--ok)}.res.bad{color:var(--bad)}#msg{color:var(--sub);margin:10px 2px}.fx{margin:0 0 14px;font-size:14px}.fx span{display:inline-block;margin:0 10px 4px 0}.fx i{font-style:normal;color:var(--sub)}</style></head>
<body><div class="w"><a class="bk" id="bk" href="/board"></a><h1 id="t"></h1><p class="intro" id="intro"></p><div class="fx" id="fx"></div><div id="list"></div><div id="msg"></div></div>
<script>(function(){var D=${JSON.stringify(data).replace(/</g, "\\u003c")};
function pick(x){x=String(x||"").toLowerCase();if(!x)return"";if(/^zh-(hant|tw|hk|mo)/.test(x))return"zh-hant";if(/^zh/.test(x))return"zh";var b=x.split("-")[0];return D.L[b]?b:""}
var lg="";try{lg=pick(new URLSearchParams(location.search).get("lang"))||pick(localStorage.getItem("board_lang"))}catch(e){}lg=lg||pick(navigator.language)||"en";var L=D.L[lg];document.documentElement.lang=lg==="zh"?"zh-Hans":lg==="zh-hant"?"zh-Hant":lg;document.title=L.t;
var k="";try{k=localStorage.getItem("board_sess")||""}catch(e){}
var $=function(i){return document.getElementById(i)},esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
$("bk").textContent=L.back;$("t").textContent=L.t;$("intro").textContent=L.intro;
function api(b){return fetch("/api/board/oss-keys",{method:"POST",headers:{"x-board-key":k,"content-type":"application/json"},body:JSON.stringify(b)}).then(function(r){return r.json().catch(function(){return{}}).then(function(j){j.__s=r.status;return j})})}
function errText(j,p){if(j.__s===401)return L.e_login;if(j.__s===403)return L["e_"+(j.error||"owner_only")]||L.e_owner_only;if(j.__s===429)return L.e_slow_down;if(j.error==="missing"||j.error==="format")return (L["f_"+j.field]||j.field)+" "+L["e_"+j.error];return L["e_"+j.error]||L.e_fail}
function codeText(c,st){return (L["c_"+c]||c)+(c==="bad"&&st?" ("+st+")":"")}
function when(t){try{return new Date(t).toLocaleString()}catch(e){return""}}
var open={};
function card(x){var st=x.set?'<span class="pill on">'+esc(L.set)+" ••••"+esc(x.tail)+"</span>":x.broken?'<span class="pill bad">'+esc(L.broken)+"</span>":'<span class="pill">'+esc(L.none)+"</span>";
var uf=(D.pf[x.id]||[]).map(function(f){return L["x_"+f]}).join(lg.indexOf("zh")===0||lg==="ja"?"、":", ");
var h='<div class="c" id="'+x.id+'"><div class="h"><b>'+esc(x.label)+"</b>"+st+"</div><small>"+esc(L.usedFor)+": "+esc(uf)+"</small>";
if(x.set)h+="<small>"+esc(L.month)+": "+x.month+(L.times?" "+esc(L.times):"")+(x.testedAt?" · "+esc(L.tested)+": "+esc(codeText(x.testCode))+" · "+esc(when(x.testedAt)):"")+"</small>";
if(open[x.id]){h+=x.fields.map(function(f){return"<label for=\\"f_"+x.id+"_"+f.k+"\\">"+esc(L["f_"+f.k]||f.k)+"</label><input id=\\"f_"+x.id+"_"+f.k+"\\" data-k=\\""+f.k+"\\" "+(f.secret?'type="password" autocomplete="new-password"':'type="text" autocomplete="off"')+' spellcheck="false" autocapitalize="off">'}).join("");
 h+='<div class="row"><button class="p" data-a="save" data-p="'+x.id+'">'+esc(L.save)+'</button><button data-a="cancel" data-p="'+x.id+'">'+esc(L.cancel)+'</button></div><small><a href="'+esc(x.keyUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(L.getKey)+"</a></small>"}
else{h+='<div class="row">'+(x.set?'<button data-a="test" data-p="'+x.id+'">'+esc(L.test)+"</button>":"")+'<button class="'+(x.set?"":"p")+'" data-a="edit" data-p="'+x.id+'">'+esc(x.set?L.replace:L.fill)+"</button>"+(x.set||x.broken?'<button class="d" data-a="clear" data-p="'+x.id+'">'+esc(L.clear)+"</button>":"")+"</div>"}
return h+'<div class="res" id="r_'+x.id+'"></div></div>'}
var last=null;
function draw(j){last=j;$("list").innerHTML=(j.keys||[]).map(card).join("");var f=j.features||{};$("fx").innerHTML=Object.keys(f).map(function(id){return"<span>"+esc(L["x_"+id]||id)+' <i>'+esc(f[id].on?L.on:L.off)+"</i></span>"}).join("");if(location.hash){var e=document.getElementById(location.hash.slice(1));if(e&&!draw.done){draw.done=1;e.scrollIntoView()}}}
function load(){return api({action:"list"}).then(function(j){if(j.__s!==200){$("msg").textContent=errText(j);return}draw(j)}).catch(function(){$("msg").textContent=L.e_fail})}
function res(p,t,ok){var e=$("r_"+p);if(e){e.className="res "+(ok?"ok":"bad");e.textContent=t}}
$("list").addEventListener("click",function(ev){var b=ev.target.closest("button");if(!b)return;var a=b.getAttribute("data-a"),p=b.getAttribute("data-p");
if(a==="edit"){open[p]=1;draw(last);var i=document.querySelector("#"+p+" input");if(i)i.focus();return}
if(a==="cancel"){delete open[p];draw(last);return}
if(a==="save"){var f={};document.querySelectorAll("#"+p+" input").forEach(function(i){f[i.getAttribute("data-k")]=i.value});b.disabled=true;
 api({action:"set",provider:p,fields:f}).then(function(j){if(j.__s!==200){b.disabled=false;res(p,errText(j),false);return}delete open[p];return load().then(function(){res(p,L.saved+" ••••"+j.tail,true)})}).catch(function(){b.disabled=false;res(p,L.e_fail,false)});return}
if(a==="test"){b.disabled=true;res(p,L.working,true);api({action:"test",provider:p}).then(function(j){if(j.__s!==200){res(p,errText(j),false);b.disabled=false;return}return load().then(function(){res(p,codeText(j.code,j.status),j.code==="ok")})}).catch(function(){b.disabled=false;res(p,L.e_fail,false)});return}
if(a==="clear"){if(!clearAsk(p))return;b.disabled=true;api({action:"clear",provider:p}).then(function(j){if(j.__s!==200){b.disabled=false;res(p,errText(j),false);return}return load().then(function(){res(p,L.cleared,true)})}).catch(function(){b.disabled=false;res(p,L.e_fail,false)})}});
var armed={};function clearAsk(p){if(armed[p]){delete armed[p];return true}armed[p]=1;res(p,L.clearAsk+" → "+L.clear,false);setTimeout(function(){delete armed[p]},6000);return false}
load()})()</script></body></html>`;
}
