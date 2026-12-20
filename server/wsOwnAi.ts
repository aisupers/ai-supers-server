import { chatStep, type AiCfg } from "./wsAiMember";
import { isOssBuild } from "../shared/ossBuild";
export async function ownTranslate(cfg: AiCfg, text: string, from: string, to: string): Promise<string> {
    const T = await import("./boardTranslate");
    try {
        const r = await chatStep(cfg, [{ role: "system", content: T.trPrompt(from, to) }, { role: "user", content: text }], [], 25000);
        const out = String(r?.text || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
        return out && !T.looksWrong(text, out) ? out : "";
    }
    catch {
        return "";
    }
}
export async function wsPaidOnly(home: D1Database, ws: number, want: number): Promise<{
    ok: number;
    fromBalance: number;
}> {
    return { ok: Math.max(0, want), fromBalance: 0 };
    const { wsTopupCount } = await import("./boardWsPolicy");
    const n = Math.min(want, await wsTopupCount(home, ws));
    return { ok: n, fromBalance: n };
}
export const NEED_KEY_WEB = "接您自己的 AI 钥匙，或者充值，才能用翻译和语音转文字（设置「模型钥匙（API）」/ 工作台管理「充值」）";
export const NEED_TOPUP_WEB = "充值后才能用翻译和语音转文字（控制台「充值」）";
export const NEED_KEY_APP = "接您自己的 AI 钥匙才能用翻译和语音转文字（设置「模型钥匙（API）」）";
