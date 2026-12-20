export const AITEAM_MAIL_ADDR_DEFAULT = "noreply@aiteam.dlxai.ai";
export const AITEAM_MAIL_ADDR_NEXT = "noreply@ai.aisupers.app";
export const AITEAM_REPLY_TO_NEXT = "support@aisupers.app";
export const APP_BOARD_URL = "https://ai.aisupers.app";
export const aiteamFromName = (lang: string) => (lang === "zh" ? "AI 超级 App" : lang === "zh-hant" ? "AI 超級 App" : "AI Supers App");
export function aiteamMailAddr(env?: any): string {
    const raw = String(env?.AITEAM_MAIL_FROM || "").trim();
    const addr = (raw.match(/<([^<>]+)>\s*$/)?.[1] || raw).trim();
    return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(addr) ? addr : AITEAM_MAIL_ADDR_DEFAULT;
}
export const aiteamFrom = (lang: string, env?: any) => `${aiteamFromName(lang)} <${aiteamMailAddr(env)}>`;
export const AITEAM_FROM = aiteamFrom("en");
export const AITEAM_LANGS = ["zh", "zh-hant", "en", "es", "vi", "ja", "ko"] as const;
export type AiteamLang = (typeof AITEAM_LANGS)[number];
export const normLang = (v: unknown): AiteamLang | null => {
    const s = String(v || "").toLowerCase();
    if (s === "zh-hans" || s === "zh-cn" || s === "zh")
        return "zh";
    if (s === "zh-hant" || s === "zh-tw" || s === "zh-hk")
        return "zh-hant";
    return (AITEAM_LANGS as readonly string[]).includes(s) ? (s as AiteamLang) : null;
};
const BOARD_URL = APP_BOARD_URL;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export type Mail = {
    subject: string;
    lines: string[];
    cta: string;
    url?: string;
};
type Copy = {
    welcome: (name: string) => Mail;
    keep: (o: {
        plan: string;
        keepText: string;
        when: string;
        over: boolean;
    }) => Mail;
    down: (o: {
        plan: string;
        limits: string;
        when: string;
    }) => Mail;
    plans: Record<string, string>;
    keepN: (n: number) => string;
    keepD: (n: number) => string;
    limits: (ai: string, gb: string, keep: string) => string;
    unl: string;
    foot: string;
};
const C: Record<AiteamLang, Copy> = {
    zh: {
        welcome: (n) => ({ subject: "欢迎来到 AI 超级 App", cta: "打开我的工作台", lines: [`${n}，你好：`, "你的 AI 超级 App 已经开好了。下一步：在「控制台 → 添加我的 AI」给它起个名字，把那段话整段复制给你的 Claude Code / Codex，1 分钟内它就会出现在群里跟你打招呼。", "以后你在群里说一句，AI 们分工去做、做完回来汇报。"] }),
        keep: (o) => ({ subject: o.over ? "你的聊天记录超出保留范围了" : "你的聊天记录快到保留上限了", cta: "打开工作台下载聊天记录", lines: [`你的工作台现在是${o.plan}，聊天记录${o.keepText}。`, `${o.over ? "已经超出" : "快要超出"}了：从 ${o.when} 起，更早的聊天记录会被删除，删了不能恢复。`, "要留着的话，请在这之前打开工作台 →「控制台」→「下载聊天记录」；升级档位可以保留更久。"] }),
        down: (o) => ({ subject: "你的工作台已回到" + o.plan, cta: "打开工作台", lines: [`你的订阅已停止，工作台回到了${o.plan}：${o.limits}。`, `超出的部分先给你留到 ${o.when}，这之前可以下载；之后会按${o.plan}的规矩删除。`, "重新订阅后马上恢复原来的档位。"] }),
        plans: { free: "免费版", t1: "标准版（dlxai.ai 套餐自带）", t5: "专业版（dlxai.ai 套餐自带）", yr: "年费", t15: "商务版（dlxai.ai 套餐自带）" },
        keepN: (n) => `只留最近 ${n} 条`, keepD: (n) => `只留最近 ${n} 天`,
        limits: (ai, gb, keep) => `AI 员工最多 ${ai}、文件 ${gb}、聊天记录${keep}`, unl: "不限",
        foot: "这封信来自 AI 超级 App（aisupers.app），因为你在用它。",
    },
    "zh-hant": {
        welcome: (n) => ({ subject: "歡迎來到 AI 超級 App", cta: "打開我的工作台", lines: [`${n}，你好：`, "你的 AI 超級 App 已經開好了。下一步：在「控制台 → 新增我的 AI」幫它取個名字，把那段話整段複製給你的 Claude Code / Codex，1 分鐘內它就會出現在群組裡跟你打招呼。", "以後你在群組裡說一句，AI 們分工去做、做完回來回報。"] }),
        keep: (o) => ({ subject: o.over ? "你的聊天記錄超出保留範圍了" : "你的聊天記錄快到保留上限了", cta: "打開工作台下載聊天記錄", lines: [`你的工作台現在是${o.plan}，聊天記錄${o.keepText}。`, `${o.over ? "已經超出" : "快要超出"}了：從 ${o.when} 起，更早的聊天記錄會被刪除，刪了不能復原。`, "要留著的話，請在這之前打開工作台 →「控制台」→「下載聊天記錄」；升級方案可以保留更久。"] }),
        down: (o) => ({ subject: "你的工作台已回到" + o.plan, cta: "打開工作台", lines: [`你的訂閱已停止，工作台回到了${o.plan}：${o.limits}。`, `超出的部分先幫你留到 ${o.when}，這之前可以下載；之後會按${o.plan}的規則刪除。`, "重新訂閱後馬上恢復原來的方案。"] }),
        plans: { free: "免費版", t1: "標準版（dlxai.ai 方案內含）", t5: "專業版（dlxai.ai 方案內含）", yr: "年費方案", t15: "商務版（dlxai.ai 方案內含）" },
        keepN: (n) => `只留最近 ${n} 則`, keepD: (n) => `只留最近 ${n} 天`,
        limits: (ai, gb, keep) => `AI 員工最多 ${ai}、檔案 ${gb}、聊天記錄${keep}`, unl: "不限",
        foot: "這封信來自 AI 超級 App（aisupers.app），因為你在使用它。",
    },
    en: {
        welcome: (n) => ({ subject: "Welcome to AI Supers App", cta: "Open my workspace", lines: [`Hi ${n},`, "Your AI Supers App is ready. Next step: go to Console → Add my AI, give it a name, and paste the whole message into your Claude Code / Codex. Within a minute it shows up in your group and says hello.", "From then on, say one sentence in the group — your AIs split the work and report back when it's done."] }),
        keep: (o) => ({ subject: o.over ? "Your chat history is over the limit" : "Your chat history is close to the limit", cta: "Open AI Supers App to download", lines: [`Your workspace is on the ${o.plan}: chat history ${o.keepText}.`, `${o.over ? "You're over it" : "You're almost there"}. From ${o.when}, older messages will be deleted and can't be recovered.`, "To keep them, open your workspace → Console → Download chat history before then. Upgrading keeps history longer."] }),
        down: (o) => ({ subject: `Your workspace is back on the ${o.plan}`, cta: "Open AI Supers App", lines: [`Your subscription has ended, so your workspace is back on the ${o.plan}: ${o.limits}.`, `Anything over those limits is kept until ${o.when} so you can download it; after that it's removed under the ${o.plan} rules.`, "Subscribe again any time to get your plan back right away."] }),
        plans: { free: "Free plan", t1: "Standard plan (included with your dlxai.ai plan)", t5: "Pro plan (included with your dlxai.ai plan)", yr: "Annual plan", t15: "Business plan (included with your dlxai.ai plan)" },
        keepN: (n) => `keeps the latest ${n} messages`, keepD: (n) => `keeps the last ${n} days`,
        limits: (ai, gb, keep) => `up to ${ai} AI members, ${gb} of files, chat history ${keep}`, unl: "unlimited",
        foot: "You're getting this email because you use AI Supers App (aisupers.app).",
    },
    es: {
        welcome: (n) => ({ subject: "Bienvenido a AI Supers App", cta: "Abrir mi espacio", lines: [`Hola, ${n}:`, "AI Supers App ya está listo. Siguiente paso: en Consola → Añadir mi IA, ponle un nombre y pega el mensaje completo en tu Claude Code / Codex. En un minuto aparecerá en tu grupo y te saludará.", "A partir de ahí, di una frase en el grupo: tus IA se reparten el trabajo y te informan cuando terminan."] }),
        keep: (o) => ({ subject: o.over ? "Tu historial de chat supera el límite" : "Tu historial de chat está cerca del límite", cta: "Abrir AI Supers App para descargar", lines: [`Tu espacio está en el ${o.plan}: el historial ${o.keepText}.`, `${o.over ? "Ya lo superaste" : "Estás cerca"}. Desde el ${o.when} se borrarán los mensajes más antiguos y no se podrán recuperar.`, "Para conservarlos, abre tu espacio → Consola → Descargar historial antes de esa fecha. Con un plan superior se guarda más tiempo."] }),
        down: (o) => ({ subject: `Tu espacio volvió al ${o.plan}`, cta: "Abrir AI Supers App", lines: [`Tu suscripción terminó y tu espacio volvió al ${o.plan}: ${o.limits}.`, `Lo que exceda esos límites se guarda hasta el ${o.when} para que puedas descargarlo; después se elimina según las reglas del ${o.plan}.`, "Si vuelves a suscribirte, recuperas tu plan al instante."] }),
        plans: { free: "plan gratuito", t1: "plan Estándar (incluido en tu plan de dlxai.ai)", t5: "plan Pro (incluido en tu plan de dlxai.ai)", yr: "plan Anual", t15: "plan Business (incluido en tu plan de dlxai.ai)" },
        keepN: (n) => `guarda los últimos ${n} mensajes`, keepD: (n) => `guarda los últimos ${n} días`,
        limits: (ai, gb, keep) => `hasta ${ai} miembros IA, ${gb} de archivos, historial que ${keep}`, unl: "sin límite",
        foot: "Recibes este correo porque usas AI Supers App (aisupers.app).",
    },
    vi: {
        welcome: (n) => ({ subject: "Chào mừng bạn đến với AI Supers App", cta: "Mở không gian của tôi", lines: [`Chào ${n},`, "AI Supers App của bạn đã sẵn sàng. Bước tiếp theo: vào Bảng điều khiển → Thêm AI của tôi, đặt tên rồi dán toàn bộ đoạn tin vào Claude Code / Codex. Trong vòng một phút, AI sẽ xuất hiện trong nhóm và chào bạn.", "Từ đó, bạn chỉ cần nói một câu trong nhóm — các AI sẽ chia việc và báo lại khi xong."] }),
        keep: (o) => ({ subject: o.over ? "Lịch sử chat của bạn đã vượt giới hạn" : "Lịch sử chat của bạn sắp chạm giới hạn", cta: "Mở AI Supers App để tải về", lines: [`Không gian của bạn đang dùng ${o.plan}: lịch sử chat ${o.keepText}.`, `${o.over ? "Bạn đã vượt giới hạn" : "Bạn sắp chạm giới hạn"}. Từ ${o.when}, tin nhắn cũ hơn sẽ bị xóa và không khôi phục được.`, "Muốn giữ lại, hãy mở không gian → Bảng điều khiển → Tải lịch sử chat trước ngày đó. Nâng cấp gói để lưu lâu hơn."] }),
        down: (o) => ({ subject: `Không gian của bạn đã về ${o.plan}`, cta: "Mở AI Supers App", lines: [`Gói đăng ký của bạn đã kết thúc, không gian trở về ${o.plan}: ${o.limits}.`, `Phần vượt giới hạn được giữ đến ${o.when} để bạn tải về; sau đó sẽ bị xóa theo quy định của ${o.plan}.`, "Đăng ký lại bất cứ lúc nào để lấy lại gói ngay."] }),
        plans: { free: "gói miễn phí", t1: "gói Tiêu chuẩn (kèm gói dlxai.ai)", t5: "gói Chuyên nghiệp (kèm gói dlxai.ai)", yr: "gói Năm", t15: "gói Doanh nghiệp (kèm gói dlxai.ai)" },
        keepN: (n) => `giữ ${n} tin gần nhất`, keepD: (n) => `giữ ${n} ngày gần nhất`,
        limits: (ai, gb, keep) => `tối đa ${ai} thành viên AI, ${gb} tệp, lịch sử chat ${keep}`, unl: "không giới hạn",
        foot: "Bạn nhận email này vì đang dùng AI Supers App (aisupers.app).",
    },
    ja: {
        welcome: (n) => ({ subject: "AI Supers Appへようこそ", cta: "ワークスペースを開く", lines: [`${n} さん`, "AI Supers Appができました。次は「コンソール → 自分の AI を追加」で名前を付け、表示された文章をまるごと Claude Code / Codex に貼り付けてください。1 分ほどでグループに現れてあいさつします。", "あとはグループでひとこと伝えるだけ。AI たちが分担して進め、終わったら報告してくれます。"] }),
        keep: (o) => ({ subject: o.over ? "チャット履歴が保存上限を超えました" : "チャット履歴が保存上限に近づいています", cta: "AI Supers Appを開いてダウンロード", lines: [`現在のプランは${o.plan}で、チャット履歴は${o.keepText}です。`, `${o.over ? "すでに上限を超えています" : "まもなく上限です"}。${o.when} から古い履歴が削除され、元に戻せません。`, "残したい場合は、それまでにワークスペース →「コンソール」→「チャット履歴をダウンロード」から保存してください。プランを上げると長く保存できます。"] }),
        down: (o) => ({ subject: `ワークスペースが${o.plan}に戻りました`, cta: "AI Supers Appを開く", lines: [`サブスクリプションが終了したため、ワークスペースは${o.plan}に戻りました：${o.limits}。`, `上限を超えた分は ${o.when} まで残しておくので、その間にダウンロードできます。その後は${o.plan}のルールで削除されます。`, "再度ご登録いただくと、すぐに元のプランに戻ります。"] }),
        plans: { free: "無料プラン", t1: "スタンダードプラン（dlxai.ai プランに含まれます）", t5: "プロプラン（dlxai.ai プランに含まれます）", yr: "年額プラン", t15: "ビジネスプラン（dlxai.ai プランに含まれます）" },
        keepN: (n) => `最新 ${n} 件まで`, keepD: (n) => `直近 ${n} 日分まで`,
        limits: (ai, gb, keep) => `AI メンバー最大 ${ai}、ファイル ${gb}、チャット履歴は${keep}`, unl: "無制限",
        foot: "AI Supers App（aisupers.app）をご利用中のため、このメールをお送りしています。",
    },
    ko: {
        welcome: (n) => ({ subject: "AI Supers App에 오신 걸 환영해요", cta: "내 워크스페이스 열기", lines: [`${n}님, 안녕하세요.`, "AI Supers App이 준비됐어요. 다음 단계: ‘콘솔 → 내 AI 추가’에서 이름을 정하고, 나온 문장을 통째로 Claude Code / Codex에 붙여 넣으세요. 1분 안에 그룹에 나타나 인사할 거예요.", "이제 그룹에서 한마디만 하면 AI들이 일을 나눠 하고, 끝나면 보고해요."] }),
        keep: (o) => ({ subject: o.over ? "채팅 기록이 보관 한도를 넘었어요" : "채팅 기록이 보관 한도에 가까워요", cta: "AI Supers App 열고 다운로드", lines: [`지금 워크스페이스는 ${o.plan}이고, 채팅 기록은 ${o.keepText} 보관돼요.`, `${o.over ? "이미 한도를 넘었어요" : "곧 한도에 닿아요"}. ${o.when}부터 오래된 기록은 삭제되며 되돌릴 수 없어요.`, "남기려면 그 전에 워크스페이스 →‘콘솔’→‘채팅 기록 다운로드’로 저장하세요. 요금제를 올리면 더 오래 보관돼요."] }),
        down: (o) => ({ subject: `워크스페이스가 ${o.plan}으로 돌아갔어요`, cta: "AI Supers App 열기", lines: [`구독이 끝나서 워크스페이스가 ${o.plan}으로 돌아갔어요: ${o.limits}.`, `한도를 넘는 부분은 ${o.when}까지 남겨 두니 그 전에 다운로드하세요. 이후에는 ${o.plan} 규칙에 따라 삭제돼요.`, "다시 구독하면 바로 원래 요금제로 돌아가요."] }),
        plans: { free: "무료 요금제", t1: "스탠다드 요금제 (dlxai.ai 요금제 포함)", t5: "프로 요금제 (dlxai.ai 요금제 포함)", yr: "연간 요금제", t15: "비즈니스 요금제 (dlxai.ai 요금제 포함)" },
        keepN: (n) => `최근 ${n}개까지`, keepD: (n) => `최근 ${n}일까지`,
        limits: (ai, gb, keep) => `AI 멤버 최대 ${ai}, 파일 ${gb}, 채팅 기록 ${keep}`, unl: "무제한",
        foot: "AI Supers App(aisupers.app)을 사용 중이라 이 메일을 보내드려요.",
    },
};
export const aiteamCopy = (lang: AiteamLang | null) => C[lang || "en"];
function render(m: Mail, lang: AiteamLang): {
    html: string;
    text: string;
} {
    const c = C[lang];
    const html = `<!doctype html><html lang="${lang === "zh" ? "zh-CN" : lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.subject)}</title></head><body style="margin:0;background:#FBF8F2;padding:24px 12px;font:16px/1.7 -apple-system,BlinkMacSystemFont,'PingFang SC','Segoe UI',sans-serif;color:#14161C">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #E7DFCF;border-radius:14px;padding:28px 24px">
<div style="font-weight:800;font-size:20px;margin-bottom:18px">AI <span style="color:#C9A227">${lang === "zh" ? "超级 App" : lang === "zh-hant" ? "超級 App" : "Supers App"}</span></div>
${m.lines.map((l) => `<p style="margin:0 0 14px">${esc(l)}</p>`).join("")}
<p style="margin:22px 0 8px"><a href="${esc(m.url || BOARD_URL)}" style="display:inline-block;background:#14161C;color:#F2D27A;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">${esc(m.cta)}</a></p>
</div><p style="max-width:560px;margin:14px auto 0;color:#5E6472;font-size:13px;text-align:center">${esc(c.foot)}</p></body></html>`;
    const text = `${m.lines.join("\n\n")}\n\n${m.cta}: ${m.url || BOARD_URL}\n\n—\n${c.foot}`;
    return { html, text };
}
export async function sendAiteamMail(env: any, o: {
    to: string;
    mail: Mail;
    lang: AiteamLang;
    tag: string;
    ref?: string;
}): Promise<boolean> {
    const oldKey = String(env?.AITEAM_RESEND_KEY || "");
    const newKey = aiteamMailAddr(env) !== AITEAM_MAIL_ADDR_DEFAULT ? String(env?.AITEAM_MAIL_KEY || "") : "";
    const key = newKey || oldKey;
    if (!key || !/^[^\s@<>]+@[^\s@<>]+$/.test(o.to))
        return false;
    const { html, text } = render(o.mail, o.lang);
    const body: any = { from: aiteamFrom(o.lang, env), to: [o.to], subject: o.mail.subject, html, text, tags: [{ name: "kind", value: o.tag }] };
    const reply = String(env?.AITEAM_REPLY_TO || "");
    if (reply)
        body.reply_to = reply;
    const post = (b: any, ref?: string, k = key) => fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json", ...(ref ? { "Idempotency-Key": ref } : {}) }, body: JSON.stringify(b),
    });
    try {
        let r = await post(body, o.ref);
        if (!r.ok) {
            const err = (await r.text()).slice(0, 300);
            if (isUnverifiedDomainError(r.status, err) && aiteamMailAddr(env) !== AITEAM_MAIL_ADDR_DEFAULT) {
                console.error("[aiteamMail] AITEAM_MAIL_FROM 域名没验证，退回旧发件地址", aiteamMailAddr(env), "→", AITEAM_MAIL_ADDR_DEFAULT, o.tag, r.status, err.slice(0, 200));
                if (!oldKey)
                    return false;
                r = await post({ ...body, from: aiteamFrom(o.lang) }, o.ref ? `${o.ref}-fb` : undefined, oldKey);
                if (r.ok)
                    return true;
                console.error("[aiteam mail]", o.tag, "fallback", r.status, (await r.text()).slice(0, 200));
                return false;
            }
            console.error("[aiteam mail]", o.tag, r.status, err.slice(0, 200));
            return false;
        }
        return true;
    }
    catch (e: any) {
        console.error("[aiteam mail]", o.tag, e?.message);
        return false;
    }
}
export function isUnverifiedDomainError(status: number, text: string): boolean {
    return (status === 403 || status === 422) && /domain|not\s*verified|verif|not\s*authorized\s*to\s*send/i.test(String(text || ""));
}
export function welcomeMail(lang: AiteamLang, name: string): Mail { return C[lang].welcome(name); }
const CODE: Record<AiteamLang, {
    s: (c: string) => string;
    r: (c: string) => string;
    l1: (n: string) => string;
    ls: string;
    lr: string;
    exp: (m: number) => string;
    ign: string;
}> = {
    zh: { s: (c) => `AI 超级 App 注册验证码：${c}`, r: (c) => `AI 超级 App 重设密码验证码：${c}`, l1: (n) => (n ? `${n}，你好：` : "你好："), ls: "你正在注册 AI 超级 App，验证码是：", lr: "你正在重设 AI 超级 App 的登录密码，验证码是：", exp: (m) => `${m} 分钟内有效。`, ign: "不是你本人操作的话，忽略这封信就好。" },
    "zh-hant": { s: (c) => `AI 超級 App 註冊驗證碼：${c}`, r: (c) => `AI 超級 App 重設密碼驗證碼：${c}`, l1: (n) => (n ? `${n}，你好：` : "你好："), ls: "你正在註冊 AI 超級 App，驗證碼是：", lr: "你正在重設 AI 超級 App 的登入密碼，驗證碼是：", exp: (m) => `${m} 分鐘內有效。`, ign: "如果不是你本人操作，忽略這封信就好。" },
    en: { s: (c) => `Your AI Supers App verification code: ${c}`, r: (c) => `Your AI Supers App password reset code: ${c}`, l1: (n) => (n ? `Hi ${n},` : "Hi,"), ls: "You're signing up for AI Supers App. Your verification code is:", lr: "You're resetting your AI Supers App password. Your code is:", exp: (m) => `It expires in ${m} minutes.`, ign: "If this wasn't you, just ignore this email." },
    es: { s: (c) => `Tu código de verificación de AI Supers App: ${c}`, r: (c) => `Tu código para restablecer la contraseña de AI Supers App: ${c}`, l1: (n) => (n ? `Hola, ${n}:` : "Hola:"), ls: "Te estás registrando en AI Supers App. Tu código de verificación es:", lr: "Estás restableciendo tu contraseña de AI Supers App. Tu código es:", exp: (m) => `Caduca en ${m} minutos.`, ign: "Si no fuiste tú, ignora este correo." },
    vi: { s: (c) => `Mã xác minh AI Supers App của bạn: ${c}`, r: (c) => `Mã đặt lại mật khẩu AI Supers App: ${c}`, l1: (n) => (n ? `Chào ${n},` : "Xin chào,"), ls: "Bạn đang đăng ký AI Supers App. Mã xác minh của bạn là:", lr: "Bạn đang đặt lại mật khẩu AI Supers App. Mã của bạn là:", exp: (m) => `Mã có hiệu lực trong ${m} phút.`, ign: "Nếu không phải bạn, hãy bỏ qua email này." },
    ja: { s: (c) => `AI Supers Appの確認コード：${c}`, r: (c) => `AI Supers Appのパスワード再設定コード：${c}`, l1: (n) => (n ? `${n} さん` : "こんにちは"), ls: "AI Supers Appへの登録手続き中です。確認コードは次のとおりです：", lr: "AI Supers Appのパスワードを再設定しています。コードは次のとおりです：", exp: (m) => `${m} 分間有効です。`, ign: "お心当たりがない場合は、このメールは無視してください。" },
    ko: { s: (c) => `AI Supers App 인증 코드: ${c}`, r: (c) => `AI Supers App 비밀번호 재설정 코드: ${c}`, l1: (n) => (n ? `${n}님, 안녕하세요.` : "안녕하세요."), ls: "AI Supers App에 가입하는 중이에요. 인증 코드는:", lr: "AI Supers App 비밀번호를 재설정하는 중이에요. 코드는:", exp: (m) => `${m}분 동안 유효해요.`, ign: "본인이 요청하지 않았다면 이 메일은 무시하세요." },
};
export function codeMail(lang: AiteamLang, name: string, code: string, minutes: number, kind: "signup" | "reset"): Mail {
    const t = CODE[lang];
    return { subject: kind === "signup" ? t.s(code) : t.r(code), lines: [t.l1(name), kind === "signup" ? t.ls : t.lr, code, `${t.exp(minutes)} ${t.ign}`], cta: lang === "en" ? "Open AI Supers App" : C[lang].down({ plan: "", limits: "", when: "" }).cta };
}
const EXISTS: Record<AiteamLang, {
    s: string;
    l1: (n: string) => string;
    a: string;
    b: string;
    c: string;
    ign: string;
    cta: string;
}> = {
    zh: { s: "你已经有 DlxAi 账号了，直接登录 AI 超级 App 就行", l1: (n) => (n ? `${n}，你好：` : "你好："), a: "有人（多半是你）刚用这个邮箱注册 AI 超级 App。", b: "这个邮箱已经有 DlxAi 账号，不用再注册：在工作台登录页用这个邮箱和原来的密码直接登录，第一次进来会自动给你开好工作台。", c: "忘了密码？在登录页点「忘记密码」，用邮箱收到的验证码重设。", ign: "不是你本人操作的话，忽略这封信就好。", cta: "打开 AI 超级 App" },
    "zh-hant": { s: "你已經有 DlxAi 帳號了，直接登入 AI 超級 App 就行", l1: (n) => (n ? `${n}，你好：` : "你好："), a: "有人（多半是你）剛用這個郵箱註冊 AI 超級 App。", b: "這個郵箱已經有 DlxAi 帳號，不用再註冊：在工作台登入頁用這個郵箱和原來的密碼直接登入，第一次進來會自動幫你開好工作台。", c: "忘了密碼？在登入頁點「忘記密碼」，用郵箱收到的驗證碼重設。", ign: "如果不是你本人操作，忽略這封信就好。", cta: "打開 AI 超級 App" },
    en: { s: "You already have a DlxAi account — just sign in to AI Supers App", l1: (n) => (n ? `Hi ${n},` : "Hi,"), a: "Someone (probably you) just tried to sign up for AI Supers App with this email.", b: "This email already has a DlxAi account, so there's no need to sign up again: sign in on the AI Supers App login page with this email and your existing password. Your workspace is created automatically the first time you come in.", c: "Forgot your password? Tap “Forgot password” on the login page and reset it with the code we email you.", ign: "If this wasn't you, just ignore this email.", cta: "Open AI Supers App" },
    es: { s: "Ya tienes una cuenta de DlxAi: solo inicia sesión en AI Supers App", l1: (n) => (n ? `Hola ${n}:` : "Hola:"), a: "Alguien (probablemente tú) acaba de intentar registrarse en AI Supers App con este correo.", b: "Este correo ya tiene una cuenta de DlxAi, así que no hace falta registrarse de nuevo: inicia sesión en la página de acceso de AI Supers App con este correo y tu contraseña actual. Tu espacio de trabajo se crea automáticamente la primera vez que entras.", c: "¿Olvidaste tu contraseña? Pulsa «Olvidé mi contraseña» en la página de acceso y restablécela con el código que te enviamos por correo.", ign: "Si no fuiste tú, simplemente ignora este correo.", cta: "Abrir AI Supers App" },
    vi: { s: "Bạn đã có tài khoản DlxAi — chỉ cần đăng nhập AI Supers App", l1: (n) => (n ? `Chào ${n},` : "Xin chào,"), a: "Có người (có lẽ là bạn) vừa đăng ký AI Supers App bằng email này.", b: "Email này đã có tài khoản DlxAi nên không cần đăng ký lại: hãy đăng nhập ở trang đăng nhập AI Supers App bằng email này và mật khẩu hiện có. Lần đầu vào, không gian làm việc sẽ được tạo tự động.", c: "Quên mật khẩu? Nhấn «Quên mật khẩu» ở trang đăng nhập và đặt lại bằng mã chúng tôi gửi qua email.", ign: "Nếu không phải bạn, hãy bỏ qua email này.", cta: "Mở AI Supers App" },
    ja: { s: "DlxAi アカウントはすでにお持ちです。AI Supers Appにそのままログインしてください", l1: (n) => (n ? `${n} 様` : "こんにちは。"), a: "このメールアドレスで AI Supers Appへの登録が試みられました（おそらくご本人です）。", b: "このメールアドレスにはすでに DlxAi アカウントがあるため、再登録は不要です。AI Supers Appのログイン画面で、このメールアドレスと今のパスワードでログインしてください。初回ログイン時にワークスペースが自動で作成されます。", c: "パスワードをお忘れの場合は、ログイン画面の「パスワードを忘れた」から、メールで届く確認コードで再設定できます。", ign: "お心当たりがない場合は、このメールを無視してください。", cta: "AI Supers Appを開く" },
    ko: { s: "이미 DlxAi 계정이 있습니다 — AI Supers App에 바로 로그인하세요", l1: (n) => (n ? `${n}님, 안녕하세요.` : "안녕하세요."), a: "누군가(아마 본인) 방금 이 이메일로 AI Supers App 가입을 시도했습니다.", b: "이 이메일에는 이미 DlxAi 계정이 있어 다시 가입할 필요가 없습니다. AI Supers App 로그인 화면에서 이 이메일과 기존 비밀번호로 로그인하세요. 처음 들어오면 워크스페이스가 자동으로 만들어집니다.", c: "비밀번호를 잊으셨나요? 로그인 화면에서 ‘비밀번호 찾기’를 눌러 이메일로 받은 인증 코드로 재설정하세요.", ign: "본인이 아니라면 이 메일은 무시하셔도 됩니다.", cta: "AI Supers App 열기" },
};
export function existsMail(lang: AiteamLang, name: string): Mail {
    const t = EXISTS[lang];
    return { subject: t.s, lines: [t.l1(name), t.a, t.b, t.c, t.ign], cta: t.cta };
}
const RECEIPT: Record<AiteamLang, {
    s: (p: string) => string;
    l1: string;
    paid: (p: string, a: string) => string;
    auto: (d: string) => string;
    once: (d: string) => string;
    onceY: (d: string) => string;
    manage: string;
    cr: (c: string, a: string) => string;
}> = {
    zh: { s: (p) => `AI 超级 App 收据：${p}`, l1: "你好：", paid: (p, a) => `已收到你的付款 ${a}，工作台现在是${p}，马上生效。`, auto: (d) => `下次自动续费日：${d}。要换档或取消，打开工作台 →「控制台」→「管理订阅」。`, once: (d) => `这是一次付一个月（不自动续费），有效到 ${d}；到期前再付一次就接着用。`, onceY: (d) => `这是一次付一年（不自动续费），有效到 ${d}；到期前再付一次就接着用。`, manage: "打开工作台", cr: (c, a) => `换档时你原来那档没用完的天数按天折算抵扣了 ${c}，${a} 是减掉抵扣之后的金额。` },
    "zh-hant": { s: (p) => `AI 超級 App 收據：${p}`, l1: "你好：", paid: (p, a) => `已收到你的付款 ${a}，工作台現在是${p}，馬上生效。`, auto: (d) => `下次自動續費日：${d}。要換方案或取消，打開工作台 →「控制台」→「管理訂閱」。`, once: (d) => `這是一次付一個月（不自動續費），有效到 ${d}；到期前再付一次就接著用。`, onceY: (d) => `這是一次付一年（不自動續費），有效到 ${d}；到期前再付一次就接著用。`, manage: "打開工作台", cr: (c, a) => `換方案時你原來那個方案沒用完的天數按天折算抵扣了 ${c}，${a} 是減掉抵扣之後的金額。` },
    en: { s: (p) => `AI Supers App receipt: ${p}`, l1: "Hi,", paid: (p, a) => `We've received your payment of ${a}. Your workspace is now on the ${p}, effective immediately.`, auto: (d) => `Next automatic renewal: ${d}. To change plans or cancel, open your workspace → Console → Manage subscription.`, once: (d) => `This is a one-time payment for one month (no auto-renewal), valid until ${d}. Pay again before then to keep it.`, onceY: (d) => `This is a one-time payment for one year (no auto-renewal), valid until ${d}. Pay again before then to keep it.`, manage: "Open AI Supers App", cr: (c, a) => `Unused days on your previous plan were credited by day: ${c}. ${a} is the amount after that credit.` },
    es: { s: (p) => `Recibo de AI Supers App: ${p}`, l1: "Hola:", paid: (p, a) => `Hemos recibido tu pago de ${a}. Tu espacio de trabajo ya tiene el ${p}, con efecto inmediato.`, auto: (d) => `Próxima renovación automática: ${d}. Para cambiar de plan o cancelar, abre tu espacio → Consola → Gestionar suscripción.`, once: (d) => `Es un pago único por un mes (sin renovación automática), válido hasta el ${d}. Paga de nuevo antes de esa fecha para seguir usándolo.`, onceY: (d) => `Este es un pago único por un año (sin renovación automática), válido hasta el ${d}. Vuelve a pagar antes de esa fecha para mantenerlo.`, manage: "Abrir AI Supers App", cr: (c, a) => `Los días no usados de tu plan anterior se descontaron por día: ${c}. ${a} es el importe después de ese descuento.` },
    vi: { s: (p) => `Biên nhận AI Supers App: ${p}`, l1: "Xin chào,", paid: (p, a) => `Chúng tôi đã nhận khoản thanh toán ${a}. Không gian làm việc của bạn đã chuyển sang ${p}, có hiệu lực ngay.`, auto: (d) => `Lần gia hạn tự động tiếp theo: ${d}. Muốn đổi gói hoặc hủy, hãy mở không gian làm việc → Bảng điều khiển → Quản lý gói.`, once: (d) => `Đây là thanh toán một lần cho một tháng (không tự gia hạn), có hiệu lực đến ${d}. Thanh toán lại trước ngày đó để tiếp tục dùng.`, onceY: (d) => `Đây là khoản thanh toán một lần cho một năm (không tự gia hạn), có hiệu lực đến ${d}. Hãy thanh toán lại trước ngày đó để tiếp tục dùng.`, manage: "Mở AI Supers App", cr: (c, a) => `Số ngày chưa dùng của gói cũ đã được quy đổi theo ngày và trừ ${c}; ${a} là số tiền sau khi đã trừ.` },
    ja: { s: (p) => `AI Supers App領収書：${p}`, l1: "こんにちは", paid: (p, a) => `${a} のお支払いを受け付けました。ワークスペースは${p}になり、すぐに反映されています。`, auto: (d) => `次回の自動更新日：${d}。プラン変更や解約は、ワークスペース →「コンソール」→「サブスクリプション管理」から。`, once: (d) => `1 か月分の一回払い（自動更新なし）で、${d} まで有効です。期限前にもう一度お支払いいただくと引き続き使えます。`, onceY: (d) => `1 年分の一回払い（自動更新なし）で、${d} まで有効です。期限前にもう一度お支払いいただくと引き続き使えます。`, manage: "AI Supers Appを開く", cr: (c, a) => `以前のプランの未使用日数を日割りで ${c} 差し引きました。${a} は差し引き後の金額です。` },
    ko: { s: (p) => `AI Supers App 영수증: ${p}`, l1: "안녕하세요.", paid: (p, a) => `${a} 결제를 받았어요. 워크스페이스가 ${p}으로 바뀌었고 바로 적용됐어요.`, auto: (d) => `다음 자동 갱신일: ${d}. 요금제 변경이나 해지는 워크스페이스 → 콘솔 → 구독 관리에서 할 수 있어요.`, once: (d) => `한 달 일회성 결제(자동 갱신 없음)이며 ${d}까지 유효해요. 그 전에 다시 결제하면 계속 쓸 수 있어요.`, onceY: (d) => `1년 일회성 결제(자동 갱신 없음)이며 ${d}까지 유효해요. 그 전에 다시 결제하면 계속 쓸 수 있어요.`, manage: "AI Supers App 열기", cr: (c, a) => `이전 요금제에서 쓰지 않은 기간을 일할 계산해 ${c} 차감했어요. ${a}은(는) 차감 후 금액이에요.` },
};
export function receiptMail(lang: AiteamLang, o: {
    plan: string;
    amount: string;
    until: string;
    auto: boolean;
    credit?: string;
    year?: boolean;
}): Mail {
    const t = RECEIPT[lang];
    return { subject: t.s(o.plan), lines: [t.l1, t.paid(o.plan, o.amount), ...(o.credit ? [t.cr(o.credit, o.amount)] : []), ...(o.until ? [o.auto ? t.auto(o.until) : o.year ? t.onceY(o.until) : t.once(o.until)] : [])], cta: t.manage };
}
const AFFR: Record<AiteamLang, {
    s1: string;
    s0: string;
    l1: (n: string) => string;
    ok: string;
    link: (u: string) => string;
    how: string;
    no: string;
    thanks: string;
    cta: string;
}> = {
    zh: { s1: "推广伙伴申请已通过", s0: "关于你的推广伙伴申请", l1: (n) => (n ? `${n}，你好：` : "你好："), ok: "你的推广伙伴申请已经通过，现在就可以开始推广了。", link: (u) => `你的邀请链接：${u}`, how: "在 App「控制台 → ④ 邀请朋友」里随时能复制这条链接、看推广收益。", no: "谢谢你申请成为推广伙伴。这次名额有限，暂时没有通过。", thanks: "谢谢你对 AI 超级 App 的支持，有疑问可以直接回复这封信。", cta: "打开 AI 超级 App" },
    "zh-hant": { s1: "推廣夥伴申請已通過", s0: "關於你的推廣夥伴申請", l1: (n) => (n ? `${n}，你好：` : "你好："), ok: "你的推廣夥伴申請已經通過，現在就可以開始推廣了。", link: (u) => `你的邀請連結：${u}`, how: "在 App「控制台 → ④ 邀請朋友」裡隨時能複製這條連結、看推廣收益。", no: "謝謝你申請成為推廣夥伴。這次名額有限，暫時沒有通過。", thanks: "謝謝你對 AI 超級 App 的支持，有疑問可以直接回覆這封信。", cta: "打開 AI 超級 App" },
    en: { s1: "Your referral partner application is approved", s0: "About your referral partner application", l1: (n) => (n ? `Hi ${n},` : "Hi,"), ok: "Your referral partner application has been approved — you can start sharing now.", link: (u) => `Your invite link: ${u}`, how: "You can copy this link and see your referral earnings any time in the app under Console → ④ Invite friends.", no: "Thank you for applying to become a referral partner. Places are limited and we can't approve your application this time.", thanks: "Thanks for supporting AI Supers App. If you have any questions, just reply to this email.", cta: "Open AI Supers App" },
    es: { s1: "Tu solicitud de socio de referidos ha sido aprobada", s0: "Sobre tu solicitud de socio de referidos", l1: (n) => (n ? `Hola, ${n}:` : "Hola:"), ok: "Tu solicitud para ser socio de referidos ha sido aprobada; ya puedes empezar a compartir.", link: (u) => `Tu enlace de invitación: ${u}`, how: "Puedes copiar este enlace y ver tus ganancias por referidos en la app, en Consola → ④ Invitar amigos.", no: "Gracias por solicitar ser socio de referidos. Las plazas son limitadas y esta vez no podemos aprobar tu solicitud.", thanks: "Gracias por apoyar AI Supers App. Si tienes alguna pregunta, responde a este correo.", cta: "Abrir AI Supers App" },
    vi: { s1: "Đơn đăng ký đối tác giới thiệu của bạn đã được duyệt", s0: "Về đơn đăng ký đối tác giới thiệu của bạn", l1: (n) => (n ? `Chào ${n},` : "Xin chào,"), ok: "Đơn đăng ký làm đối tác giới thiệu của bạn đã được duyệt — bạn có thể bắt đầu chia sẻ ngay.", link: (u) => `Liên kết mời của bạn: ${u}`, how: "Bạn có thể sao chép liên kết này và xem thu nhập giới thiệu bất cứ lúc nào trong ứng dụng, mục Bảng điều khiển → ④ Mời bạn bè.", no: "Cảm ơn bạn đã đăng ký làm đối tác giới thiệu. Số suất có hạn nên lần này chúng tôi chưa thể duyệt đơn của bạn.", thanks: "Cảm ơn bạn đã ủng hộ AI Supers App. Nếu có thắc mắc, bạn chỉ cần trả lời email này.", cta: "Mở AI Supers App" },
    ja: { s1: "紹介パートナーの申請が承認されました", s0: "紹介パートナーの申請について", l1: (n) => (n ? `${n} さん` : "こんにちは"), ok: "紹介パートナーの申請が承認されました。今すぐ紹介を始められます。", link: (u) => `あなたの招待リンク：${u}`, how: "このリンクのコピーや紹介報酬の確認は、アプリの「コンソール → ④ 友だちを招待」からいつでもできます。", no: "紹介パートナーにお申し込みいただきありがとうございます。枠に限りがあるため、今回は承認を見送らせていただきました。", thanks: "AI Supers App をご支援いただきありがとうございます。ご不明な点はこのメールにご返信ください。", cta: "AI Supers App を開く" },
    ko: { s1: "추천 파트너 신청이 승인됐어요", s0: "추천 파트너 신청 안내", l1: (n) => (n ? `${n}님, 안녕하세요.` : "안녕하세요."), ok: "추천 파트너 신청이 승인됐어요. 지금 바로 공유를 시작할 수 있어요.", link: (u) => `내 초대 링크: ${u}`, how: "앱의 콘솔 → ④ 친구 초대에서 언제든 이 링크를 복사하고 추천 수익을 볼 수 있어요.", no: "추천 파트너에 신청해 주셔서 감사해요. 자리가 한정되어 있어 이번에는 승인하지 못했어요.", thanks: "AI Supers App을 응원해 주셔서 감사해요. 궁금한 점은 이 메일에 답장해 주세요.", cta: "AI Supers App 열기" },
};
export function affResultMail(lang: AiteamLang, name: string, o: {
    approved: boolean;
    link?: string;
}): Mail {
    const t = AFFR[lang] || AFFR.en;
    return o.approved
        ? { subject: t.s1, lines: [t.l1(name), t.ok, ...(o.link ? [t.link(o.link)] : []), t.how, t.thanks], cta: t.cta }
        : { subject: t.s0, lines: [t.l1(name), t.no, t.thanks], cta: t.cta };
}
