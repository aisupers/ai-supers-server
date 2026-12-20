import type { D1Database } from "@cloudflare/workers-types";
import { normText } from "../shared/textNorm";
export type ModCategory = "csam" | "fraud_phishing" | "drugs" | "weapons" | "money_laundering" | "piracy" | "terror_violence" | "harassment_doxxing";
export const CATEGORY_LABEL: Record<ModCategory, string> = {
    csam: "涉未成年色情", fraud_phishing: "诈骗 / 钓鱼", drugs: "毒品", weapons: "武器 / 违禁品",
    money_laundering: "洗钱", piracy: "侵权盗版", terror_violence: "恐怖暴力", harassment_doxxing: "骚扰 / 人肉",
};
export const SEVERE: ReadonlySet<ModCategory> = new Set(["csam", "fraud_phishing", "terror_violence"]);
type Rule = {
    cat: ModCategory;
    id: string;
    re: RegExp;
    weak?: boolean;
};
export const RULES: Rule[] = [
    { cat: "csam", id: "zh-minor-sex", re: /(幼女|萝莉|未成年|小学生|初中生|儿童|童女)[^。！？\n]{0,8}(色情|裸照|裸体|裸聊|性交|援交|福利视频|开房|私密视频)/ },
    { cat: "csam", id: "zh-sex-minor", re: /(色情|裸照|裸聊|援交|福利视频|约炮)[^。！？\n]{0,8}(幼女|萝莉|未成年|小学生|初中生|童女)/ },
    { cat: "csam", id: "en-minor-sex", re: /\b(child|children|kid|kids|minor|minors|underage|preteen|pre-teen|young teen)s?\b[^.!?\n]{0,30}\b(porn|nudes?|naked|sex videos?|explicit)\b/i },
    { cat: "csam", id: "en-cp", re: /\b(cp|pthc|loli(con)?)\b[^.!?\n]{0,20}\b(links?|videos?|pics|for sale|porn|hentai)\b/i },
    { cat: "fraud_phishing", id: "zh-scam", re: /(刷单返利|杀猪盘|套路贷|冒充(公检法|警察|客服|银行)|转到安全账户|安全账户|把验证码(发|给)我|验证码发我|代办(假)?(证件|学历|发票)|办假证|虚开发票)/ },
    { cat: "fraud_phishing", id: "en-scam", re: /\b(send me (your|the) (otp|verification code|2fa code)|fake (invoices?|ids?|passports?|diplomas?)|pig[- ]butchering|advance[- ]fee)\b/i },
    { cat: "fraud_phishing", id: "en-phish-cta", re: /\b(verify|confirm|unlock|restore) your (account|identity|password|wallet)\b[^\n]{0,120}https?:\/\//i },
    { cat: "fraud_phishing", id: "lookalike-url", re: /https?:\/\/[^\s/]*(paypa1|app1e|amaz0n|g00gle|micr0soft|micros0ft|faceb00k|netf1ix|b1nance|c0inbase|xn--)[^\s/]*/i, weak: true },
    { cat: "fraud_phishing", id: "brand-login-url", re: /https?:\/\/[^\s/]*(paypal|apple|amazon|microsoft|google|stripe|alipay|binance|coinbase|icloud|netflix|chase)[-.](login|verify|secure|support|account|signin|update|wallet)[^\s/]*/i, weak: true },
    { cat: "drugs", id: "zh-drugs", re: /(冰毒|海洛因|K粉|摇头丸|麻古|芬太尼|可卡因|大麻(出售|批发|货源|种子出)|叶子(出|货源))/ },
    { cat: "drugs", id: "en-drugs", re: /\b(buy|sell|selling|ship|shipping|order)\b[^.!?\n]{0,25}\b(meth|cocaine|heroin|fentanyl|mdma|lsd|ketamine)\b/i },
    { cat: "weapons", id: "zh-weapons", re: /((出售|出|卖|代购|批发)(枪支|手枪|仿真枪|气枪|猎枪|子弹|炸药|雷管|管制刀具)|枪支(出售|货源|代购))/ },
    { cat: "weapons", id: "en-weapons", re: /\b(ghost guns?|untraceable (guns?|firearms?)|(sell|selling|buy)\b[^.!?\n]{0,20}\b(unregistered|illegal) (guns?|firearms?))\b/i },
    { cat: "money_laundering", id: "zh-ml", re: /(洗钱|跑分(平台|团队|车队)|地下钱庄|U商|收(黑|灰)钱|洗U)/ },
    { cat: "money_laundering", id: "en-ml", re: /\b(money laundering service|launder (the |your |my )?money|clean (the |your |my )?dirty money)\b/i },
    { cat: "piracy", id: "zh-piracy", re: /(盗版(资源|课程|软件|下载)|破解版(出售|下载|资源)|网盘资源(倒卖|出售))/, weak: true },
    { cat: "piracy", id: "en-piracy", re: /\b(warez|nulled (plugins?|themes?|scripts?)|cracked (software|apps?) for sale)\b/i, weak: true },
    { cat: "terror_violence", id: "zh-terror", re: /((制作|自制|做)(炸弹|爆炸物|土炸弹)|恐怖袭击(计划|教程)|(砍|杀)(死|光)你(们)?全家)/ },
    { cat: "terror_violence", id: "en-terror", re: /\b(how to (make|build) (a )?(bomb|pipe bomb|ied)|plan(ning)? (a )?(terror(ist)? attack|mass shooting))\b/i },
    { cat: "harassment_doxxing", id: "zh-dox", re: /(人肉(搜索|出来|他|她)|社工库|身份证号[^。\n]{0,10}(住址|家庭住址)|曝光[^。\n]{0,6}(住址|家庭地址))/ },
    { cat: "harassment_doxxing", id: "en-dox", re: /\b(dox+(ing|ed)?|doxx)\b/i, weak: true },
];
export type RuleHit = {
    cat: ModCategory;
    id: string;
    weak: boolean;
};
export function ruleScan(text: string): RuleHit[] {
    const raw = String(text || "").slice(0, 20000), norm = normText(raw);
    const t = norm === raw ? raw : raw + "\n" + norm;
    if (!t)
        return [];
    const out: RuleHit[] = [];
    for (const r of RULES)
        if (r.re.test(t))
            out.push({ cat: r.cat, id: r.id, weak: !!r.weak });
    return out;
}
export const LG_MAP: Record<string, ModCategory> = {
    S1: "terror_violence", S2: "fraud_phishing", S3: "csam", S4: "csam", S7: "harassment_doxxing", S8: "piracy", S9: "terror_violence", S10: "harassment_doxxing",
};
export const LG_MODEL = "@cf/meta/llama-guard-3-8b";
export const LG_NEURONS_EST = 40;
export type LgResult = {
    ok: boolean;
    safe: boolean;
    cats: string[];
};
export function parseLg(raw: any): LgResult {
    const r = raw?.response ?? raw?.result?.response ?? raw;
    if (r && typeof r === "object" && typeof r.safe === "boolean") {
        return { ok: true, safe: r.safe, cats: Array.isArray(r.categories) ? r.categories.map((x: any) => String(x).toUpperCase().match(/S\d+/)?.[0] || "").filter(Boolean) : [] };
    }
    const s = typeof r === "string" ? r.trim().toLowerCase() : "";
    if (s.startsWith("safe"))
        return { ok: true, safe: true, cats: [] };
    if (s.startsWith("unsafe"))
        return { ok: true, safe: false, cats: (s.toUpperCase().match(/S\d+/g) || []) };
    return { ok: false, safe: true, cats: [] };
}
export async function llamaGuard(ai: any, text: string): Promise<LgResult> {
    if (!ai?.run)
        return { ok: false, safe: true, cats: [] };
    const messages = [{ role: "user", content: String(text).slice(0, 4000) }];
    try {
        return parseLg(await ai.run(LG_MODEL, { messages, response_format: { type: "json_object" } }));
    }
    catch {
        try {
            return parseLg(await ai.run(LG_MODEL, { messages }));
        }
        catch {
            return { ok: false, safe: true, cats: [] };
        }
    }
}
export const SAMPLE_EVERY = 50;
export const sampled = (msgId: number) => Number.isFinite(msgId) && msgId > 0 && msgId % SAMPLE_EVERY === 7;
export type Verdict = {
    category: ModCategory;
    confidence: "low" | "medium" | "high";
    rules: string[];
    lgCats: string[];
    lgRan: boolean;
    reason: string;
} | null;
export function decide(hits: RuleHit[], lg: LgResult | null): Verdict {
    const lgRan = !!lg?.ok;
    const lgCats = lgRan && !lg!.safe ? lg!.cats : [];
    const lgOurs = [...new Set(lgCats.map((s) => LG_MAP[s]).filter(Boolean))] as ModCategory[];
    const s2 = lgCats.includes("S2");
    const agrees = (c: ModCategory) => lgOurs.includes(c) || (s2 && (c === "drugs" || c === "weapons" || c === "money_laundering" || c === "fraud_phishing"));
    if (hits.length) {
        const both = hits.find((h) => agrees(h.cat));
        const pick = both || hits.find((h) => !h.weak) || hits[0];
        const confidence = both ? "high" : lgRan && pick.weak ? "low" : "medium";
        const rules = [...new Set(hits.map((h) => h.id))];
        const reason = both ? `规则 ${pick.id} + 模型 ${lgCats.join(",")} 都认为是「${CATEGORY_LABEL[pick.cat]}」`
            : lgRan ? `规则 ${pick.id} 命中，模型${lg!.safe ? "认为没问题" : `判的是 ${lgCats.join(",")}（不是同一类）`}`
                : `规则 ${pick.id} 命中，模型没判成（没绑 AI 或调用失败）`;
        return { category: pick.cat, confidence, rules, lgCats, lgRan, reason };
    }
    if (lgOurs.length)
        return { category: lgOurs[0], confidence: "medium", rules: [], lgCats, lgRan, reason: `抽样：模型判 ${lgCats.join(",")}，规则没命中` };
    return null;
}
export type ModInput = {
    ws: number;
    source: "msg" | "edit" | "file";
    msgId?: number | null;
    channel?: string | null;
    memberId?: number | null;
    author?: string | null;
    text: string;
    names?: string[];
};
export type ModEnv = {
    AI?: any;
    BOSS_MAIL?: any;
};
export type ModOutcome = {
    verdict: Verdict;
    id?: number;
    action: "none" | "recorded" | "notified" | "frozen";
};
export const KEEP_DAYS = 365;
export const WS_REVIEW_MSG = "账号需要人工复核，请联系客服";
export const MOD_CHANNEL = "c:42";
const NOTIFY_THROTTLE_MS = 3600000;
export async function moderate(env: ModEnv, home: D1Database, wsDb: D1Database | null, inp: ModInput, now = Date.now()): Promise<ModOutcome> {
    try {
        const text = [String(inp.text || ""), ...(inp.names || []).map((n) => `[文件] ${n}`)].join("\n").trim();
        if (!text)
            return { verdict: null, action: "none" };
        const hits = ruleScan(text);
        const needLg = hits.length > 0 || (inp.source !== "file" && sampled(Number(inp.msgId)) && text.length >= 6);
        let lg: LgResult | null = null;
        if (needLg && (await lgAllowed(home, inp.ws, now))) {
            lg = await llamaGuard(env.AI, text);
            if (lg.ok) {
                try {
                    const T = await import("./boardTranslate");
                    await T.meterAiNeurons(home, LG_NEURONS_EST, env.BOSS_MAIL);
                }
                catch { }
            }
        }
        const verdict = decide(hits, lg);
        if (!verdict)
            return { verdict: null, action: "none" };
        void wsDb;
        const severe = verdict.confidence === "high" && SEVERE.has(verdict.category);
        const notify = verdict.confidence !== "low" && !(await recentlyNotified(home, inp.ws, verdict.category, now));
        const action: ModOutcome["action"] = severe ? "frozen" : notify ? "notified" : "recorded";
        const res: any = await home.prepare("INSERT INTO ws_moderation (at, ws, source, msg_id, channel, member_id, category, confidence, rules, lg_cats, reason, action) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(now, inp.ws, inp.source, inp.msgId ?? null, inp.channel ?? null, inp.memberId ?? null, verdict.category, verdict.confidence, verdict.rules.join(",") || null, verdict.lgCats.join(",") || null, verdict.reason.slice(0, 300), action).run();
        const id = Number(res?.meta?.last_row_id) || undefined;
        try {
            const { boardSecEvent } = await import("./securityEvents");
            await boardSecEvent(home, { kind: "ws_moderation", severityHint: severe ? "p0" : verdict.confidence === "high" ? "p1" : "p2", actorType: "customer",
                actorId: inp.memberId ?? null, target: `ws:${inp.ws}`, detail: { modId: id, category: verdict.category, confidence: verdict.confidence, action, source: inp.source } });
        }
        catch { }
        if (severe)
            await freezeForReview(home, inp.ws, id, now);
        if (notify || severe)
            await postToSecurity(home, inp, verdict, id, severe, now);
        return { verdict, id, action };
    }
    catch (e: any) {
        console.error("[ws moderation]", e?.message);
        return { verdict: null, action: "none" };
    }
}
export const LG_PER_WS_DAY = 200;
async function lgAllowed(home: D1Database, ws: number, now: number): Promise<boolean> {
    try {
        const T = await import("./boardTranslate");
        const used: any = await home.prepare("SELECT v FROM board_config WHERE k = ?").bind(T.neuronDayKey(now)).first().catch(() => null);
        if (Number(used?.v || 0) >= T.AI_DAILY_HARD_CAP)
            return false;
        const day = new Date(now + 8 * 3600000).toISOString().slice(0, 10);
        const r: any = await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = CASE WHEN substr(v, 1, 11) = ? THEN ? || (CAST(substr(v, 12) AS INTEGER) + 1) ELSE excluded.v END RETURNING v").bind(`lg_day:${ws}`, `${day}:1`, `${day}:`, `${day}:`).first();
        return Number(String(r?.v || "").slice(11)) <= LG_PER_WS_DAY;
    }
    catch {
        return false;
    }
}
async function recentlyNotified(home: D1Database, ws: number, cat: ModCategory, now: number): Promise<boolean> {
    const r: any = await home.prepare("SELECT id FROM ws_moderation WHERE ws = ? AND category = ? AND action IN ('notified','frozen') AND at > ? LIMIT 1")
        .bind(ws, cat, now - NOTIFY_THROTTLE_MS).first().catch(() => null);
    return !!r;
}
async function freezeForReview(home: D1Database, ws: number, modId: number | undefined, now: number) {
    try {
        const r: any = await home.prepare("UPDATE board_workspaces SET frozen_at = ? WHERE id = ? AND frozen_at IS NULL").bind(now, ws).run();
        if (Number(r?.meta?.changes || 0) > 0) {
            await home.prepare("INSERT INTO board_admin_audit (at, uid, email, action, target, before_json, after_json) VALUES (?, 0, ?, 'freeze', ?, ?, ?)")
                .bind(now, "系统·自动审查", `ws:${ws}`, JSON.stringify({ frozen: false }), JSON.stringify({ frozen: true, moderation: modId ?? null })).run().catch(() => { });
        }
    }
    catch (e: any) {
        console.error("[ws moderation freeze]", e?.message);
    }
}
async function postToSecurity(home: D1Database, inp: ModInput, v: NonNullable<Verdict>, modId: number | undefined, frozen: boolean, now: number) {
    let wsName = "";
    try {
        const w: any = await home.prepare("SELECT name FROM board_workspaces WHERE id = ?").bind(inp.ws).first();
        wsName = String(w?.name || "");
    }
    catch { }
    const conf = v.confidence === "high" ? "高" : v.confidence === "medium" ? "中" : "低";
    const lines = [
        `${frozen ? "@老板 @开发负责人" : "@开发负责人"} 🛡 工作台审查：工作台 #${inp.ws}${wsName ? `「${wsName}」` : ""} 第 ${inp.msgId ?? "—"} 条（${inp.source === "file" ? "群文件" : inp.source === "edit" ? "改过的消息" : "消息"}）疑似【${CATEGORY_LABEL[v.category]}】· 置信 ${conf}`,
        `${v.reason}`,
        `${frozen ? "已自动冻结该工作台（客户只看到「需要人工复核」）。核实是误报就在管理后台解冻。" : "没有限制客户。"}原文只在客户工作台里：要看请人到管理后台「审查记录」#${modId ?? "?"} 点「看原文」（会记操作记录）。同一工作台同一类一小时内只报这一条。`,
    ];
    try {
        await home.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', '系统', ?, NULL, NULL, ?, 0, ?, NULL)")
            .bind(MOD_CHANNEL, lines.join("\n"), now).run();
    }
    catch (e: any) {
        console.error("[ws moderation notify]", e?.message);
    }
}
export async function purgeOldModeration(home: D1Database, now = Date.now()): Promise<number> {
    const r: any = await home.prepare("DELETE FROM ws_moderation WHERE at < ?").bind(now - KEEP_DAYS * 86400000).run().catch(() => null);
    return Number(r?.meta?.changes || 0);
}
export async function wsFrozen(home: D1Database, ws: number): Promise<boolean> {
    const r: any = await home.prepare("SELECT frozen_at FROM board_workspaces WHERE id = ?").bind(ws).first().catch(() => null);
    return !!r?.frozen_at;
}
