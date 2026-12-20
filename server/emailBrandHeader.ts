import { L, type MailLang } from "./mailI18n";
export type EmailMark = {
    iconUrl: string;
    title: string;
};
export const PLATFORM_EMAIL_MARK: EmailMark = { iconUrl: "https://dlxai.ai/images/email-icon-dlxai.png", title: "DlxAi.Ai" };
export const PLATFORM_LEGAL_LINE = "DlxAi LLC · 5900 Balcones Dr Ste 100, Austin, TX 78731";
export const platformLegalLine = (mark?: EmailMark | null): string => (mark?.iconUrl ? PLATFORM_LEGAL_LINE : "");
export type HeaderBrand = {
    name: string;
    logoUrl?: string | null;
    mark?: EmailMark | null;
};
const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function platformSubtitle(lang: MailLang): string {
    return L(lang, { zh: "自动营销系统", en: "Automated Marketing System", es: "Sistema de marketing automatizado", vi: "Hệ thống marketing tự động", ko: "자동 마케팅 시스템", ja: "自動マーケティングシステム" });
}
export function emailBrandHeader(brand: HeaderBrand, lang: MailLang, ink = "#0f172a"): string {
    const m = brand.mark;
    if (m?.iconUrl) {
        return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>`
            + `<td style="padding:0 12px 0 0;vertical-align:middle"><img src="${esc(m.iconUrl)}" alt="${esc(m.title)}" width="40" height="40" style="display:block;width:40px;height:40px;border:0;outline:none;border-radius:9px"></td>`
            + `<td style="vertical-align:middle;text-align:left">`
            + `<div style="font-size:20px;line-height:24px;font-weight:700;color:${ink};letter-spacing:.2px">${esc(m.title)}</div>`
            + `<div style="font-size:13px;line-height:18px;color:#64748b">${esc(platformSubtitle(lang))}</div>`
            + `</td></tr></table>`;
    }
    const nameSpan = `<span style="font-size:18px;font-weight:700;color:${ink};vertical-align:middle">${esc(brand.name)}</span>`;
    return brand.logoUrl
        ? `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr><td style="padding:0 10px 0 0;vertical-align:middle"><img src="${esc(brand.logoUrl)}" alt="" height="36" style="display:block;height:36px;width:auto;max-width:160px;border:0;outline:none;border-radius:8px"></td><td style="vertical-align:middle">${nameSpan}</td></tr></table>`
        : nameSpan;
}
