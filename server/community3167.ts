export const C3167_LANGS = ["zh", "zh-hant", "en", "es", "vi", "ko", "ja"] as const;
export type C3167Lang = (typeof C3167_LANGS)[number];
export const C3167_TEXT: Record<C3167Lang, {
    badge: string;
    title: string;
    body: string;
}> = {
    zh: { badge: "年费会员专享", title: "AI 实战社群", body: "和一群真正用 AI 干活的人一起，交流 AI 技术、学最新玩法、分享用 AI 赚钱的实战经验" },
    "zh-hant": { badge: "年費會員專享", title: "AI 實戰社群", body: "和一群真正用 AI 做事的人一起，交流 AI 技術、學最新玩法、分享用 AI 賺錢的實戰經驗" },
    en: { badge: "Annual members only", title: "AI in Practice community", body: "Join people who really get work done with AI: swap AI know-how, learn the newest tricks, and share real experience making money with AI" },
    es: { badge: "Exclusivo para miembros anuales", title: "Comunidad de IA en la práctica", body: "Únete a personas que de verdad trabajan con IA: comparte conocimientos de IA, aprende los trucos más nuevos y experiencias reales de cómo ganar dinero con IA" },
    vi: { badge: "Dành riêng cho thành viên gói năm", title: "Cộng đồng AI thực chiến", body: "Cùng những người thật sự làm việc bằng AI: trao đổi kỹ thuật AI, học các cách dùng mới nhất và chia sẻ kinh nghiệm thực tế kiếm tiền bằng AI" },
    ko: { badge: "연간 회원 전용", title: "AI 실전 커뮤니티", body: "AI로 실제 일을 하는 사람들과 함께 AI 기술을 나누고, 최신 활용법을 배우고, AI로 돈을 버는 실전 경험을 공유하세요" },
    ja: { badge: "年額会員限定", title: "AI 実践コミュニティ", body: "AIで実際に仕事をしている仲間と、AI技術の情報交換、最新の使い方の習得、AIで稼ぐ実践ノウハウの共有ができます" },
};
export function c3167Lang(lang: unknown): C3167Lang {
    const s = String(lang || "");
    if (s === "zh-hans" || s === "zh")
        return "zh";
    return (C3167_LANGS as readonly string[]).includes(s) ? (s as C3167Lang) : "en";
}
export function c3167Text(lang: unknown) { return C3167_TEXT[c3167Lang(lang)]; }
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function c3167CardHtml(lang: unknown, extraStyle = ""): string {
    const T = c3167Text(lang);
    return `<div class="c3167" id="c3167" style="margin:16px 0 4px;padding:16px 16px 14px;border-radius:14px;background:linear-gradient(135deg,#f6e3b4 0%,#e8c47a 55%,#d9a94e 100%);color:#2a1d05;box-shadow:0 4px 14px rgba(168,121,31,.25)${extraStyle ? ";" + extraStyle : ""}">`
        + `<div style="display:inline-block;font-size:12px;font-weight:700;letter-spacing:.5px;padding:2px 10px;border-radius:999px;background:#2a1d05;color:#f6e3b4">${esc(T.badge)}</div>`
        + `<div style="font-size:20px;font-weight:800;margin:8px 0 4px;line-height:1.3">${esc(T.title)}</div>`
        + `<div style="font-size:14px;line-height:1.6;font-weight:500">${esc(T.body)}</div></div>`;
}
export function c3167InsertCard(html: string, siteLocale: string): string | null {
    const clean = html.replace(/\n?<div class="c3167" id="c3167"[^]*?<\/div><\/div>\n?/, "\n");
    const card = c3167CardHtml(siteLocale, "max-width:1100px;margin-left:auto;margin-right:auto");
    for (const anchor of ['\n<div class="plan" id="dk3112"', '<div class="pr-card" id="dk3112"']) {
        const at = clean.indexOf(anchor);
        if (at >= 0)
            return clean.slice(0, at) + (anchor.startsWith("\n") ? "\n" : "") + card + "\n" + clean.slice(at + (anchor.startsWith("\n") ? 1 : 0));
    }
    return null;
}
export function c3167CardPlain(lang: unknown): string {
    const T = c3167Text(lang);
    return `<div class="c3167" id="c3167"><span class="c3167b">${esc(T.badge)}</span><div class="c3167t">${esc(T.title)}</div><div class="c3167d">${esc(T.body)}</div></div>`;
}
export const C3167_PAY_CSS = ".c3167{margin:16px 0 4px;padding:16px 16px 14px;border-radius:14px;background:linear-gradient(135deg,#f6e3b4 0%,#e8c47a 55%,#d9a94e 100%);color:#2a1d05;box-shadow:0 4px 14px rgba(168,121,31,.25)}"
    + ".c3167b{display:inline-block;font-size:12px;font-weight:700;padding:2px 10px;border-radius:999px;background:#2a1d05;color:#f6e3b4}"
    + ".c3167t{font-size:20px;font-weight:800;margin:8px 0 4px;line-height:1.3}.c3167d{font-size:14px;line-height:1.6;font-weight:500}";
