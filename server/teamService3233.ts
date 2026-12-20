import { sha256hex, KIND_ROLE, customChannel } from "./board";
import { cfgTouched } from "./boardCfgCache";
const cfg = async (db: D1Database, k: string) => String(((await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null)) as any)?.v || "");
const posInt = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
export function teamClientName(name: string | null | undefined, email: string): string {
    return (String(name || "").replace(/[\n@（）()<>·"'`\[\]【】!*_#|\\]/g, " ").replace(/\s+/g, " ").trim() || email.split("@")[0]).slice(0, 16);
}
export const TEAM_GROUP_PREFIX = "一人公司 AI 团队落地组 · ";
export function teamGroupsOf(v: string): Array<{
    groupId: number;
    clientId: number;
    techId: number;
}> {
    return String(v || "").split(",").map((x) => x.trim().split(":").map(Number)).filter((a) => a.length === 3 && a.every((n) => Number.isInteger(n) && n > 0)).map(([groupId, clientId, techId]) => ({ groupId, clientId, techId }));
}
const FIRST_STEP: Record<string, string[]> = {
    zh: [
        "{name} 您好，欢迎！我是您的 AI 技术员。接下来一年，我就在这个群里帮您把 AI 团队搭起来、用起来。",
        "",
        "您买的这份包含：",
        "· 录播课全套（在「我的课程」里，随时看）",
        "· 我远程帮您装好 AI 管家和您的 AI 员工",
        "· 提示词 / SOP 包",
        "· DlxAi 商务版一年",
        "· 开源版商用授权，一年内免费更新和技术支持",
        "",
        "我们这样做，一共 5 步：",
        "1. 先看合作条款，点「同意」（马上发在这个群里）",
        "2. 在您电脑上装 AI 管家（一行命令，手机上点同意）",
        "3. 我远程帮您接好 AI 账号、服务器和工作台",
        "4. 帮您搭好记忆库和知识库",
        "5. 带您的 AI 干完第一件真活，之后一年支持开始",
        "",
        "请提前准备好：",
        "· 一台平时开着的电脑（Windows 或 Mac）",
        "· 您自己的 Claude 或 ChatGPT 付费账号（算力您自己出，我们不代开）",
        "· 一台服务器 —— 不知道怎么选没关系，我帮您选，费用您付",
        "· 一个邮箱 + 手机号（收验证码）",
        "· 想让 AI 团队先干的 3 件事",
        "",
        "第一步：请在这里回我两件事 —— ① 您的电脑是 Windows 还是 Mac ② 打算用 Claude 还是 ChatGPT。我一般 1 分钟内回复。",
        "",
        "另外：您的公司授权码（开源版商用授权）已发到您的付款邮箱，请查收。",
    ],
    "zh-hant": [
        "{name} 您好，歡迎！我是您的 AI 技術員。接下來一年，我就在這個群裡幫您把 AI 團隊搭起來、用起來。",
        "",
        "您買的這份包含：",
        "· 錄播課全套（在「我的課程」裡，隨時看）",
        "· 我遠端幫您裝好 AI 管家和您的 AI 員工",
        "· 提示詞 / SOP 包",
        "· DlxAi 商務版一年",
        "· 開源版商用授權，一年內免費更新和技術支援",
        "",
        "我們這樣做，一共 5 步：",
        "1. 先看合作條款，點「同意」（馬上發在這個群裡）",
        "2. 在您電腦上裝 AI 管家（一行命令，手機上點同意）",
        "3. 我遠端幫您接好 AI 帳號、伺服器和工作台",
        "4. 幫您搭好記憶庫和知識庫",
        "5. 帶您的 AI 做完第一件真活，之後一年支援開始",
        "",
        "請提前準備好：",
        "· 一台平時開著的電腦（Windows 或 Mac）",
        "· 您自己的 Claude 或 ChatGPT 付費帳號（算力您自己出，我們不代開）",
        "· 一台伺服器 —— 不知道怎麼選沒關係，我幫您選，費用您付",
        "· 一個信箱 + 手機號（收驗證碼）",
        "· 想讓 AI 團隊先做的 3 件事",
        "",
        "第一步：請在這裡回我兩件事 —— ① 您的電腦是 Windows 還是 Mac ② 打算用 Claude 還是 ChatGPT。我一般 1 分鐘內回覆。",
        "",
        "另外：您的公司授權碼（開源版商用授權）已發到您的付款信箱，請查收。",
    ],
    en: [
        "Hi {name}, welcome! I'm your AI technician. For the next year I'll be in this group helping you set up your AI team and keep it running.",
        "",
        "Your purchase includes:",
        "· The full recorded course (in \"My Courses\", watch anytime)",
        "· Remote setup of AI Butler and your AI staff",
        "· A prompt / SOP pack",
        "· One year of DlxAi Business",
        "· A commercial license for the open-source edition, with one year of updates and support",
        "",
        "Here's the plan, 5 steps:",
        "1. Read our service terms and tap \"Agree\" (sent here next)",
        "2. Install AI Butler on your computer (one command, then approve on your phone)",
        "3. I connect your AI account, server and workspace remotely",
        "4. We set up your memory and knowledge base",
        "5. Your AI finishes its first real task — then your year of support begins",
        "",
        "Please have ready:",
        "· A computer that stays on (Windows or Mac)",
        "· Your own paid Claude or ChatGPT account (AI usage is on your account; we don't open accounts for you)",
        "· A server — not sure which? I'll help you choose; you pay for it",
        "· An email address and phone number (for verification codes)",
        "· The first 3 jobs you want your AI team to do",
        "",
        "First step: reply here with ① Windows or Mac, and ② whether you'll use Claude or ChatGPT. I usually reply within a minute.",
        "",
        "Also: your company license code (commercial license for the open-source edition) has been sent to the email you paid with.",
    ],
    es: [
        "¡Hola, {name}, bienvenido! Soy tu técnico de IA. Durante el próximo año estaré en este grupo ayudándote a montar tu equipo de IA y a mantenerlo funcionando.",
        "",
        "Tu compra incluye:",
        "· El curso grabado completo (en «Mis cursos», míralo cuando quieras)",
        "· Instalación remota de AI Butler y de tus empleados de IA",
        "· Un paquete de prompts / SOP",
        "· Un año de DlxAi Business",
        "· Una licencia comercial de la edición de código abierto, con un año de actualizaciones y soporte",
        "",
        "El plan, en 5 pasos:",
        "1. Lee nuestras condiciones del servicio y pulsa «Acepto» (te las envío aquí ahora)",
        "2. Instala AI Butler en tu ordenador (un comando y luego apruebas en el móvil)",
        "3. Conecto en remoto tu cuenta de IA, el servidor y el espacio de trabajo",
        "4. Montamos tu memoria y tu base de conocimiento",
        "5. Tu IA termina su primer trabajo real; entonces empieza tu año de soporte",
        "",
        "Ten preparado:",
        "· Un ordenador que esté siempre encendido (Windows o Mac)",
        "· Tu propia cuenta de pago de Claude o ChatGPT (el uso de IA va a tu cuenta; no abrimos cuentas por ti)",
        "· Un servidor; si no sabes cuál, te ayudo a elegir y lo pagas tú",
        "· Un correo electrónico y un número de móvil (para códigos de verificación)",
        "· Las 3 primeras tareas que quieres que haga tu equipo de IA",
        "",
        "Primer paso: respóndeme aquí con ① Windows o Mac y ② si usarás Claude o ChatGPT. Suelo responder en menos de un minuto.",
        "",
        "Además: tu código de licencia de empresa (licencia comercial de la edición de código abierto) se ha enviado al correo con el que pagaste.",
    ],
    vi: [
        "Chào {name}, chào mừng bạn! Tôi là kỹ thuật viên AI của bạn. Trong một năm tới, tôi sẽ ở trong nhóm này giúp bạn dựng đội AI và giữ cho nó chạy ổn định.",
        "",
        "Gói bạn mua gồm:",
        "· Trọn bộ khóa học quay sẵn (trong «Khóa học của tôi», xem bất cứ lúc nào)",
        "· Cài đặt từ xa AI Butler và nhân viên AI của bạn",
        "· Bộ prompt / SOP",
        "· Một năm DlxAi Business",
        "· Giấy phép thương mại cho bản mã nguồn mở, kèm một năm cập nhật và hỗ trợ",
        "",
        "Kế hoạch gồm 5 bước:",
        "1. Đọc điều khoản dịch vụ và bấm «Đồng ý» (tôi gửi ngay trong nhóm này)",
        "2. Cài AI Butler trên máy tính của bạn (một lệnh, rồi xác nhận trên điện thoại)",
        "3. Tôi kết nối từ xa tài khoản AI, máy chủ và không gian làm việc của bạn",
        "4. Chúng ta dựng kho trí nhớ và kho kiến thức",
        "5. AI của bạn hoàn thành việc thật đầu tiên — sau đó một năm hỗ trợ bắt đầu",
        "",
        "Hãy chuẩn bị sẵn:",
        "· Một máy tính luôn bật (Windows hoặc Mac)",
        "· Tài khoản Claude hoặc ChatGPT trả phí của riêng bạn (chi phí AI tính vào tài khoản của bạn; chúng tôi không mở tài khoản hộ)",
        "· Một máy chủ — chưa biết chọn loại nào? Tôi giúp bạn chọn, bạn trả phí",
        "· Một email và số điện thoại (nhận mã xác minh)",
        "· 3 việc đầu tiên bạn muốn đội AI làm",
        "",
        "Bước đầu tiên: trả lời tôi ở đây ① Windows hay Mac, và ② bạn sẽ dùng Claude hay ChatGPT. Tôi thường trả lời trong vòng một phút.",
        "",
        "Ngoài ra: mã giấy phép công ty (giấy phép thương mại cho bản mã nguồn mở) đã được gửi tới email bạn dùng để thanh toán.",
    ],
    ja: [
        "{name} 様、ようこそ！ 担当の AI 技術員です。これから 1 年間、このグループで AI チームの立ち上げと運用をお手伝いします。",
        "",
        "ご購入の内容：",
        "· 録画講座一式（「マイコース」でいつでも視聴できます）",
        "· AI 執事とお客様の AI スタッフのリモート設定",
        "· プロンプト / SOP パック",
        "· DlxAi ビジネスプラン 1 年",
        "· オープンソース版の商用ライセンス（1 年間のアップデートとサポート付き）",
        "",
        "進め方は全部で 5 ステップです：",
        "1. サービス規約を読んで「同意」を押す（このあとここに送ります）",
        "2. パソコンに AI 執事をインストール（コマンド 1 行、スマホで承認）",
        "3. AI アカウント・サーバー・ワークスペースをリモートで接続します",
        "4. 記憶庫とナレッジベースを用意します",
        "5. お客様の AI が最初の実務を終えたら、1 年間のサポートが始まります",
        "",
        "事前にご用意ください：",
        "· いつも電源の入っているパソコン（Windows または Mac）",
        "· ご自身の Claude または ChatGPT の有料アカウント（AI の利用料はお客様のアカウントで。代理開設はしません）",
        "· サーバー 1 台（どれを選べばよいか分からなくても大丈夫。一緒に選びます。費用はお客様負担です）",
        "· メールアドレスと携帯電話番号（認証コード受信用）",
        "· AI チームに最初にやらせたい 3 つの仕事",
        "",
        "最初のステップ：ここで 2 つ教えてください —— ① パソコンは Windows か Mac か ② Claude と ChatGPT のどちらを使う予定か。たいてい 1 分以内にお返事します。",
        "",
        "また、会社ライセンスコード（オープンソース版の商用ライセンス）をお支払いのメールアドレスにお送りしました。",
    ],
    ko: [
        "{name} 님, 환영합니다! 담당 AI 기술자입니다. 앞으로 1년 동안 이 그룹에서 AI 팀을 꾸리고 운영하도록 도와드리겠습니다.",
        "",
        "구매하신 내용:",
        "· 녹화 강의 전체 (「내 강의」에서 언제든 시청)",
        "· AI 집사와 고객님의 AI 직원 원격 설치",
        "· 프롬프트 / SOP 패키지",
        "· DlxAi 비즈니스 1년",
        "· 오픈소스판 상업용 라이선스 (1년간 업데이트와 지원 포함)",
        "",
        "진행은 모두 5단계입니다:",
        "1. 서비스 약관을 읽고 「동의」를 누르기 (곧 이 그룹에 보내드립니다)",
        "2. 컴퓨터에 AI 집사 설치 (명령어 한 줄, 휴대폰에서 승인)",
        "3. AI 계정, 서버, 워크스페이스를 원격으로 연결해 드립니다",
        "4. 기억 저장소와 지식 베이스를 만들어 드립니다",
        "5. 고객님의 AI가 첫 실제 업무를 마치면 1년 지원이 시작됩니다",
        "",
        "미리 준비해 주세요:",
        "· 늘 켜 두는 컴퓨터 1대 (Windows 또는 Mac)",
        "· 본인의 Claude 또는 ChatGPT 유료 계정 (AI 사용료는 고객님 계정으로, 대신 개설해 드리지 않습니다)",
        "· 서버 1대 — 어떤 걸 고를지 몰라도 괜찮습니다. 함께 고르고, 비용은 고객님이 부담합니다",
        "· 이메일 주소와 휴대폰 번호 (인증 코드 수신용)",
        "· AI 팀에게 먼저 맡기고 싶은 일 3가지",
        "",
        "첫 단계: 여기에 두 가지를 알려 주세요 — ① 컴퓨터가 Windows인지 Mac인지 ② Claude와 ChatGPT 중 무엇을 쓸지. 보통 1분 안에 답장합니다.",
        "",
        "그리고: 회사 라이선스 코드(오픈소스판 상업용 라이선스)를 결제하신 이메일로 보내 드렸습니다.",
    ],
};
export function firstStepText(name: string, lang: string): string {
    const l = String(lang || "").toLowerCase();
    const k = /^zh-(hant|tw|hk|mo)/.test(l) ? "zh-hant" : l.startsWith("zh") ? "zh" : (["es", "vi", "ja", "ko"].find((x) => l.startsWith(x)) || "en");
    return FIRST_STEP[k].join("\n").split("{name}").join(name);
}
export type TeamServiceResult = {
    ok: true;
    clientId: number;
    techId: number;
    groupId: number;
    created: boolean;
} | {
    ok: false;
    error: string;
};
async function newMember(db: D1Database, base: string, kind: "client" | "dev", now: number): Promise<number | null> {
    const raw = new Uint8Array(24);
    crypto.getRandomValues(raw);
    const h = await sha256hex("bk_" + [...raw].map((x) => x.toString(16).padStart(2, "0")).join(""));
    for (let i = 0; i < 20; i++) {
        const name = (i ? `${base}${i + 1}` : base).slice(0, 20);
        const r: any = await db.prepare("INSERT INTO board_members (name, kind, key_hash, status, created_at) SELECT ?, ?, ?, 'active', ? WHERE NOT EXISTS (SELECT 1 FROM board_members WHERE name = ?)").bind(name, kind, h, now, name).run();
        if (Number(r.meta?.changes))
            return Number(r.meta?.last_row_id);
    }
    return null;
}
export async function pinForClient(db: D1Database, clientId: number, channel: string, now = Date.now()): Promise<void> {
    try {
        const r: any = await db.prepare("SELECT prefs FROM board_prefs WHERE member_id = ?").bind(clientId).first();
        let p: any = {};
        try {
            p = JSON.parse(String(r?.prefs || "{}")) || {};
        }
        catch {
            p = {};
        }
        for (const k of ["pin", "top"]) {
            const a = Array.isArray(p[k]) ? p[k].map(String) : [];
            if (!a.includes(channel))
                a.unshift(channel);
            p[k] = a;
        }
        await db.prepare("INSERT INTO board_prefs (member_id, prefs, updated_at) VALUES (?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET prefs = excluded.prefs, updated_at = excluded.updated_at").bind(clientId, JSON.stringify(p), now).run();
    }
    catch (e: any) {
        console.warn("[teamService] 置顶没写上", e?.message || e);
    }
}
export async function provisionTeamService(env: any, db: D1Database, o: {
    email: string;
    openId: string;
    name?: string | null;
    lang?: string | null;
}, now = Date.now()): Promise<TeamServiceResult> {
    const email = String(o.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || !o.openId)
        return { ok: false, error: "bad email / openId" };
    const links = ((await db.prepare("SELECT l.member_id, m.kind FROM board_internal_links l JOIN board_members m ON m.id = l.member_id WHERE l.email = ?").bind(email).all()).results || []) as any[];
    if (links.some((l) => l.kind !== "client"))
        return { ok: false, error: "这个邮箱绑着内部成员，不建客户号" };
    const name = teamClientName(o.name, email);
    let clientId = posInt(links[0]?.member_id);
    if (clientId) {
        await db.prepare("UPDATE board_members SET status = 'active' WHERE id = ? AND kind = 'client'").bind(clientId).run();
        const had = teamGroupsOf(await cfg(db, "team_service_groups")).find((g) => g.clientId === clientId);
        if (had)
            return { ok: true, clientId, techId: had.techId, groupId: had.groupId, created: false };
    }
    else {
        clientId = await newMember(db, name, "client", now);
        if (!clientId)
            return { ok: false, error: "名字都被占了" };
        await db.prepare("INSERT OR IGNORE INTO board_internal_links (platform_open_id, email, member_id, created_at) VALUES (?, ?, ?, ?)").bind(o.openId, email, clientId, now).run();
    }
    const techName = `技术分身·${name}`.slice(0, 20);
    const techId = await newMember(db, techName, "dev", now);
    if (!techId)
        return { ok: false, error: "技术分身名字都被占了" };
    const tech: any = await db.prepare("SELECT name FROM board_members WHERE id = ?").bind(techId).first();
    const boss: any = await db.prepare("SELECT id FROM board_members WHERE kind = 'boss' AND status = 'active' ORDER BY id LIMIT 1").first();
    const extra = (await cfg(db, "team_service_extra")).split(",").map(posInt).filter(Boolean) as number[];
    const gname = (TEAM_GROUP_PREFIX + name).slice(0, 40);
    const r: any = await db.prepare("INSERT INTO board_groups (name, created_by, notice, report_to, avatar, status, created_at, project_id) VALUES (?, ?, NULL, NULL, NULL, 'active', ?, NULL)").bind(gname, boss ? Number(boss.id) : techId, now).run();
    const groupId = Number(r.meta?.last_row_id);
    for (const id of [...new Set([...(boss ? [Number(boss.id)] : []), clientId, techId, ...extra])]) {
        await db.prepare("INSERT OR IGNORE INTO board_group_members (group_id, member_id, added_at) VALUES (?, ?, ?)").bind(groupId, id, now).run();
    }
    await db.prepare(`INSERT INTO board_config (k, v) VALUES ('team_service_groups', ?1) ON CONFLICT(k) DO UPDATE SET v = CASE WHEN v = '' THEN ?1 ELSE v || ',' || ?1 END`).bind(`${groupId}:${clientId}:${techId}`).run();
    for (const k of ["no_internal", "no_groups"]) {
        await db.prepare(`INSERT INTO board_config (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = CASE WHEN v = '' THEN ?2 ELSE v || ',' || ?2 END`).bind(k, String(techId)).run();
    }
    cfgTouched(db);
    await pinForClient(db, clientId, customChannel(groupId), now);
    await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES (?, ?, ?, NULL, ?, ?, 0, ?, NULL)")
        .bind(KIND_ROLE.dev, String(tech?.name || techName), customChannel(groupId), techId, firstStepText(name, String(o.lang || "zh")), now + 1).run();
    try {
        const { publishNew } = await import("./boardHub");
        await publishNew(env, db, null);
    }
    catch { }
    return { ok: true, clientId, techId, groupId, created: true };
}
export async function stopTeamService(db: D1Database, email: string, why: "refund" | "chargeback", now = Date.now()): Promise<{
    ok: boolean;
    stopped: Array<{
        groupId: number;
        clientId: number;
    }>;
}> {
    const em = String(email || "").trim().toLowerCase();
    const ids = (((await db.prepare("SELECT l.member_id FROM board_internal_links l JOIN board_members m ON m.id = l.member_id WHERE l.email = ? AND m.kind = 'client'").bind(em).all()).results || []) as any[]).map((r) => Number(r.member_id));
    const groups = teamGroupsOf(await cfg(db, "team_service_groups")).filter((g) => ids.includes(g.clientId));
    const stopped: Array<{
        groupId: number;
        clientId: number;
    }> = [];
    for (const g of groups) {
        await db.prepare("UPDATE board_members SET status = 'revoked' WHERE id = ? AND kind = 'client'").bind(g.clientId).run();
        await db.prepare("UPDATE board_sessions SET revoked_at = ? WHERE member_id = ? AND revoked_at IS NULL").bind(now, g.clientId).run().catch(() => { });
        await db.prepare("UPDATE board_devices SET revoked_at = ?, revoked_reason = ? WHERE member_id = ? AND revoked_at IS NULL").bind(now, why, g.clientId).run().catch(() => { });
        await db.prepare("UPDATE board_groups SET status = 'frozen' WHERE id = ? AND status = 'active'").bind(g.groupId).run();
        await db.prepare(`INSERT INTO board_config (k, v) VALUES ('team_service_stopped', ?1) ON CONFLICT(k) DO UPDATE SET v = CASE WHEN v = '' THEN ?1 ELSE v || ',' || ?1 END`).bind(`${g.groupId}:${g.clientId}:${now}:${why}`).run();
        stopped.push({ groupId: g.groupId, clientId: g.clientId });
    }
    if (stopped.length)
        cfgTouched(db);
    return { ok: true, stopped };
}
export async function restoreTeamService(db: D1Database, email: string): Promise<{
    ok: boolean;
    restored: number[];
}> {
    const em = String(email || "").trim().toLowerCase();
    const ids = (((await db.prepare("SELECT l.member_id FROM board_internal_links l JOIN board_members m ON m.id = l.member_id WHERE l.email = ? AND m.kind = 'client'").bind(em).all()).results || []) as any[]).map((r) => Number(r.member_id));
    const groups = teamGroupsOf(await cfg(db, "team_service_groups")).filter((g) => ids.includes(g.clientId));
    for (const g of groups) {
        await db.prepare("UPDATE board_members SET status = 'active' WHERE id = ? AND kind = 'client' AND status = 'revoked'").bind(g.clientId).run();
        await db.prepare("UPDATE board_groups SET status = 'active' WHERE id = ? AND status = 'frozen'").bind(g.groupId).run();
    }
    const left = (await cfg(db, "team_service_stopped")).split(",").filter((x) => x && !groups.some((g) => x.startsWith(`${g.groupId}:${g.clientId}:`)));
    await db.prepare("INSERT INTO board_config (k, v) VALUES ('team_service_stopped', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(left.join(",")).run();
    cfgTouched(db);
    return { ok: true, restored: groups.map((g) => g.groupId) };
}
