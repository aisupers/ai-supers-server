import { hmacHex } from "./board";
export const SCRIPT_UP_TTL_S = 6 * 3600;
export async function mintScriptUpTicket(secret: string, memberId: number, sessionId: number, uploadId: number, nowS = Math.floor(Date.now() / 1000)): Promise<{
    ticket: string;
    exp: number;
}> {
    const exp = nowS + SCRIPT_UP_TTL_S;
    const body = `${Math.floor(memberId)}.${Math.floor(sessionId)}.${Math.floor(uploadId)}.${exp}`;
    return { ticket: `su1.${body}.${await hmacHex(secret, "script-up:" + body)}`, exp };
}
export async function checkScriptUpTicket(secret: string, ticket: string, nowS = Math.floor(Date.now() / 1000)): Promise<{
    memberId: number;
    sessionId: number;
    uploadId: number;
    exp: number;
} | null> {
    const m = /^su1\.(\d{1,12})\.(\d{1,12})\.(\d{1,12})\.(\d{1,12})\.([0-9a-f]{64})$/.exec(String(ticket || ""));
    if (!m || !secret)
        return null;
    const exp = Number(m[4]);
    if (exp < nowS || exp > nowS + SCRIPT_UP_TTL_S + 60)
        return null;
    const want = await hmacHex(secret, `script-up:${m[1]}.${m[2]}.${m[3]}.${m[4]}`);
    let diff = want.length ^ m[5].length;
    for (let i = 0; i < want.length; i++)
        diff |= want.charCodeAt(i) ^ m[5].charCodeAt(i);
    if (diff)
        return null;
    return { memberId: Number(m[1]), sessionId: Number(m[2]), uploadId: Number(m[3]), exp };
}
export const SCRIPT_UP_TESTERS: ReadonlyArray<{
    memberId: number;
    until: number;
}> = [
    { memberId: 10, until: Date.UTC(2026, 9, 23, 5, 0, 0) },
];
export function canScriptUpload(kind: unknown, memberId: unknown, now = Date.now()): boolean {
    if (String(kind) === "boss")
        return true;
    const id = Number(memberId);
    return SCRIPT_UP_TESTERS.some((t) => t.memberId === id && now < t.until);
}
export async function scriptUpWebSession(db: D1Database, sessionId: unknown): Promise<boolean> {
    if (!(Number(sessionId) > 0))
        return false;
    try {
        return (await (await import("./board")).sessionSourceOf(db, Number(sessionId))) === "web";
    }
    catch {
        return false;
    }
}
