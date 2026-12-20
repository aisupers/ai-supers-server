import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { programOf, codexUserMcpNames } from "./programs.mjs";
import { runProcess } from "./exec.mjs";
export const HANDOFF_FILE = "交接.md";
export function handoffFileOf(conv) { return conv && !conv.temp && conv.id > 0 ? `交接-对话${conv.id}.md` : HANDOFF_FILE; }
export const BOARD_KEY_ENV = "AISUPERS_BOARD_KEY";
export function boardMcpFor(ai, prog, env) {
    if (prog?.label !== "Codex" || !ai?.boardBase)
        return { board: null, env };
    let key = "";
    try {
        key = readFileSync(join(ai.folder, ".boardkey"), "utf8").trim();
    }
    catch { }
    if (!key)
        return { board: null, env };
    const base = { ...(env || process.env) }, ca = base.NODE_EXTRA_CA_CERTS;
    return { board: { url: String(ai.boardBase).replace(/\/+$/, "") + "/board/mcp", envVar: BOARD_KEY_ENV }, env: { ...base, [BOARD_KEY_ENV]: key, ...(ca && !base.CODEX_CA_CERTIFICATE ? { CODEX_CA_CERTIFICATE: ca } : {}) } };
}
export const DEFAULTS = { stallMs: 15 * 60 * 1000, ctxThresholdPct: 60 };
export function mcpLockFor(ai, prog, env) {
    const e = env || process.env;
    if (prog?.label === "Codex")
        return { userMcp: codexUserMcpNames({ codexHome: e.CODEX_HOME || undefined }), env: e };
    const f = join(ai.folder, ".mcp.json");
    return { mcpConfig: existsSync(f) ? f : null, env: { ...e, ENABLE_CLAUDEAI_MCP_SERVERS: "false" } };
}
export function noReplyPrompt(task) {
    return `你刚才这一轮结束了，但没有用工作台 MCP 的 send_message 在群里回复（窗口 ${task.channel ?? "?"}，编号 ${task.msgId ?? "?"}）。找你的人看不到任何回复。现在用 send_message 回复这条；工作台工具调不通的话，就把调不通的原因写清楚再结束。`;
}
export const NO_REPLY_ERROR = "跑完了但没在群里回话（提醒后又跑了一次还是没回）；看连接器日志，或在 App 里点「重启这个 AI」重跑这条";
export function taskPrompt(task, { fresh = false, handoffFile = HANDOFF_FILE } = {}) {
    const head = fresh ? `先读当前文件夹里的 ${handoffFile}（上一段会话的交接），再处理下面这条。\n` : "";
    const n = Math.floor(Number(task.skipped) || 0);
    const skip = n > 0 ? `你离线了一阵，这期间还有 ${n} 条更早找你的消息不再一条条回（已经过时了）。回这条时开头先用这个对话用的语言说一句，例如「我离线了一阵，期间还有 ${n} 条没回，要我回哪条点名说。」，再回这条本身；别去翻、也别补回那 ${n} 条。` : "";
    return `${head}群里有新消息找你：窗口 ${task.channel ?? "?"}，编号 ${task.msgId ?? "?"}。用工作台 MCP 的 read_messages 读这一条和上下文，然后用 send_message 回复。这条要是引用了别的消息（开头「↩ 回复 #N」），先读被引用的那条，针对它回答；每条找你的消息单独回，不要和别的合成一条。${task.kind === "all" ? "这条是 @所有人：每个 AI 都要各回一次，别的 AI 先回过也照样回（不算重复）。" : ""}${skip}做完就结束这一轮。`;
}
export function loadLimits(extraFile) {
    const read = (f) => { try {
        return JSON.parse(readFileSync(f, "utf8"));
    }
    catch {
        return {};
    } };
    const base = read(fileURLToPath(new URL("../limits.json", import.meta.url))), extra = extraFile ? read(extraFile) : {};
    const re = (k) => { const parts = [...(base[k] || []), ...(Array.isArray(extra[k]) ? extra[k] : [])].filter((x) => { try {
        new RegExp(x);
        return typeof x === "string" && x.length;
    }
    catch {
        return false;
    } }); return parts.length ? new RegExp(parts.join("|"), "i") : /$^/; };
    return { quota: re("quota"), auth: re("auth"), context: re("context") };
}
const LIMITS = loadLimits();
export const QUOTA_RE = LIMITS.quota;
export const AUTH_RE = LIMITS.auth;
export const CONTEXT_RE = LIMITS.context;
export function parseRetryAt(text, now = Date.now()) {
    const s = String(text || "");
    const ep = /\|(\d{10})\b/.exec(s);
    if (ep)
        return Number(ep[1]) * 1000;
    for (const h of s.matchAll(/\bin\s+(?:(\d+)\s*h(?:ours?|rs?)?\b\s*)?(?:(\d+)\s*m(?:in(?:utes?|s)?)?\b)?/gi))
        if (h[1] || h[2])
            return now + ((Number(h[1]) || 0) * 60 + (Number(h[2]) || 0)) * 60000;
    return now + 30 * 60000;
}
export const handoffPrompt = (file = HANDOFF_FILE) => `上下文快满了，要换新会话。把下面几样写进当前文件夹的 ${file}（整份覆盖）：现在在做什么 / 做到哪一步 / 下一步 / 在等谁 / 关键文件和分支。只写这个文件，不要在群里发消息。`;
export const HANDOFF_PROMPT = handoffPrompt();
const stateFile = (folder) => join(folder, "session.json");
const SESSION_GONE = /No conversation found with session ID|no rollout found|thread\/session not found/i;
export async function readAiState(folder) {
    try {
        return JSON.parse(await readFile(stateFile(folder), "utf8")) || {};
    }
    catch {
        return {};
    }
}
export async function writeAiState(folder, st) {
    await mkdir(folder, { recursive: true });
    const f = stateFile(folder), tmp = f + ".tmp";
    await writeFile(tmp, JSON.stringify(st, null, 2), { mode: 0o600 });
    await rename(tmp, f);
}
export async function runAiTask(ai, task, opts = {}) {
    const prog = programOf(ai.program), run = opts.run || runProcess;
    const stallMs = opts.stallMs ?? DEFAULTS.stallMs, threshold = Number(ai.ctxThresholdPct ?? opts.ctxThresholdPct ?? DEFAULTS.ctxThresholdPct);
    try {
        await mkdir(ai.folder, { recursive: true });
    }
    catch (e) {
        return { ok: false, kind: "spawn", attempts: 0, sessionId: null, ctxPct: null, handedOff: false, ms: 0, error: `AI 文件夹建不了：${ai.folder}（${e?.code || e?.message || e}）` };
    }
    const all = await readAiState(ai.folder);
    const convId = Math.floor(Number(task.conv) || 0) > 0 ? Math.floor(Number(task.conv)) : 0;
    const prev = convId ? (all.convs && typeof all.convs === "object" ? all.convs[String(convId)] : null) || {} : all;
    const temp = convId > 0 && (task.temp === true || prev.temp === true);
    const st = temp && prev.temp !== true ? { temp: true } : convId ? { ...prev, ...(temp ? { temp: true } : {}) } : prev;
    const conv = convId ? { id: convId, temp } : null;
    const handoffFile = handoffFileOf(conv);
    const cwd = temp ? join(ai.convTmpRoot || join(ai.folder, "..", "..", "conv-tmp", String(ai.aiId)), String(convId)) : ai.folder;
    if (temp) {
        try {
            await mkdir(cwd, { recursive: true, mode: 0o700 });
        }
        catch (e) {
            return { ok: false, kind: "spawn", attempts: 0, sessionId: null, ctxPct: null, handedOff: false, ms: 0, error: `临时对话的文件夹建不了：${cwd}（${e?.code || e?.message || e}）` };
        }
    }
    const save = (next) => writeAiState(ai.folder, convId ? { ...all, convs: { ...(all.convs && typeof all.convs === "object" ? all.convs : {}), [String(convId)]: next } } : next);
    const fresh = !st.sessionId && !!st.handedOffAt;
    const input = taskPrompt(task, { fresh, handoffFile });
    const HANDOFF = handoffPrompt(handoffFile);
    const lock = ai?.mcpLock === true ? mcpLockFor(ai, prog, opts.env) : { mcpConfig: undefined, userMcp: undefined, env: opts.env || process.env };
    const mcp = boardMcpFor(ai, prog, lock.env);
    const once = async (sessionId, text) => {
        const p = prog.parser(), { cmd, args } = prog.command({ sessionId, model: ai.model, args: ai.args, board: mcp.board, mcpConfig: lock.mcpConfig, userMcp: lock.userMcp, temp: temp ? { mcpFile: existsSync(join(ai.folder, ".mcp.json")) ? join(ai.folder, ".mcp.json") : null } : null });
        const r = await run({ cmd, args, cwd, env: mcp.env, input: text, stallMs, signal: opts.signal, onLine: (l) => p.onLine(l) });
        return { r, res: p.result() };
    };
    let attempts = 0, out, prompt = input, goneRetried = false, sentAny = false, replyRetried = false;
    for (;;) {
        attempts++;
        const resumeFrom = st.sessionId || null;
        out = await once(resumeFrom, prompt);
        if (out.r.aborted)
            return { ok: false, kind: "restarted", attempts, sessionId: out.res.sessionId || st.sessionId || null, ctxPct: null, handedOff: false, ms: out.r.ms };
        if (resumeFrom && !goneRetried && !out.r.stalled && (!out.res.ok || out.r.code !== 0) && SESSION_GONE.test(`${out.res.error || ""}\n${out.res.text || ""}\n${out.r.stderrTail || ""}`)) {
            goneRetried = true;
            st.sessionId = null;
            prompt = taskPrompt(task, { fresh: true, handoffFile });
            continue;
        }
        if (out.res.sent)
            sentAny = true;
        if (opts.requireReply && !replyRetried && !sentAny && !out.r.stalled && !out.r.spawnError && out.res.ok && out.r.code === 0) {
            replyRetried = true;
            st.sessionId = out.res.sessionId || st.sessionId || null;
            prompt = st.sessionId ? noReplyPrompt(task) : `${input}\n${noReplyPrompt(task)}`;
            continue;
        }
        if (!out.r.stalled || attempts >= 2 || sentAny)
            break;
    }
    const { r, res } = out;
    const sessionId = res.sessionId || st.sessionId || null;
    let ctxTokens = res.ctxTokens, window = res.contextWindow || Number(ai.contextWindow) || prog.contextWindow;
    if (prog.postRun && !r.stalled && res.ok) {
        const pr = await (opts.postRun || prog.postRun)({ sessionId }).catch(() => null);
        if (pr) {
            ctxTokens = pr.ctxTokens;
            window = pr.contextWindow || window;
        }
        else
            window = Number(ai.contextWindow) || 0;
    }
    const ctxPct = window && ctxTokens ? Math.round((ctxTokens / window) * 1000) / 10 : null;
    const base = { attempts, sessionId, ctxPct, handedOff: false, ms: r.ms };
    if (r.spawnError)
        return { ...base, ok: false, kind: "spawn", error: r.stderrTail };
    if (r.stalled) {
        await save({ ...st, sessionId, lastRunAt: Date.now(), lastError: "stalled" });
        return { ...base, ok: false, kind: "stalled", error: `${Math.round(stallMs / 60000)} 分钟没有任何输出，已停` };
    }
    const blob = `${res.error || ""}\n${res.text || ""}\n${r.stderrTail || ""}`;
    const limits = opts.limits || LIMITS;
    if ((!res.ok || r.code !== 0) && limits.context.test(blob)) {
        if (sessionId)
            await once(sessionId, HANDOFF).catch(() => null);
        await save({ ...st, program: ai.program, sessionId: null, handedOffAt: Date.now(), lastRunAt: Date.now(), lastError: "context" });
        return { ...base, sessionId: null, ok: false, kind: "context", error: "上下文满了，已交接、换新会话重跑" };
    }
    if ((!res.ok || r.code !== 0) && limits.quota.test(blob)) {
        await save({ ...st, program: ai.program, sessionId, lastRunAt: Date.now(), lastError: "quota" });
        return { ...base, ok: false, kind: "quota", retryAt: parseRetryAt(blob), error: "额度用完" };
    }
    if ((!res.ok || r.code !== 0) && limits.auth.test(blob)) {
        await save({ ...st, program: ai.program, sessionId, lastRunAt: Date.now(), lastError: "auth" });
        return { ...base, ok: false, kind: "auth", error: "登录过期或没登录：" + String(res.error || r.stderrTail).slice(0, 160) };
    }
    if (!res.ok || r.code !== 0) {
        await save({ ...st, sessionId, lastRunAt: Date.now(), lastError: res.error || `exit ${r.code}` });
        return { ...base, ok: false, kind: "failed", error: res.error || r.stderrTail.slice(-300) || `exit ${r.code}` };
    }
    if (opts.requireReply && !sentAny) {
        await save({ ...st, program: ai.program, sessionId, lastRunAt: Date.now(), lastError: "noreply" });
        return { ...base, ok: false, kind: "noreply", error: NO_REPLY_ERROR };
    }
    let next = { ...st, program: ai.program, sessionId, lastRunAt: Date.now(), lastCtxPct: ctxPct, lastError: null, handedOffAt: fresh ? null : st.handedOffAt ?? null };
    if (sessionId && ctxPct != null && ctxPct >= threshold) {
        const h = await once(sessionId, HANDOFF);
        if (!h.r.stalled && h.res.ok) {
            next = { ...next, sessionId: null, handedOffAt: Date.now() };
            base.handedOff = true;
        }
    }
    await save(next);
    return { ...base, ok: true, sessionId: next.sessionId ?? sessionId };
}
