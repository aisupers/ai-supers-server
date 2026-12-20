import { humanKindsFor } from "./board";
export const CAP_DEFAULT = 3;
export const CAP_MAX = 20;
export const IDLE_MS = 30 * 60000;
export const ONLINE_MS = 5 * 60000;
export const MIN_PER_VISITOR = 5;
export const HUMAN_KINDS = humanKindsFor("visitor_reply");
export type QItem = {
    g: number;
    at: number;
    p?: number;
};
export type QState = {
    q: QItem[];
    a: Record<string, {
        m: number;
        at: number;
    }>;
};
export type Agent = {
    id: number;
    name: string;
    cap: number;
    online: boolean;
    shown?: string;
};
export const qKey = (pid: number | null) => `site_q_${pid == null ? "main" : pid}`;
export function parseQ(v: unknown): QState {
    try {
        const j = typeof v === "string" ? JSON.parse(v) : v;
        const q = Array.isArray(j?.q) ? j.q.filter((x: any) => Number(x?.g) > 0).map((x: any) => ({ g: Number(x.g), at: Number(x.at) || 0, ...(x.p ? { p: Number(x.p) } : {}) })) : [];
        const a: QState["a"] = {};
        for (const [k, x] of Object.entries(j?.a && typeof j.a === "object" ? j.a : {}))
            if (Number(k) > 0 && Number((x as any)?.m) > 0)
                a[k] = { m: Number((x as any).m), at: Number((x as any).at) || 0 };
        return { q, a };
    }
    catch {
        return { q: [], a: {} };
    }
}
export function parseCaps(v: unknown): Record<number, number> {
    try {
        const j = typeof v === "string" ? JSON.parse(v) : v;
        const out: Record<number, number> = {};
        for (const [k, n] of Object.entries(j && typeof j === "object" ? j : {})) {
            const c = Math.floor(Number(n));
            if (Number(k) > 0 && c >= 0 && c <= CAP_MAX)
                out[Number(k)] = c;
        }
        return out;
    }
    catch {
        return {};
    }
}
export function enqueue(s: QState, g: number, now: number): boolean {
    if (s.a[String(g)] || s.q.some((x) => x.g === g))
        return false;
    s.q.push({ g, at: now });
    return true;
}
export function release(s: QState, g: number): boolean {
    const had = !!s.a[String(g)] || s.q.some((x) => x.g === g);
    delete s.a[String(g)];
    s.q = s.q.filter((x) => x.g !== g);
    return had;
}
export function touch(s: QState, g: number, now: number): boolean {
    const x = s.a[String(g)];
    if (!x)
        return false;
    x.at = now;
    return true;
}
export const loadOf = (s: QState, m: number) => Object.values(s.a).filter((x) => x.m === m).length;
export function etaMin(pos: number, online: number): number {
    return Math.max(1, Math.ceil((pos * MIN_PER_VISITOR) / Math.max(1, online)));
}
export function dispatch(s: QState, agents: Agent[], now: number): {
    assigned: Array<{
        g: number;
        m: number;
    }>;
    waiting: Array<{
        g: number;
        pos: number;
        eta: number;
        changed: boolean;
    }>;
    dropped: number[];
} {
    const dropped: number[] = [];
    for (const [k, x] of Object.entries(s.a))
        if (now - x.at > IDLE_MS || !agents.some((a) => a.id === x.m)) {
            delete s.a[k];
            dropped.push(Number(k));
        }
    const on = agents.filter((a) => a.online && a.cap > 0);
    const assigned: Array<{
        g: number;
        m: number;
    }> = [];
    const rest: QItem[] = [];
    for (const it of s.q) {
        const free = on.filter((a) => loadOf(s, a.id) < a.cap).sort((x, y) => loadOf(s, x.id) - loadOf(s, y.id) || x.id - y.id)[0];
        if (free) {
            s.a[String(it.g)] = { m: free.id, at: now };
            assigned.push({ g: it.g, m: free.id });
        }
        else
            rest.push(it);
    }
    s.q = rest;
    const waiting = rest.map((it, i) => {
        const pos = i + 1, changed = it.p !== pos;
        it.p = pos;
        return { g: it.g, pos, eta: etaMin(pos, on.length), changed };
    });
    return { assigned, waiting, dropped };
}
export function queueText(lang: string, pos: number, eta: number): string {
    const L: Record<string, string> = {
        zh: `⏳ 正在为您转人工客服：前面还有 ${pos - 1} 位，预计约 ${eta} 分钟。等待的时候可以先告诉我您要办的事，客服接上就能直接处理。`,
        en: `⏳ Connecting you to a team member: ${pos - 1} ahead of you, about ${eta} min. While you wait, tell me what you need so they can pick it up right away.`,
        es: `⏳ Te estamos pasando con una persona del equipo: hay ${pos - 1} antes que tú, unos ${eta} min. Mientras esperas, cuéntame qué necesitas para que puedan atenderte enseguida.`,
        ja: `⏳ スタッフにおつなぎしています：前に ${pos - 1} 人、目安 約 ${eta} 分です。お待ちの間にご用件を教えていただければ、担当者がすぐ対応できます。`,
        ko: `⏳ 상담원에게 연결하고 있어요: 앞에 ${pos - 1}명, 약 ${eta}분 예상돼요. 기다리시는 동안 필요한 내용을 알려 주시면 상담원이 바로 이어서 도와드려요.`,
        vi: `⏳ Đang chuyển bạn tới nhân viên: còn ${pos - 1} người phía trước, khoảng ${eta} phút. Trong lúc chờ, hãy cho tôi biết bạn cần gì để nhân viên xử lý ngay.`,
    };
    return L[lang] || L.en;
}
const ROLE_WORDS = /^(老板|董秘|秘书|开发负责人|测试负责人|项目经理|研发\d*|测试\d*|安全员|CEO)(（.*）)?$/;
export function visitorFacingName(alias: string, name: string): string {
    const a = alias.trim(), n = name.trim();
    if (a && !ROLE_WORDS.test(a))
        return a;
    return n && !ROLE_WORDS.test(n) ? n : "";
}
export function takeoverText(lang: string, name: string): string {
    const L: Record<string, [
        string,
        string
    ]> = {
        zh: [`💁 人工客服 ${name} 已接入，接下来由真人回复您。`, "💁 人工客服已接入，接下来由真人回复您。"],
        en: [`💁 ${name} from our team has joined — a real person will reply from here.`, "💁 A member of our team has joined — a real person will reply from here."],
        es: [`💁 ${name}, de nuestro equipo, se ha unido: a partir de ahora te responde una persona.`, "💁 Una persona de nuestro equipo se ha unido: a partir de ahora te responde una persona."],
        ja: [`💁 担当の ${name} が対応に入りました。ここからはスタッフがお返事します。`, "💁 スタッフが対応に入りました。ここからはスタッフがお返事します。"],
        ko: [`💁 상담원 ${name}님이 들어왔어요. 이제부터 사람이 직접 답변드려요.`, "💁 상담원이 들어왔어요. 이제부터 사람이 직접 답변드려요."],
        vi: [`💁 Nhân viên ${name} đã tham gia, từ giờ sẽ có người thật trả lời bạn.`, "💁 Nhân viên đã tham gia, từ giờ sẽ có người thật trả lời bạn."],
    };
    const t = L[lang] || L.en;
    return name ? t[0] : t[1];
}
export function assignedText(lang: string, name: string): string {
    if (!name) {
        const G: Record<string, string> = { zh: "💁 已为您安排人工客服，马上回复您。", en: "💁 A member of our team will reply to you shortly.", es: "💁 Una persona de nuestro equipo te responderá enseguida.", ja: "💁 担当者がまもなくお返事します。", ko: "💁 상담원이 곧 답변드릴게요.", vi: "💁 Nhân viên của chúng tôi sẽ trả lời bạn ngay." };
        return G[lang] || G.en;
    }
    const L: Record<string, string> = {
        zh: `💁 已为您安排客服 ${name}，马上回复您。`,
        en: `💁 ${name} from our team will reply to you shortly.`,
        es: `💁 ${name}, de nuestro equipo, te responderá enseguida.`,
        ja: `💁 担当の ${name} がまもなくお返事します。`,
        ko: `💁 상담원 ${name}님이 곧 답변드릴게요.`,
        vi: `💁 Nhân viên ${name} sẽ trả lời bạn ngay.`,
    };
    return L[lang] || L.en;
}
async function cfgGet(db: D1Database, k: string): Promise<string | null> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null);
    return r?.v == null ? null : String(r.v);
}
export async function loadQ(db: D1Database, pid: number | null): Promise<QState> { return parseQ(await cfgGet(db, qKey(pid))); }
export async function saveQ(db: D1Database, pid: number | null, s: QState): Promise<void> {
    await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES (?, ?)").bind(qKey(pid), JSON.stringify({ q: s.q.slice(0, 200), a: s.a })).run();
}
export async function loadCaps(db: D1Database): Promise<Record<number, number>> { return parseCaps(await cfgGet(db, "site_chat_cap")); }
export async function setCap(db: D1Database, member: number, n: number): Promise<void> {
    const caps = await loadCaps(db);
    caps[member] = Math.max(0, Math.min(CAP_MAX, Math.floor(n)));
    await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES ('site_chat_cap', ?)").bind(JSON.stringify(caps)).run();
}
export async function agentsOf(db: D1Database, pid: number | null, now: number): Promise<Agent[]> {
    const caps = await loadCaps(db);
    const rows = ((await db.prepare(`SELECT id, name, alias, kind, project_id, last_seen_at FROM board_members WHERE status = 'active' AND kind IN (${HUMAN_KINDS.map(() => "?").join(",")})`).bind(...HUMAN_KINDS).all().catch(() => ({ results: [] }))).results || []) as any[];
    return rows.filter((r) => r.kind === "boss" || (r.project_id == null ? null : Number(r.project_id)) === pid)
        .map((r) => ({ id: Number(r.id), name: String(r.name || ""), shown: visitorFacingName(String(r.alias || ""), String(r.name || "")), cap: caps[Number(r.id)] ?? CAP_DEFAULT, online: now - Number(r.last_seen_at || 0) <= ONLINE_MS }));
}
