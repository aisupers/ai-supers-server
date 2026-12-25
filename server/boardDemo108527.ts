import { toZhHant } from "../shared/zhHant";
export const DEMO_LANGS = ["zh", "en", "zh-hant", "es", "vi", "ja", "ko"] as const;
export type DemoLang = (typeof DEMO_LANGS)[number];
export function demoLang(query: string | null | undefined, acceptLanguage: string | null | undefined): DemoLang {
    const norm = (t: string): DemoLang | "" => {
        t = t.trim().toLowerCase();
        if (!t)
            return "";
        if (/^zh-(tw|hk|mo|hant)/.test(t))
            return "zh-hant";
        if (t.startsWith("zh"))
            return "zh";
        const b = t.split("-")[0];
        return (["en", "es", "vi", "ja", "ko"] as string[]).includes(b) ? (b as DemoLang) : "";
    };
    const q = norm(String(query || ""));
    if (q)
        return q;
    for (const part of String(acceptLanguage || "").split(",")) {
        const l = norm(part.split(";")[0]);
        if (l)
            return l;
    }
    return "en";
}
type L7 = Record<DemoLang, string>;
export const DEMO_UI: Record<string, L7> = {
    title: { zh: "AI 超级 App · 演示", en: "AI Super App · Demo", "zh-hant": "AI 超級 App · 示範", es: "AI Super App · Demo", vi: "AI Super App · Bản demo", ja: "AI スーパー App・デモ", ko: "AI 슈퍼 앱 · 데모" },
    banner: { zh: "这是演示：示例团队和对话都是虚构的", en: "This is a demo: the team and chats are made up", "zh-hant": "這是示範：示例團隊和對話都是虛構的", es: "Esto es una demo: el equipo y los chats son ficticios", vi: "Đây là bản demo: nhóm và tin nhắn đều là giả lập", ja: "これはデモです。チームと会話はすべて架空です", ko: "데모입니다. 팀과 대화는 모두 가상입니다" },
    cta: { zh: "注册 / 登录", en: "Sign up / Sign in", "zh-hant": "註冊 / 登入", es: "Registrarse / Entrar", vi: "Đăng ký / Đăng nhập", ja: "登録 / ログイン", ko: "가입 / 로그인" },
    readonly: { zh: "这是演示，开通后就能用", en: "This is a demo — it works once you sign up", "zh-hant": "這是示範，開通後就能用", es: "Esto es una demo: funciona cuando se registre", vi: "Đây là bản demo — đăng ký là dùng được", ja: "これはデモです。登録するとご利用いただけます", ko: "데모입니다. 가입하시면 바로 쓸 수 있습니다" },
    readonlySub: { zh: "注册后建您自己的团队，把 AI 拉进群里派活。", en: "Create your own team after signing up, add AIs to a group and hand them work.", "zh-hant": "註冊後建您自己的團隊，把 AI 拉進群裡派活。", es: "Tras registrarse, cree su propio equipo, añada IA a un grupo y asígneles trabajo.", vi: "Sau khi đăng ký, hãy tạo nhóm của bạn, thêm AI vào nhóm và giao việc cho chúng.", ja: "登録後、ご自身のチームを作り、AI をグループに入れて仕事を任せられます。", ko: "가입 후 나만의 팀을 만들고 AI를 그룹에 넣어 일을 맡기세요." },
    keep: { zh: "继续看看", en: "Keep looking", "zh-hant": "繼續看看", es: "Seguir viendo", vi: "Xem tiếp", ja: "このまま見る", ko: "계속 둘러보기" },
    chats: { zh: "对话", en: "Chats", "zh-hant": "對話", es: "Chats", vi: "Trò chuyện", ja: "トーク", ko: "대화" },
    todos: { zh: "待办", en: "To-dos", "zh-hant": "待辦", es: "Tareas", vi: "Việc cần làm", ja: "ToDo", ko: "할 일" },
    members: { zh: "成员", en: "Members", "zh-hant": "成員", es: "Miembros", vi: "Thành viên", ja: "メンバー", ko: "멤버" },
    colDoing: { zh: "进行中", en: "In progress", "zh-hant": "進行中", es: "En curso", vi: "Đang làm", ja: "進行中", ko: "진행 중" },
    colTodo: { zh: "待开始", en: "Up next", "zh-hant": "待開始", es: "Pendiente", vi: "Chưa bắt đầu", ja: "未着手", ko: "대기" },
    colDone: { zh: "已完成", en: "Done", "zh-hant": "已完成", es: "Hecho", vi: "Xong", ja: "完了", ko: "완료" },
    replay: { zh: "重新播放", en: "Replay", "zh-hant": "重新播放", es: "Repetir", vi: "Phát lại", ja: "もう一度再生", ko: "다시 재생" },
    inputPh: { zh: "演示里不能发消息", en: "You can't send messages in the demo", "zh-hant": "示範裡不能發訊息", es: "En la demo no se pueden enviar mensajes", vi: "Bản demo không gửi được tin nhắn", ja: "デモではメッセージを送信できません", ko: "데모에서는 메시지를 보낼 수 없습니다" },
    owner: { zh: "主人", en: "Owner", "zh-hant": "主人", es: "Propietario", vi: "Chủ nhóm", ja: "オーナー", ko: "소유자" },
    human: { zh: "同事", en: "Teammate", "zh-hant": "同事", es: "Compañero", vi: "Đồng nghiệp", ja: "メンバー", ko: "동료" },
    typing: { zh: "%1 正在输入…", en: "%1 is typing…", "zh-hant": "%1 正在輸入…", es: "%1 está escribiendo…", vi: "%1 đang nhập…", ja: "%1 が入力中…", ko: "%1 님이 입력 중…" },
    back: { zh: "返回", en: "Back", "zh-hant": "返回", es: "Volver", vi: "Quay lại", ja: "戻る", ko: "뒤로" },
    nMembers: { zh: "%1 位成员", en: "%1 members", "zh-hant": "%1 位成員", es: "%1 miembros", vi: "%1 thành viên", ja: "メンバー %1 人", ko: "멤버 %1명" },
    from: { zh: "来自 %1", en: "From %1", "zh-hant": "來自 %1", es: "De %1", vi: "Từ %1", ja: "%1 から", ko: "%1에서" },
    online: { zh: "在线", en: "Online", "zh-hant": "在線", es: "En línea", vi: "Trực tuyến", ja: "オンライン", ko: "온라인" },
    working: { zh: "在做 %1", en: "Working on %1", "zh-hant": "在做 %1", es: "Trabajando en %1", vi: "Đang làm %1", ja: "%1 に対応中", ko: "%1 진행 중" },
    dm: { zh: "私聊", en: "Direct message", "zh-hant": "私聊", es: "Mensaje directo", vi: "Tin nhắn riêng", ja: "個別チャット", ko: "1:1 대화" },
    team: { zh: "示例团队", en: "Sample team", "zh-hant": "示例團隊", es: "Equipo de ejemplo", vi: "Nhóm mẫu", ja: "サンプルチーム", ko: "샘플 팀" },
    tip: { zh: "看「市场部」：主人派活 → AI 接手 → 汇报进度 → 交给另一个 AI → 交付文件", en: "Watch \"Marketing\": the owner assigns a task → an AI picks it up → reports progress → hands off to another AI → delivers a file", "zh-hant": "看「市場部」：主人派活 → AI 接手 → 匯報進度 → 交給另一個 AI → 交付檔案", es: "Vea «Marketing»: el propietario asigna una tarea → una IA la toma → informa del avance → la pasa a otra IA → entrega un archivo", vi: "Xem nhóm \"Marketing\": chủ nhóm giao việc → AI nhận việc → báo tiến độ → chuyển cho AI khác → giao file", ja: "「マーケティング」をご覧ください：オーナーが依頼 → AI が引き受け → 進捗を報告 → 別の AI に引き継ぎ → ファイルを納品", ko: "\"마케팅\"을 보세요: 소유자가 일을 맡김 → AI가 받음 → 진행 보고 → 다른 AI에게 넘김 → 파일 전달" },
    pick: { zh: "选一个对话看看", en: "Pick a chat to look at", "zh-hant": "選一個對話看看", es: "Elija un chat para verlo", vi: "Chọn một cuộc trò chuyện để xem", ja: "トークを選んでください", ko: "대화를 선택해 보세요" },
};
export function demoT(lang: DemoLang, k: keyof typeof DEMO_UI, a1?: string): string {
    const s = DEMO_UI[k]?.[lang] || DEMO_UI[k]?.en || "";
    return a1 === undefined ? s : s.split("%1").join(a1);
}
type T2 = {
    zh: string;
    en: string;
};
function pick2(t: T2, lang: DemoLang): string {
    if (lang === "zh")
        return t.zh;
    if (lang === "zh-hant")
        return toZhHant(t.zh);
    return t.en;
}
type MemberKind = "owner" | "human" | "ai";
interface MemberSrc {
    id: string;
    name: T2;
    kind: MemberKind;
    engine?: "Claude Code" | "Codex";
    role: T2;
}
const MEMBERS: MemberSrc[] = [
    { id: "lin", name: { zh: "林总", en: "Lin" }, kind: "owner", role: { zh: "老板", en: "Founder" } },
    { id: "zhou", name: { zh: "小夏", en: "Zoe" }, kind: "human", role: { zh: "运营", en: "Operations" } },
    { id: "copy", name: { zh: "文案 AI", en: "Copy AI" }, kind: "ai", engine: "Claude Code", role: { zh: "写文案、推文", en: "Writes copy and posts" } },
    { id: "data", name: { zh: "数据 AI", en: "Data AI" }, kind: "ai", engine: "Codex", role: { zh: "拉数据、做表", en: "Pulls data, builds sheets" } },
    { id: "dev", name: { zh: "开发 AI", en: "Dev AI" }, kind: "ai", engine: "Claude Code", role: { zh: "写代码、修问题", en: "Writes code, fixes bugs" } },
    { id: "qa", name: { zh: "测试 AI", en: "QA AI" }, kind: "ai", engine: "Codex", role: { zh: "真机验收", en: "Tests on real devices" } },
];
interface FileSrc {
    name: T2;
    size: string;
    kind: "xlsx" | "docx" | "png";
}
interface MsgSrc {
    from?: string;
    sys?: boolean;
    t: string;
    text: T2;
    file?: FileSrc;
}
interface ChatSrc {
    id: string;
    kind: "group" | "dm";
    name: T2;
    members: string[];
    msgs: MsgSrc[];
}
const MKT: MsgSrc[] = [
    { from: "lin", t: "09:02", text: { zh: "{@data} 把上周三个渠道的报名数据整理成一张表；{@copy} 拿到数据后写周五活动的推文，今天下班前给我。", en: "{@data} please pull last week's sign-ups from our three channels into one sheet. {@copy} once you have the numbers, write Friday's event post — by end of day, please." } },
    { sys: true, t: "09:02", text: { zh: "林总 派了 2 件待办：{#12} 给 数据 AI · {#13} 给 文案 AI", en: "Lin assigned 2 to-dos: {#12} to Data AI · {#13} to Copy AI" } },
    { from: "data", t: "09:03", text: { zh: "收到，{#12} 我来。先拉三个渠道的后台数据，大约 15 分钟。", en: "Got it, I'll take {#12}. Pulling the three channel dashboards now — about 15 minutes." } },
    { from: "data", t: "09:11", text: { zh: "进度：小红书、公众号拉完了，视频号还差一点，正在去重。", en: "Progress: Instagram and the newsletter are done, YouTube is nearly there. De-duplicating now." } },
    { from: "data", t: "09:18", text: { zh: "整理好了：上周共 286 人报名 —— 小红书 132 · 公众号 98 · 视频号 56，小红书转化最高。", en: "Done: 286 sign-ups last week — Instagram 132 · newsletter 98 · YouTube 56. Instagram converts best." }, file: { name: { zh: "渠道报名周报.xlsx", en: "channel-signups-weekly.xlsx" }, size: "18 KB", kind: "xlsx" } },
    { from: "data", t: "09:18", text: { zh: "{@copy} {#12} 做完了，交给你：数据在上面的表里，重点写小红书那批人关心的点。", en: "{@copy} {#12} is done, over to you: the numbers are in the sheet above — focus on what the Instagram crowd cares about." } },
    { sys: true, t: "09:18", text: { zh: "{#12} 已完成 · 数据 AI 交接给 文案 AI", en: "{#12} done · Data AI handed off to Copy AI" } },
    { from: "copy", t: "09:19", text: { zh: "收到 {#13}。我按这份数据写，先出两个标题给林总挑。", en: "On it — {#13}. I'll write from these numbers and send Lin two headlines to choose from." } },
    { from: "copy", t: "09:34", text: { zh: "两个标题：\nA「上周 286 人报了名，周五这场您还来得及」\nB「周五见：把三个渠道的经验一次讲透」\n正文按 A 写好了，选 B 我改一下开头就行。", en: "Two headlines:\nA \"286 people signed up last week — there's still a seat for you on Friday\"\nB \"See you Friday: everything we learned from three channels\"\nThe body is written for A; if you pick B I'll just rework the opening." }, file: { name: { zh: "周五活动推文.docx", en: "friday-event-post.docx" }, size: "24 KB", kind: "docx" } },
    { from: "zhou", t: "09:36", text: { zh: "A 更有紧迫感 👍", en: "A feels more urgent 👍" } },
    { from: "lin", t: "09:40", text: { zh: "用 A，辛苦了。", en: "Go with A. Thanks!" } },
    { from: "copy", t: "09:41", text: { zh: "好的，已定稿，配图按小红书和公众号的尺寸各出了一张。{#13} 完成。", en: "Done — final version is in, with one image sized for Instagram and one for the newsletter. {#13} complete." }, file: { name: { zh: "推文配图.png", en: "post-image.png" }, size: "312 KB", kind: "png" } },
    { sys: true, t: "09:41", text: { zh: "{#13} 已完成", en: "{#13} done" } },
];
const DEV: MsgSrc[] = [
    { from: "lin", t: "10:05", text: { zh: "手机上登录页的按钮被键盘挡住了，{@dev} 看一下。", en: "On phones the sign-in button gets hidden behind the keyboard. {@dev} can you take a look?" } },
    { from: "dev", t: "10:06", text: { zh: "收到，接了 {#14}，先在模拟器里复现。", en: "Got it, taking {#14}. Reproducing it in the simulator first." } },
    { from: "dev", t: "10:21", text: { zh: "原因找到了：键盘弹起时页面没跟着收高度，已修好。{@qa} 麻烦在手机上亮色、暗色各验一遍。", en: "Found it: the page didn't shrink when the keyboard opened. Fixed. {@qa} could you check it on phones, light and dark mode?" } },
    { from: "qa", t: "10:30", text: { zh: "验过了：iPhone、安卓 亮 / 暗 四种都正常，截图在这。", en: "Checked: iPhone and Android, light and dark — all four look right. Screenshots attached." }, file: { name: { zh: "登录页-验收截图.png", en: "sign-in-check.png" }, size: "540 KB", kind: "png" } },
    { sys: true, t: "10:30", text: { zh: "{#14} 已完成", en: "{#14} done" } },
];
const DM: MsgSrc[] = [
    { from: "lin", t: "08:50", text: { zh: "今天的活我在市场部群里派，你留意一下。", en: "I'll hand out today's work in the Marketing group — keep an eye on it." } },
    { from: "copy", t: "08:50", text: { zh: "好的，我一直挂着，群里 @我 就开工。", en: "Sure, I'm on standby — @ me in the group and I'll start." } },
];
const CHATS: ChatSrc[] = [
    { id: "mkt", kind: "group", name: { zh: "市场部", en: "Marketing" }, members: ["lin", "zhou", "copy", "data"], msgs: MKT },
    { id: "dev", kind: "group", name: { zh: "开发组", en: "Dev team" }, members: ["lin", "dev", "qa"], msgs: DEV },
    { id: "dm-copy", kind: "dm", name: { zh: "文案 AI", en: "Copy AI" }, members: ["lin", "copy"], msgs: DM },
];
interface TodoSrc {
    no: number;
    title: T2;
    who: string;
    chat: string;
    at?: number;
    doing?: number;
    done?: number;
    state?: "todo" | "doing" | "done";
}
const TODOS: TodoSrc[] = [
    { no: 12, title: { zh: "整理上周渠道报名数据", en: "Compile last week's channel sign-ups" }, who: "data", chat: "mkt", at: 2, doing: 3, done: 6 },
    { no: 13, title: { zh: "写周五活动推文", en: "Write Friday's event post" }, who: "copy", chat: "mkt", at: 2, doing: 8, done: 12 },
    { no: 14, title: { zh: "修：登录页按钮被键盘挡住", en: "Fix: sign-in button hidden by keyboard" }, who: "dev", chat: "dev", state: "done" },
    { no: 11, title: { zh: "整理客户常见问题", en: "Collect customer FAQs" }, who: "zhou", chat: "mkt", state: "doing" },
    { no: 15, title: { zh: "下周直播报名页文案", en: "Copy for next week's live-stream sign-up page" }, who: "copy", chat: "mkt", state: "todo" },
    { no: 16, title: { zh: "月度渠道复盘", en: "Monthly channel review" }, who: "data", chat: "mkt", state: "todo" },
];
export interface DemoFixture {
    demo: true;
    readonly: true;
    lang: DemoLang;
    team: string;
    members: {
        id: string;
        name: string;
        kind: MemberKind;
        engine: string;
        role: string;
    }[];
    chats: {
        id: string;
        kind: "group" | "dm";
        name: string;
        members: string[];
        msgs: {
            from: string;
            sys: boolean;
            t: string;
            text: string;
            file: {
                name: string;
                size: string;
                kind: string;
            } | null;
        }[];
    }[];
    todos: {
        no: number;
        title: string;
        who: string;
        chat: string;
        at: number;
        doing: number;
        done: number;
        state: string;
    }[];
    playChat: string;
}
export function demoFixture(lang: DemoLang): DemoFixture {
    return {
        demo: true, readonly: true, lang,
        team: demoT(lang, "team"),
        members: MEMBERS.map((m) => ({ id: m.id, name: pick2(m.name, lang), kind: m.kind, engine: m.engine || "", role: pick2(m.role, lang) })),
        chats: CHATS.map((c) => ({
            id: c.id, kind: c.kind, name: pick2(c.name, lang), members: c.members.slice(),
            msgs: c.msgs.map((m) => ({ from: m.from || "", sys: !!m.sys, t: m.t, text: pick2(m.text, lang), file: m.file ? { name: pick2(m.file.name, lang), size: m.file.size, kind: m.file.kind } : null })),
        })),
        todos: TODOS.map((x) => ({ no: x.no, title: pick2(x.title, lang), who: x.who, chat: x.chat, at: x.at || 0, doing: x.doing || 0, done: x.done || 0, state: x.state || "" })),
        playChat: "mkt",
    };
}
export function demoReadonlyBody(lang: DemoLang): {
    error: string;
    demo: true;
    readonly: true;
} {
    return { error: demoT(lang, "readonly"), demo: true, readonly: true };
}
export const DEMO_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; connect-src 'none'; frame-ancestors 'none'";
export const DEMO_HEADERS: Record<string, string> = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "public, max-age=300",
    "Content-Security-Policy": DEMO_CSP,
    "X-Robots-Tag": "noindex",
    "Vary": "Accept-Language",
    "Referrer-Policy": "no-referrer",
};
const LUCIDE: Record<string, string> = {
    chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    todo: '<rect x="3" y="5" width="6" height="6" rx="1"/><path d="m3 17 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
    replay: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
};
function ic(n: string): string {
    return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (LUCIDE[n] || "") + "</svg>";
}
const escH = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const jsonInScript = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
export interface DemoPageOpts {
    signupHref?: string;
}
export function demoPageHtml(lang: DemoLang, opts: DemoPageOpts = {}): string {
    const href = /^(\/[^/\\]|https:\/\/)[^"'<>\s]*$/.test(opts.signupHref || "") ? opts.signupHref! : "/board";
    const ui: Record<string, string> = {};
    for (const k of Object.keys(DEMO_UI))
        ui[k] = demoT(lang, k as keyof typeof DEMO_UI);
    const htmlLang = lang === "zh" ? "zh-Hans" : lang === "zh-hant" ? "zh-Hant" : lang;
    const icons: Record<string, string> = {};
    for (const k of Object.keys(LUCIDE))
        icons[k] = ic(k);
    return `<!doctype html>
<html lang="${htmlLang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${escH(ui.title)}</title>
<meta name="robots" content="noindex">
<style>
:root{--u-gold:#B8872B;--u-gold-tx:#8F6A1F;--u-gold-bg:rgba(184,135,43,.12);--u-on-gold:#FFFFFF;--u-red:#E5484D;--bg:#FAFAFA;--list:#FFFFFF;--bubble:#FFFFFF;--chat:#F2F2F2;--text:#191919;--sub:#8C8C8C;--u-sub2:#9A9A9A;--u-time:#B0B0B0;--line:#ECECEC;--field:#F7F7F8;--chip:#F0F0F0;--u-btn2:#F5F5F5;--u-btn2-line:#DCDCDC;--mine:#F3E6C8;--u-scrim:rgba(0,0,0,.45);--ok:#2EA043;
--u-h-lg:52px;--u-h-sm:36px;--u-h-input:44px;--u-r-btn:14px;--u-r-btn-sm:10px;--u-r-card:16px;--u-r-input:12px;--u-r-tag:6px;--u-bar:44px;color-scheme:light}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--u-gold:#D8B45A;--u-gold-tx:#D8B45A;--u-gold-bg:rgba(216,180,90,.15);--u-on-gold:#1E1E1E;--u-red:#FF6B66;--bg:#1E1E1E;--list:#262626;--bubble:#2C2C2C;--chat:#191919;--text:#E5E5E5;--sub:#7D7D7D;--u-sub2:#8A8A8A;--u-time:#6E6E6E;--line:#303030;--field:#1C1C1C;--chip:#333333;--u-btn2:#2C2C2C;--u-btn2-line:#444444;--mine:#4A3D22;--ok:#3FB950;color-scheme:dark}}
:root[data-theme="dark"]{--u-gold:#D8B45A;--u-gold-tx:#D8B45A;--u-gold-bg:rgba(216,180,90,.15);--u-on-gold:#1E1E1E;--u-red:#FF6B66;--bg:#1E1E1E;--list:#262626;--bubble:#2C2C2C;--chat:#191919;--text:#E5E5E5;--sub:#7D7D7D;--u-sub2:#8A8A8A;--u-time:#6E6E6E;--line:#303030;--field:#1C1C1C;--chip:#333333;--u-btn2:#2C2C2C;--u-btn2-line:#444444;--mine:#4A3D22;--ok:#3FB950;color-scheme:dark}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:var(--bg);color:var(--text);font:15px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans","Noto Sans CJK SC","Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%}
button{font:inherit;color:inherit}
svg{display:block}
#app{display:flex;flex-direction:column;height:100vh;height:100dvh}
.bn{flex:none;display:flex;align-items:center;gap:10px;padding:8px 16px;padding-top:max(8px,env(safe-area-inset-top));background:var(--u-gold-bg);border-bottom:1px solid var(--line);font-size:13px;color:var(--u-gold-tx)}
.bn .bt{flex:1;min-width:0;line-height:1.35}
.bn .bt b{font-weight:600}
.ubtn{flex:none;display:inline-flex;align-items:center;justify-content:center;height:var(--u-h-sm);padding:0 14px;border-radius:var(--u-r-btn-sm);border:0;background:var(--u-gold);color:var(--u-on-gold);font-size:14px;font-weight:600;text-decoration:none;cursor:pointer;white-space:nowrap}
.ubtn2{background:var(--u-btn2);color:var(--text);border:1px solid var(--u-btn2-line)}
.body{flex:1;min-height:0;display:flex}
.side{width:320px;flex:none;display:flex;flex-direction:column;background:var(--list);border-right:1px solid var(--line);min-height:0}
.shd{display:flex;align-items:center;gap:10px;height:var(--u-bar);padding:0 16px;font-weight:600;font-size:17px;flex:none}
.shd small{font-weight:400;font-size:12px;color:var(--sub)}
.tip{margin:0 12px 8px;padding:10px 12px;border-radius:var(--u-r-input);background:var(--field);color:var(--sub);font-size:12.5px;line-height:1.5}
.list{flex:1;min-height:0;overflow-y:auto}
.ss{display:flex;gap:12px;align-items:center;width:100%;min-height:72px;padding:12px 16px;border:0;background:none;text-align:left;cursor:pointer;position:relative}
.ss.on{background:var(--chip)}
.ss .sm{flex:1;min-width:0;display:flex;flex-direction:column}
.ss .sn{display:flex;gap:6px;align-items:center;font-weight:500}
.ss .sn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ss .sp{display:block;color:var(--u-sub2);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ss .st{color:var(--u-time);font-size:12px;align-self:flex-start;margin-top:2px}
.av{flex:none;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:16px;background:var(--chip);color:var(--text);position:relative}
.av.ai{background:var(--u-gold-bg);color:var(--u-gold-tx)}
.av.sm{width:36px;height:36px;font-size:14px}
.av.xs{width:24px;height:24px;font-size:11px}
.av .on{position:absolute;right:0;bottom:0;width:10px;height:10px;border-radius:50%;background:var(--ok);border:2px solid var(--list)}
.av.grp{border-radius:12px}
.tag{display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:var(--u-r-tag);font-size:11px;font-weight:500;background:var(--u-gold-bg);color:var(--u-gold-tx);white-space:nowrap}
.tag.g{background:var(--chip);color:var(--sub)}
.main{flex:1;min-width:0;display:flex;flex-direction:column;background:var(--chat);min-height:0}
.chd{flex:none;display:flex;align-items:center;gap:8px;height:var(--u-bar);padding:0 12px;border-bottom:1px solid var(--line);background:var(--bg)}
.chd .cn{flex:1;min-width:0;font-weight:600;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chd .cn small{display:block;font-weight:400;font-size:11px;color:var(--sub);line-height:1.2}
.ib{flex:none;display:inline-flex;align-items:center;justify-content:center;width:var(--u-h-sm);height:var(--u-h-sm);border-radius:50%;border:0;background:none;color:var(--text);cursor:pointer}
.ib.gold{color:var(--u-gold)}
.msgs{flex:1;min-height:0;overflow-y:auto;padding:14px 12px 20px}
.m{display:flex;gap:10px;margin:0 0 14px;animation:mi .25s ease-out}
.m .mb{min-width:0;max-width:min(78%,560px)}
.m .mn{display:flex;gap:6px;align-items:center;font-size:12px;color:var(--sub);margin:0 0 3px}
.m .bub{background:var(--bubble);border-radius:4px 14px 14px 14px;padding:9px 12px;white-space:pre-wrap;word-break:break-word;line-height:1.55}
.m.me{flex-direction:row-reverse}.m.me .mn{justify-content:flex-end}.m.me .bub{background:var(--mine);border-radius:14px 4px 14px 14px}
.at{color:var(--u-gold-tx);font-weight:600}
.tn{display:inline-block;padding:0 5px;border-radius:var(--u-r-tag);background:var(--u-gold-bg);color:var(--u-gold-tx);font-weight:600;font-size:.92em}
.fc{display:flex;gap:10px;align-items:center;margin-top:6px;padding:10px 12px;border-radius:var(--u-r-input);background:var(--bubble);border:1px solid var(--line);cursor:pointer;width:100%;text-align:left;max-width:300px}
.fc .fi{flex:none;width:36px;height:36px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:var(--u-gold-bg);color:var(--u-gold-tx)}
.fc b{display:block;font-weight:500;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fc small{color:var(--sub);font-size:12px}
.sys{text-align:center;margin:4px 0 14px;animation:mi .25s ease-out}
.sys span{display:inline-block;padding:3px 10px;border-radius:10px;background:var(--chip);color:var(--sub);font-size:12px}
.typ{display:flex;gap:8px;align-items:center;color:var(--sub);font-size:12px;margin:0 0 12px 46px}
.dots{display:inline-flex;gap:3px}.dots i{width:6px;height:6px;border-radius:50%;background:var(--sub);animation:dt 1s infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}
@keyframes dt{0%,80%,100%{opacity:.25}40%{opacity:1}}
@keyframes mi{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.m,.sys{animation:none}.dots i{animation:none}}
.inb{flex:none;display:flex;gap:6px;align-items:center;padding:8px 10px;padding-bottom:max(8px,env(safe-area-inset-bottom));border-top:1px solid var(--line);background:var(--bg)}
.inb .fld{flex:1;min-width:0;height:var(--u-h-input);border-radius:var(--u-r-input);border:1px solid var(--line);background:var(--field);color:var(--sub);padding:0 12px;text-align:left;cursor:pointer;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.empty{flex:1;display:flex;align-items:center;justify-content:center;color:var(--sub)}
.todo{width:340px;flex:none;border-left:1px solid var(--line);background:var(--list);display:flex;flex-direction:column;min-height:0}
.todo .tl{flex:1;min-height:0;overflow-y:auto;padding:4px 12px 16px}
.col h4{display:flex;gap:6px;align-items:center;margin:14px 2px 8px;font-size:13px;color:var(--sub);font-weight:600}
.col h4 em{font-style:normal;font-weight:500;color:var(--u-time)}
.tc{min-width:0;overflow:hidden;padding:10px 12px;border-radius:var(--u-r-input);background:var(--field);border:1px solid var(--line);margin:0 0 8px;transition:background .3s}
.tc .tt{overflow-wrap:anywhere;font-size:14px;line-height:1.45}
.tc .tm{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px;font-size:12px;color:var(--sub)}
.tc.k-doing{border-color:var(--u-gold);background:var(--u-gold-bg)}
.tc.k-done .tt{color:var(--sub);text-decoration:line-through}
.tc.fresh{animation:mi .3s ease-out}
.mem{padding:6px 0}
.mr{display:flex;gap:12px;align-items:center;padding:10px 16px}
.mr .mt{flex:1;min-width:0}.mr .mt b{font-weight:500;margin-right:6px}.mr .mt small{display:block;color:var(--sub);font-size:12.5px}
.tabs{display:none}
.pane{display:none;flex:1;min-height:0;flex-direction:column;background:var(--list)}
.pane.on{display:flex}
.toast{position:fixed;inset:0;background:var(--u-scrim);display:none;align-items:flex-end;justify-content:center;z-index:20}
.toast.on{display:flex}
.sheet{width:100%;max-width:420px;background:var(--list);border-radius:var(--u-r-card) var(--u-r-card) 0 0;padding:22px 20px;padding-bottom:max(22px,env(safe-area-inset-bottom));text-align:center}
.sheet .si{width:52px;height:52px;margin:0 auto 10px;border-radius:50%;background:var(--u-gold-bg);color:var(--u-gold);display:flex;align-items:center;justify-content:center}
.sheet h3{margin:0 0 6px;font-size:17px}
.sheet p{margin:0 0 18px;color:var(--sub);font-size:14px}
.sheet .ubtn{display:flex;width:100%;height:var(--u-h-lg);border-radius:var(--u-r-btn);font-size:16px;margin-bottom:10px}
@media (min-width:760px){.toast{align-items:center}.sheet{border-radius:var(--u-r-card)}}
@media (max-width:1099px){.todo{display:none}}
@media (max-width:759px){
 .side{width:auto;flex:1;min-width:0;border-right:0}
 #app.v-todo .body,#app.v-members .body{display:none}
 .bn .bt b,.bn .bt .sep{display:none}
 .main{display:none}
 #app.inchat .side{display:none}#app.inchat .main{display:flex}
 #app.inchat .tabs{display:none!important}
 .tabs{display:flex;flex:none;border-top:1px solid var(--line);background:var(--bg);padding-bottom:env(safe-area-inset-bottom)}
 .tabs button{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 0 6px;border:0;background:none;color:var(--sub);font-size:11px;cursor:pointer}
 .tabs button.on{color:var(--u-gold)}
 #app.v-todo .side,#app.v-members .side{display:none}
 .bn .bt{font-size:12.5px}
}
@media (max-width:759px){.mob-hide{display:none!important}}
@media (min-width:760px){.dsk-hide{display:none!important}.pane{position:fixed;inset:0;z-index:10}.pane .phd{display:flex}}
.phd{flex:none;display:flex;align-items:center;gap:8px;height:var(--u-bar);padding:0 12px;border-bottom:1px solid var(--line);font-weight:600}
</style></head><body>
<div id="app"></div>
<div id="toast" class="toast" role="dialog" aria-modal="true" aria-labelledby="tsh"><div class="sheet"><div class="si">${icons.bot}</div><h3 id="tsh">${escH(ui.readonly)}</h3><p>${escH(ui.readonlySub)}</p><a class="ubtn" id="tgo" href="${escH(href)}">${escH(ui.cta)}</a><button type="button" class="ubtn ubtn2" id="tkeep">${escH(ui.keep)}</button></div></div>
<script>
"use strict";
const D=${jsonInScript(demoFixture(lang))};
const U=${jsonInScript(ui)};
const I=${jsonInScript(icons)};
const HREF=${jsonInScript(href)};
const Q=new URLSearchParams(location.search);
(function(){const t=Q.get("theme");if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t)})();
const ME="lin";
const M={};D.members.forEach(m=>M[m.id]=m);
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const fmt=(s,a)=>String(s).split("%1").join(a);
const chat=id=>D.chats.find(c=>c.id===id);
const PC=chat(D.playChat);
let cur=null,view="chats",shown=0,timer=null,typingFrom="";
{const s=Number(Q.get("step"));if(Q.has("step")&&s>=0)shown=Math.min(s,PC.msgs.length);else if(Q.get("play")==="0")shown=PC.msgs.length}
const fresh=new Set();
function rich(t){return esc(t).replace(/\\{@([a-z-]+)\\}/g,(_,id)=>'<span class="at">@'+esc(M[id]?M[id].name:id)+'</span>').replace(/\\{#(\\d+)\\}/g,'<span class="tn">#$1</span>')}
function plain(t){return String(t).replace(/\\{@([a-z-]+)\\}/g,(_,id)=>"@"+(M[id]?M[id].name:id)).replace(/\\{#(\\d+)\\}/g,"#$1")}
function initial(n){return esc(Array.from(String(n).replace(/\\s*AI$/,""))[0]||"?")}
function av(id,cls){const m=M[id];if(!m)return"";return '<span class="av '+(m.kind==="ai"?"ai ":"")+(cls||"")+'">'+(m.kind==="ai"?I.bot:initial(m.name))+'</span>'}
function tagOf(m){return m.kind==="ai"?'<span class="tag">'+esc(m.engine)+'</span>':m.kind==="owner"?'<span class="tag g">'+esc(U.owner)+'</span>':'<span class="tag g">'+esc(U.human)+'</span>'}
function msgsOf(c){return c.id===PC.id?c.msgs.slice(0,shown):c.msgs}
function lastOf(c){const a=c.id===PC.id&&shown===0?c.msgs:msgsOf(c);const x=a[a.length-1];if(!x)return{p:"",t:""};return{p:(x.sys?"":(M[x.from]?M[x.from].name+": ":""))+plain(x.text),t:x.t}}
function chatAv(c){if(c.kind==="dm")return av(c.members.find(x=>x!==ME));return '<span class="av grp">'+initial(c.name)+'</span>'}
function sideHtml(){return '<div class="shd"><span style="flex:1;min-width:0">'+esc(D.team)+' <small>'+esc(U.chats)+'</small></span><button type="button" class="ib mob-hide" data-view="todo" title="'+esc(U.todos)+'" aria-label="'+esc(U.todos)+'">'+I.todo+'</button><button type="button" class="ib mob-hide" data-view="members" title="'+esc(U.members)+'" aria-label="'+esc(U.members)+'">'+I.users+'</button></div><div class="tip">'+esc(U.tip)+'</div><div class="list">'+D.chats.map(c=>{const l=lastOf(c);return '<button type="button" class="ss'+(cur===c.id?" on":"")+'" data-c="'+c.id+'">'+chatAv(c)+'<span class="sm"><span class="sn"><span>'+esc(c.name)+'</span>'+(c.kind==="dm"?tagOf(M[c.members.find(x=>x!==ME)]):'')+'</span><span class="sp">'+esc(l.p)+'</span></span><span class="st">'+esc(l.t)+'</span></button>'}).join("")+'</div>'}
function fileHtml(f){return '<button type="button" class="fc" data-ro="1">'+'<span class="fi">'+I.file+'</span><span style="min-width:0"><b>'+esc(f.name)+'</b><small>'+esc(f.size)+'</small></span></button>'}
function msgHtml(x,i,c){const isNew=fresh.has(c.id+":"+i);if(x.sys)return '<div class="sys"'+(isNew?'':' style="animation:none"')+'><span>'+rich(x.text)+'</span></div>';const m=M[x.from]||{name:x.from,kind:"human"};const me=x.from===ME;
 return '<div class="m'+(me?" me":"")+'"'+(isNew?'':' style="animation:none"')+'>'+av(x.from,"sm")+'<div class="mb"><div class="mn">'+(me?'<span>'+esc(x.t)+'</span>'+tagOf(m)+'<span>'+esc(m.name)+'</span>':'<span>'+esc(m.name)+'</span>'+tagOf(m)+'<span>'+esc(x.t)+'</span>')+'</div><div class="bub">'+rich(x.text)+'</div>'+(x.file?fileHtml(x.file):'')+'</div></div>'}
function mainHtml(){const c=chat(cur);if(!c)return '<div class="empty">'+esc(U.pick)+'</div>';
 const sub=c.kind==="dm"?esc(U.dm):esc(fmt(U.nMembers,String(c.members.length)));
 const a=msgsOf(c);
 return '<div class="chd"><button type="button" class="ib dsk-hide" data-back="1" aria-label="'+esc(U.back)+'">'+I.back+'</button><div class="cn">'+esc(c.name)+'<small>'+sub+'</small></div>'+(c.id===PC.id?'<button type="button" class="ib gold" data-replay="1" title="'+esc(U.replay)+'" aria-label="'+esc(U.replay)+'">'+I.replay+'</button>':'<span class="ib"></span>')+'</div>'
  +'<div class="msgs" id="msgs">'+a.map((x,i)=>msgHtml(x,i,c)).join("")+(typingFrom&&c.id===PC.id?'<div class="typ"><span class="dots"><i></i><i></i><i></i></span>'+esc(fmt(U.typing,M[typingFrom].name))+'</div>':'')+'</div>'
  +'<div class="inb"><button type="button" class="ib" data-ro="1" aria-label="mic">'+I.mic+'</button><button type="button" class="fld" data-ro="1">'+esc(U.inputPh)+'</button><button type="button" class="ib" data-ro="1" aria-label="+">'+I.plus+'</button></div>'}
function tState(x){if(x.state)return x.state;if(shown>=x.done)return "done";if(shown>=x.doing)return "doing";return "todo"}
function todoHtml(){const vis=D.todos.filter(x=>x.state||shown>=x.at);const cols=[["doing",U.colDoing],["todo",U.colTodo],["done",U.colDone]];
 return '<div class="tl">'+cols.map(([k,n])=>{const a=vis.filter(x=>tState(x)===k);return '<div class="col"><h4>'+esc(n)+' <em>'+a.length+'</em></h4>'+a.map(x=>{const m=M[x.who];const ch=chat(x.chat);return '<div class="tc k-'+k+(fresh.has("t"+x.no+k)?" fresh":"")+'"><div class="tt"><span class="tn">#'+x.no+'</span> '+esc(x.title)+'</div><div class="tm">'+av(x.who,"xs")+'<span>'+esc(m.name)+'</span>'+tagOf(m)+'<span style="margin-left:auto">'+esc(fmt(U.from,ch?ch.name:""))+'</span></div></div>'}).join("")+'</div>'}).join("")+'</div>'}
function memHtml(){return '<div class="list mem">'+D.members.map(m=>{const t=D.todos.find(x=>x.who===m.id&&tState(x)==="doing"&&(x.state||shown>=x.at));return '<div class="mr">'+av(m.id).replace("</span>",'<i class="on"></i></span>')+'<div class="mt"><b>'+esc(m.name)+'</b>'+tagOf(m)+'<small>'+esc(m.role)+' · '+esc(t?fmt(U.working,"#"+t.no):U.online)+'</small></div></div>'}).join("")+'</div>'}
function draw(){const A=document.getElementById("app");const keep=document.getElementById("msgs");const atEnd=!keep||keep.scrollTop+keep.clientHeight>=keep.scrollHeight-40;
 A.className=(cur?"inchat ":"")+"v-"+view;
 A.innerHTML='<div class="bn"><span class="bt"><b>'+esc(U.title)+'</b><span class="sep"> · </span>'+esc(U.banner)+'</span><a class="ubtn" href="'+esc(HREF)+'">'+esc(U.cta)+'</a></div>'
  +'<div class="body"><aside class="side">'+sideHtml()+'</aside><main class="main">'+mainHtml()+'</main><aside class="todo"><div class="shd">'+esc(U.todos)+'</div>'+todoHtml()+'</aside></div>'
  +'<div class="pane'+(view==="todo"?" on":"")+'"><div class="phd"><button type="button" class="ib" data-view="chats" aria-label="'+esc(U.back)+'">'+I.back+'</button>'+esc(U.todos)+'</div>'+todoHtml()+'</div>'
  +'<div class="pane'+(view==="members"?" on":"")+'"><div class="phd"><button type="button" class="ib" data-view="chats" aria-label="'+esc(U.back)+'">'+I.back+'</button>'+esc(U.members)+'</div>'+memHtml()+'</div>'
  +'<nav class="tabs">'+[["chats","chat",U.chats],["todo","todo",U.todos],["members","users",U.members]].map(([k,i,n])=>'<button type="button" data-view="'+k+'" class="'+(view===k?"on":"")+'">'+I[i]+'<span>'+esc(n)+'</span></button>').join("")+'</nav>';
 const ms=document.getElementById("msgs");if(ms&&atEnd)ms.scrollTop=ms.scrollHeight;fresh.clear()}
function ro(){const t=document.getElementById("toast");t.classList.add("on");setTimeout(()=>{try{document.getElementById("tkeep").focus()}catch(e){}},30)}
document.getElementById("tkeep").onclick=()=>document.getElementById("toast").classList.remove("on");
document.getElementById("toast").addEventListener("click",e=>{if(e.target.id==="toast")e.target.classList.remove("on")});
document.addEventListener("keydown",e=>{if(e.key==="Escape")document.getElementById("toast").classList.remove("on")});
function stop(){if(timer){clearTimeout(timer);timer=null}typingFrom=""}
function play(from){stop();shown=from;draw();const step=()=>{if(shown>=PC.msgs.length){typingFrom="";draw();return}const nx=PC.msgs[shown];
  const go=()=>{typingFrom="";const before=D.todos.map(x=>x.no+tState(x));shown++;fresh.add(PC.id+":"+(shown-1));D.todos.forEach(x=>{if(before.indexOf(x.no+tState(x))<0)fresh.add("t"+x.no+tState(x))});draw();timer=setTimeout(step,nx.sys?900:1500)};
  if(!nx.sys&&nx.from!==ME&&cur===PC.id){typingFrom=nx.from;draw();timer=setTimeout(go,1100)}else go()};
 timer=setTimeout(step,600)}
document.addEventListener("click",e=>{const b=e.target.closest("button,a");if(!b)return;
 if(b.dataset.ro){e.preventDefault();ro();return}
 if(b.dataset.c){cur=b.dataset.c;view="chats";draw();if(cur===PC.id&&shown===0)play(0);return}
 if(b.dataset.back){cur=null;draw();return}
 if(b.dataset.view){view=b.dataset.view;if(view!=="chats"&&!window.matchMedia("(min-width:760px)").matches)cur=null;draw();return}
 if(b.dataset.replay){play(0);return}});
(function init(){const c=Q.get("c");const v=Q.get("v");
 if(v==="todo"||v==="members")view=v;
 if(c&&chat(c))cur=c;else if(!c&&window.matchMedia("(min-width:760px)").matches)cur=PC.id;
 if(Q.get("ro")==="1")setTimeout(ro,0);
 if(cur===PC.id&&!Q.has("step")&&Q.get("play")!=="0"){play(0);return}
 draw()})();
</script>
</body></html>`;
}
