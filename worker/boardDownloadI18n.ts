export type DlLang = "zh" | "zh-hant" | "en" | "es" | "vi" | "ja" | "ko";
export const DL_LANGS: Array<[
    DlLang,
    string
]> = [["zh", "简体中文"], ["zh-hant", "繁體中文"], ["en", "English"], ["es", "Español"], ["vi", "Tiếng Việt"], ["ja", "日本語"], ["ko", "한국어"]];
type Row = {
    "zh-hant": string;
    es: string;
    vi: string;
    ja: string;
    ko: string;
};
const ROWS: Array<[
    string,
    Row
]> = [
    ["Or paste it into a terminal yourself — it installs the AI Supers App connector. When it shows an 8-digit code, open the app, tap Add computer → Already installed: enter the code, allow this computer, then add your AI and pick Claude Code or Codex.", { "zh-hant": "也可以自己貼到終端機裡執行，裝的是「AI 超級 App 連接器」。裝好會顯示 8 位碼：回到 App 點「新增電腦 → 已經裝好了：輸入 8 位碼」並允許這台電腦，再新增 AI、選 Claude Code / Codex。", es: "O pégalo tú mismo en una terminal: instala el conector de AI Supers App. Cuando muestre un código de 8 dígitos, abre la app, toca Añadir ordenador → Ya está instalado: introduce el código, permite este ordenador y luego añade tu IA y elige Claude Code o Codex.", vi: "Hoặc tự dán vào terminal — lệnh này cài trình kết nối AI Supers App. Khi hiện mã 8 chữ số, mở app, chạm Thêm máy tính → Đã cài rồi: nhập mã, cho phép máy tính này, rồi thêm AI và chọn Claude Code hoặc Codex.", ja: "自分でターミナルに貼り付けて実行することもできます（AI Supers App コネクタが入ります）。8 桁のコードが表示されたら、アプリで「パソコンを追加 → インストール済み：コードを入力」をタップしてこのパソコンを許可し、AI を追加して Claude Code か Codex を選んでください。", ko: "직접 터미널에 붙여 넣어 실행해도 됩니다. AI Supers App 커넥터가 설치됩니다. 8자리 코드가 나타나면 앱에서 컴퓨터 추가 → 이미 설치함: 코드 입력을 누르고 이 컴퓨터를 허용한 뒤, AI를 추가하고 Claude Code 또는 Codex를 고르세요." }],
    ["Older Mac (macOS 12, if the one above won\u2019t open)", { "zh-hant": "舊款 Mac（macOS 12，上面那個裝不了的用這個）", es: "Mac antiguo (macOS 12, si el de arriba no se abre)", vi: "Mac đời cũ (macOS 12, nếu bản ở trên không mở được)", ja: "古い Mac（macOS 12。上の版が開けない場合はこちら）", ko: "구형 Mac (macOS 12, 위 버전이 열리지 않으면 이것)" }],
    [" in Safari → tap Share → Add to Home Screen. It works just like an app.", { "zh-hant": " → 點底部「分享」→「加入主畫面」，桌面就有圖示，用起來和 App 一樣。", es: " en Safari → toca Compartir → Añadir a pantalla de inicio. Funciona igual que una app.", vi: " trong Safari → chạm Chia sẻ → Thêm vào MH chính. Dùng giống hệt một app.", ja: " を Safari で開き → 共有 → ホーム画面に追加。アプリと同じように使えます。", ko: " 를 Safari에서 열고 → 공유 → 홈 화면에 추가를 누르세요. 앱처럼 쓸 수 있습니다." }],
    ["Download", { "zh-hant": "下載", es: "Descargar", vi: "Tải về", ja: "ダウンロード", ko: "다운로드" }],
    ["Install a second one (test version)", { "zh-hant": "再裝一個（測試版）", es: "Instalar una segunda (versión de prueba)", vi: "Cài thêm một bản (bản thử nghiệm)", ja: "もう 1 つ入れる（テスト版）", ko: "하나 더 설치 (테스트 버전)" }],
    ["Want two AI Supers apps on one phone (say, two accounts signed in separately — one for work, one for home)? Install the test version as well: both work side by side, and the test version gets new features first", { "zh-hant": "想在一支手機上裝兩個 AI 超級 App（例如兩個帳號分開登入、一個工作一個家裡），可以再裝一個測試版，兩個能同時用；測試版會先收到新功能", es: "¿Quieres dos apps de AI Supers en un mismo teléfono (por ejemplo, dos cuentas por separado: una para el trabajo y otra para casa)? Instala también la versión de prueba: ambas funcionan a la vez y la de prueba recibe antes las novedades", vi: "Muốn cài hai ứng dụng AI Supers trên một điện thoại (ví dụ hai tài khoản đăng nhập riêng — một cho công việc, một cho gia đình)? Hãy cài thêm bản thử nghiệm: hai bản dùng cùng lúc được, bản thử nghiệm sẽ có tính năng mới trước", ja: "1 台のスマホに AI Supers アプリを 2 つ入れたい場合（たとえば 2 つのアカウントを別々にログイン — 仕事用と家族用）は、テスト版をもう 1 つ入れてください。2 つ同時に使え、テスト版には新機能が先に届きます", ko: "휴대폰 한 대에 AI Supers 앱을 두 개 쓰고 싶다면(예: 계정 두 개를 따로 로그인 — 하나는 업무용, 하나는 가정용) 테스트 버전을 하나 더 설치하세요. 두 앱을 동시에 쓸 수 있고, 테스트 버전은 새 기능을 먼저 받습니다" }],
    ["Rather not install? Open ", { "zh-hant": "不想裝 App 也可以：用 Safari 打開 ", es: "¿Prefieres no instalarla? Abre ", vi: "Không muốn cài? Mở ", ja: "インストールしない場合は、Safari で ", ko: "설치하지 않으려면 Safari에서 " }],
    ["Android test version", { "zh-hant": "安卓測試版", es: "Versión de prueba para Android", vi: "Bản thử nghiệm Android", ja: "Android テスト版", ko: "Android 테스트 버전" }],
    ["for internal testing, installs alongside the regular app", { "zh-hant": "內測用，可和正式版同時裝", es: "para pruebas internas; se instala junto a la versión normal", vi: "dùng thử nội bộ, cài song song với bản chính thức", ja: "社内テスト用。通常版と同時にインストールできます", ko: "내부 테스트용, 정식 버전과 함께 설치 가능" }],
    ["Not available yet", { "zh-hant": "還沒有上傳", es: "Aún no disponible", vi: "Chưa có", ja: "まだありません", ko: "아직 없습니다" }],
    ["Download AI Supers App", { "zh-hant": "下載 AI 超級 App", es: "Descargar AI Supers App", vi: "Tải AI Supers App", ja: "AI Supers Appをダウンロード", ko: "AI Supers App 다운로드" }],
    ["AI Supers App", { "zh-hant": "AI 超級 App", es: "AI Supers App", vi: "AI Supers App", ja: "AI Supers App", ko: "AI Supers App" }],
    ["Where you and your AI get work done together", { "zh-hant": "你和你的 AI 一起幹活的地方", es: "Donde tú y tu IA trabajan juntos", vi: "Nơi bạn và AI của bạn cùng làm việc", ja: "あなたと AI が一緒に仕事をする場所", ko: "당신과 AI가 함께 일하는 곳" }],
    ["Latest version ", { "zh-hant": "最新版本 ", es: "Última versión ", vi: "Phiên bản mới nhất ", ja: "最新バージョン ", ko: "최신 버전 " }],
    ["No release yet", { "zh-hant": "還沒有發布版本", es: "Aún no hay versión", vi: "Chưa có phiên bản", ja: "まだリリースはありません", ko: "아직 출시된 버전이 없습니다" }],
    ["Mac (macOS 13 or later, Apple silicon and Intel)", { "zh-hant": "Mac（macOS 13 及以上，M 系列和 Intel 都能用）", es: "Mac (macOS 13 o posterior, Apple silicon e Intel)", vi: "Mac (macOS 13 trở lên, chip Apple và Intel)", ja: "Mac（macOS 13 以降、Apple シリコン・Intel 両対応）", ko: "Mac (macOS 13 이상, Apple 실리콘·Intel 모두 지원)" }],
    ["Open the downloaded .dmg and drag the app into Applications", { "zh-hant": "打開下載的 dmg，把「AI 超級 App」拖進「應用程式」（有舊版就選「取代」）。第一次打開如果提示「無法驗證」：點「完成」，到「系統設定 → 隱私權與安全性」拉到最下面點「強制打開」。之後在客戶端裡更新就不會再問。", es: "Abre el .dmg descargado y arrastra la app a Aplicaciones (elige Reemplazar si tienes una versión anterior). Si la primera vez macOS dice que no puede verificarla: pulsa Listo, ve a Ajustes del Sistema → Privacidad y seguridad, baja y pulsa Abrir igualmente. Las actualizaciones desde la app no volverán a preguntar.", vi: "Mở tệp .dmg đã tải và kéo ứng dụng vào Applications (chọn Thay thế nếu có bản cũ). Nếu lần đầu macOS báo không thể xác minh: bấm Xong, vào Cài đặt hệ thống → Quyền riêng tư & Bảo mật, kéo xuống và bấm Vẫn mở. Cập nhật từ trong ứng dụng sẽ không hỏi lại.", ja: "ダウンロードした .dmg を開き、アプリを「アプリケーション」にドラッグします（古いバージョンがあれば「置き換える」）。初回に「確認できません」と出たら「完了」を押し、「システム設定 → プライバシーとセキュリティ」の一番下で「このまま開く」を押してください。アプリ内のアップデートでは再度聞かれません。", ko: "다운로드한 .dmg를 열고 앱을 '응용 프로그램'으로 드래그하세요(이전 버전이 있으면 '대치'). 처음 열 때 확인할 수 없다고 나오면 '완료'를 누르고 '시스템 설정 → 개인정보 보호 및 보안' 맨 아래에서 '그래도 열기'를 누르세요. 앱 안에서 업데이트하면 다시 묻지 않습니다." }],
    ["Older Mac (macOS 10.15 – 12, e.g. Intel Macs from before 2020)", { "zh-hant": "舊款 Mac（macOS 10.15 – 12，例如 2020 年以前的 Intel 機型）", es: "Mac antiguo (macOS 10.15 – 12, p. ej. Mac Intel anteriores a 2020)", vi: "Mac đời cũ (macOS 10.15 – 12, ví dụ Mac Intel trước 2020)", ja: "古い Mac（macOS 10.15〜12、2020 年以前の Intel Mac など）", ko: "구형 Mac (macOS 10.15 – 12, 예: 2020년 이전 Intel Mac)" }],
    ["Use this one if the version above shows a crossed-out icon", { "zh-hant": "上面那個打開時圖示上有禁止符號、或提示需要更新 macOS，就下這個。安裝方法一樣。這個版本不會自動更新，有新版本請回這個頁面下載。", es: "Usa esta si la versión de arriba muestra un icono tachado o pide actualizar macOS. Se instala igual. Esta versión no se actualiza sola; vuelve a esta página para descargar las nuevas.", vi: "Dùng bản này nếu bản ở trên hiện biểu tượng bị gạch hoặc yêu cầu cập nhật macOS. Cài giống nhau. Bản này không tự cập nhật; khi có bản mới hãy quay lại trang này để tải.", ja: "上のバージョンで禁止マークが出る、または macOS のアップデートを求められる場合はこちら。入れ方は同じです。このバージョンは自動更新されません。新しいバージョンはこのページから再度ダウンロードしてください。", ko: "위 버전에 금지 표시가 뜨거나 macOS 업데이트를 요구하면 이걸 받으세요. 설치 방법은 같습니다. 이 버전은 자동으로 업데이트되지 않아요. 새 버전은 이 페이지에서 다시 받으세요." }],
    ["Double-click the installer; the app opens when it", { "zh-hant": "雙擊下載的安裝程式，裝完會自動打開。如果出現「Windows 已保護您的電腦」：點「其他資訊」→「仍要執行」。", es: "Haz doble clic en el instalador; la app se abre al terminar. Si Windows dice que protegió tu PC, pulsa Más información → Ejecutar de todas formas.", vi: "Nhấp đúp trình cài đặt; ứng dụng tự mở khi xong. Nếu Windows báo đã bảo vệ máy tính, bấm Thông tin thêm → Vẫn chạy.", ja: "インストーラーをダブルクリックすると、終わったらアプリが開きます。「Windows によって PC が保護されました」と出たら「詳細情報」→「実行」を押してください。", ko: "설치 프로그램을 더블클릭하면 설치 후 앱이 열립니다. 'Windows의 PC 보호' 창이 뜨면 '추가 정보' → '실행'을 누르세요." }],
    ["Android", { "zh-hant": "安卓手機", es: "Android", vi: "Android", ja: "Android", ko: "Android" }],
    ["Tap to download on your phone, then open the file to install", { "zh-hant": "在手機上點這裡下載，打開下載好的檔案安裝（第一次會問是否「允許安裝未知來源的應用程式」，點允許）。桌面會多一個「AI 超級 App」圖示。需要近幾年的安卓系統。", es: "Toca para descargar en tu teléfono y abre el archivo para instalar (la primera vez, permite instalar desde esta fuente). Aparecerá el icono de AI Supers App. Requiere un Android reciente.", vi: "Chạm để tải về điện thoại, rồi mở tệp để cài (lần đầu, cho phép cài từ nguồn này). Biểu tượng AI Supers App sẽ xuất hiện. Cần Android đời gần đây.", ja: "スマホでタップしてダウンロードし、ファイルを開いてインストールします（初回は「この提供元のアプリを許可」を許可）。ホーム画面に AI Supers App のアイコンが出ます。比較的新しい Android が必要です。", ko: "휴대폰에서 눌러 다운로드한 뒤 파일을 열어 설치하세요(처음엔 '이 출처 허용'을 켜세요). 홈 화면에 AI Supers App 아이콘이 생깁니다. 최근 Android가 필요합니다." }],
    ["To check this is our genuine file (optional): file SHA-256 ", { "zh-hant": "核對是不是我們發的檔案（可選）：檔案 SHA-256 ", es: "Para comprobar que es nuestro archivo original (opcional): SHA-256 del archivo ", vi: "Kiểm tra đây đúng là tệp của chúng tôi (không bắt buộc): SHA-256 của tệp ", ja: "正規のファイルか確認するには（任意）：ファイルの SHA-256 ", ko: "정식 파일인지 확인하려면(선택): 파일 SHA-256 " }],
    ["; signing certificate SHA-256 ", { "zh-hant": "；簽名憑證 SHA-256 ", es: "; SHA-256 del certificado de firma ", vi: "; SHA-256 của chứng chỉ ký ", ja: "；署名証明書の SHA-256 ", ko: "; 서명 인증서 SHA-256 " }],
    ["iPhone / iPad", { "zh-hant": "蘋果手機（iPhone / iPad）", es: "iPhone / iPad", vi: "iPhone / iPad", ja: "iPhone / iPad", ko: "iPhone / iPad" }],
    ["Open ", { "zh-hant": "用 Safari 打開 ", es: "Abre ", vi: "Mở ", ja: "Safari で ", ko: "Safari에서 " }],
    [" in Safari → tap Share → Add to Home Screen", { "zh-hant": " → 點底部「分享」→「加入主畫面」，桌面就有圖示，用起來和 App 一樣。", es: " en Safari → Compartir → Añadir a pantalla de inicio. Funciona como una app.", vi: " trong Safari → Chia sẻ → Thêm vào MH chính. Dùng như một ứng dụng.", ja: " を開き →「共有」→「ホーム画面に追加」。アプリと同じように使えます。", ko: " 열기 → '공유' → '홈 화면에 추가'. 앱처럼 쓸 수 있습니다." }],
    ["After installing, sign in with your dlxai.ai account", { "zh-hant": "裝好後用你的 dlxai.ai 帳號登入（信箱或 Google；團隊成員也可以用鑰匙）。客戶端有新版本時會提醒你「下載更新」，點一下就回到這一頁。", es: "Tras instalar, inicia sesión con tu cuenta de dlxai.ai (correo o Google; los miembros del equipo también pueden usar una clave). La app te avisará cuando haya una versión nueva.", vi: "Cài xong, đăng nhập bằng tài khoản dlxai.ai (email hoặc Google; thành viên nhóm cũng có thể dùng khóa). Ứng dụng sẽ báo khi có phiên bản mới.", ja: "インストール後は dlxai.ai アカウント（メールまたは Google。チームメンバーはキーでも可）でログインしてください。新しいバージョンが出るとアプリがお知らせします。", ko: "설치 후 dlxai.ai 계정(이메일 또는 Google, 팀원은 키도 가능)으로 로그인하세요. 새 버전이 나오면 앱이 알려 드려요." }],
    ["Prefer the browser? Open ", { "zh-hant": "不想裝也可以直接用瀏覽器打開：", es: "¿Prefieres el navegador? Abre ", vi: "Muốn dùng trình duyệt? Mở ", ja: "ブラウザで使うなら：", ko: "브라우저로 쓰려면: " }],
    ["Install everything with one command", { "zh-hant": "一條命令裝好", es: "Instala todo con un solo comando", vi: "Cài mọi thứ bằng một lệnh", ja: "コマンド 1 つでまとめてインストール", ko: "명령어 하나로 모두 설치" }],
    ["Mac / Linux (Terminal)", { "zh-hant": "Mac / Linux（終端機）", es: "Mac / Linux (Terminal)", vi: "Mac / Linux (Terminal)", ja: "Mac / Linux（ターミナル）", ko: "Mac / Linux (터미널)" }],
    ["Copy", { "zh-hant": "複製", es: "Copiar", vi: "Sao chép", ja: "コピー", ko: "복사" }],
    ["Copied", { "zh-hant": "已複製", es: "Copiado", vi: "Đã sao chép", ja: "コピーしました", ko: "복사됨" }],
    ["Send this command to your AI and it will set everything up for you.", { "zh-hant": "把這條命令發給你的 AI，它會幫你裝好。", es: "Envía este comando a tu IA y lo instalará todo por ti.", vi: "Gửi lệnh này cho AI của bạn, nó sẽ cài đặt giúp bạn.", ja: "このコマンドをあなたの AI に送れば、AI がインストールしてくれます。", ko: "이 명령어를 AI에게 보내면 AI가 대신 설치해 줍니다." }],
    ["Or paste it into a terminal yourself", { "zh-hant": "也可以自己貼到終端機裡執行：先裝 AI 管家，再問你要不要順手裝 桌面客戶端 / Claude Code / Codex（已經裝了的會跳過）。中間會問一次安裝碼：在 App「控制台 → 新增我的 AI」裡點「取得安裝碼」，命令裡不放安裝碼。", es: "O pégalo tú en una terminal: primero instala el AI Butler y luego pregunta si quieres instalar también la app de escritorio, Claude Code y Codex (lo que ya tengas se omite). Pide una vez un código de instalación: en la app, abre Consola → Añadir mi IA y pulsa Obtener código. El comando nunca contiene el código.", vi: "Hoặc tự dán vào terminal: nó cài AI Butler trước, rồi hỏi có muốn cài thêm ứng dụng máy tính, Claude Code và Codex không (cái nào đã có sẽ bỏ qua). Nó hỏi mã cài đặt một lần: trong ứng dụng, mở Bảng điều khiển → Thêm AI của tôi và bấm Lấy mã cài đặt. Lệnh không bao giờ chứa mã.", ja: "自分でターミナルに貼り付けて実行することもできます。まず AI 執事を入れ、続けてデスクトップアプリ / Claude Code / Codex も入れるか聞きます（入っているものはスキップ）。途中で一度インストールコードを聞かれます：アプリの「コンソール → AI を追加」で「インストールコードを発行」を押してください。コマンドにコードは含まれません。", ko: "직접 터미널에 붙여 넣어 실행해도 됩니다. 먼저 AI 집사를 설치한 뒤 데스크톱 앱 / Claude Code / Codex도 함께 설치할지 묻습니다(이미 설치된 것은 건너뜀). 중간에 설치 코드를 한 번 묻습니다: 앱의 '콘솔 → 내 AI 추가'에서 '설치 코드 받기'를 누르세요. 명령어에는 코드가 들어가지 않습니다." }],
    ["Other systems", { "zh-hant": "其他系統", es: "Otros sistemas", vi: "Hệ điều hành khác", ja: "その他の OS", ko: "다른 운영체제" }],
    ["Or download an installer:", { "zh-hant": "或者下載安裝包：", es: "O descarga un instalador:", vi: "Hoặc tải trình cài đặt:", ja: "またはインストーラーをダウンロード：", ko: "또는 설치 파일 다운로드:" }],
    ["Linux (Terminal)", { "zh-hant": "Linux（終端機）", es: "Linux (Terminal)", vi: "Linux (Terminal)", ja: "Linux（ターミナル）", ko: "Linux (터미널)" }],
    ["Most computers: choose x64. Raspberry Pi / ARM servers: choose arm64", { "zh-hant": "大多數電腦選 x64；樹莓派、ARM 伺服器選 arm64", es: "La mayoría de los equipos: elige x64. Raspberry Pi / servidores ARM: elige arm64", vi: "Hầu hết máy tính: chọn x64. Raspberry Pi / máy chủ ARM: chọn arm64", ja: "ほとんどのパソコンは x64 を選択。Raspberry Pi・ARM サーバーは arm64 を選択", ko: "대부분의 컴퓨터는 x64 선택. 라즈베리 파이 / ARM 서버는 arm64 선택" }],
    ["chmod +x it after downloading, then double-click or run it", { "zh-hant": "下載後 chmod +x 再雙擊／執行", es: "Después de descargarlo, ejecuta chmod +x y luego haz doble clic o ejecútalo", vi: "Sau khi tải về, chạy chmod +x rồi nhấp đúp hoặc chạy tệp", ja: "ダウンロード後に chmod +x を実行し、ダブルクリックまたは実行してください", ko: "다운로드 후 chmod +x를 실행한 뒤 더블클릭하거나 실행하세요" }],
    ["After downloading, run sudo apt install ./<filename>.deb in a terminal", { "zh-hant": "下載後在終端機執行 sudo apt install ./檔名.deb", es: "Después de descargarlo, ejecuta sudo apt install ./<archivo>.deb en una terminal", vi: "Sau khi tải về, chạy sudo apt install ./<tên-tệp>.deb trong terminal", ja: "ダウンロード後、ターミナルで sudo apt install ./<ファイル名>.deb を実行してください", ko: "다운로드 후 터미널에서 sudo apt install ./<파일명>.deb 를 실행하세요" }],
];
const norm = (s: string) => String(s || "").replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 40);
const MAP = new Map(ROWS.map(([en, r]) => [norm(en), r]));
export function dlText(lang: DlLang, zh: string, en: string): string {
    if (lang === "zh")
        return zh;
    if (lang === "en")
        return en;
    const r = MAP.get(norm(en));
    return (r && (r as any)[lang]) || en;
}
export function dlLang(q: string, acceptLanguage: string): DlLang {
    const pick = (t: string): DlLang | null => {
        t = t.trim().toLowerCase();
        if (!t)
            return null;
        if (/^zh[-_](tw|hk|mo|hant)/.test(t))
            return "zh-hant";
        if (t.startsWith("zh"))
            return "zh";
        for (const l of ["en", "es", "vi", "ja", "ko"] as DlLang[])
            if (t.startsWith(l))
                return l;
        return null;
    };
    const fromQ = pick(q);
    if (fromQ)
        return fromQ;
    for (const part of String(acceptLanguage || "").split(",")) {
        const l = pick(part.split(";")[0]);
        if (l)
            return l;
    }
    return "en";
}
