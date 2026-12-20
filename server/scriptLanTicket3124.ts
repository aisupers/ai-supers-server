import { hmacHex } from "./board";
export const SCRIPT_LAN_TTL_S = 15 * 60;
export const SCRIPT_LAN_DONE_GRACE_S = 24 * 3600;
export const SCRIPT_LAN_RECEIVER_MIN_V = 2;
const sigInput = (body: string, receiverTokenId: number) => `script-lan2:${body}:${Math.max(0, Math.floor(Number(receiverTokenId) || 0))}`;
export async function mintScriptLanTicket(secret: string, a: {
    memberId: number;
    sessionId: number;
    fileId: number;
    size: number;
    scriptId: number;
    receiverTokenId: number;
}, nowS = Math.floor(Date.now() / 1000)): Promise<{
    ticket: string;
    exp: number;
}> {
    const exp = nowS + SCRIPT_LAN_TTL_S;
    const body = [a.memberId, a.sessionId, a.fileId, a.size, a.scriptId].map((x) => Math.max(0, Math.floor(Number(x) || 0))).join(".") + "." + exp;
    return { ticket: `ls1.${body}.${await hmacHex(secret, sigInput(body, a.receiverTokenId))}`, exp };
}
export const SCRIPT_LAN_TICKET_RE = /^ls1\.(\d{1,12})\.(\d{1,12})\.(\d{1,12})\.(\d{1,13})\.(\d{1,12})\.(\d{1,12})\.([0-9a-f]{64})$/;
export async function checkScriptLanTicket(secret: string, ticket: string, callerTokenId: number, nowS = Math.floor(Date.now() / 1000), graceS = 0): Promise<{
    memberId: number;
    sessionId: number;
    fileId: number;
    size: number;
    scriptId: number;
    exp: number;
} | null> {
    const m = SCRIPT_LAN_TICKET_RE.exec(String(ticket || ""));
    if (!m || !secret || !(Number(callerTokenId) > 0))
        return null;
    const exp = Number(m[6]);
    if (exp + Math.max(0, graceS) < nowS || exp > nowS + SCRIPT_LAN_TTL_S + 60)
        return null;
    const want = await hmacHex(secret, sigInput(`${m[1]}.${m[2]}.${m[3]}.${m[4]}.${m[5]}.${m[6]}`, callerTokenId));
    let diff = want.length ^ m[7].length;
    for (let i = 0; i < want.length; i++)
        diff |= want.charCodeAt(i) ^ m[7].charCodeAt(i);
    if (diff)
        return null;
    return { memberId: Number(m[1]), sessionId: Number(m[2]), fileId: Number(m[3]), size: Number(m[4]), scriptId: Number(m[5]), exp };
}
export type ScriptSyncMode = "auto" | "lan" | "cloud";
export const syncModeOf = (v: unknown): ScriptSyncMode => (v === "lan" || v === "cloud" ? v : "auto");
export function scriptSyncPlan(mode: unknown, lanCap: boolean): "lan" | "cloud" | "none" {
    const m = syncModeOf(mode);
    if (m === "cloud")
        return "cloud";
    if (!lanCap)
        return m === "lan" ? "none" : "cloud";
    return "lan";
}
export const scriptSyncAfterLanFail = (mode: unknown): "cloud" | "fail" => (syncModeOf(mode) === "lan" ? "fail" : "cloud");
