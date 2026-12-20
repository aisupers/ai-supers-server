import { join } from "node:path";
import { createDispatcher } from "./queue.mjs";
import { runAiTask, DEFAULTS, loadLimits } from "./aiRun.mjs";
import { startResourceWatch, readResources } from "./resources.mjs";
export { PROGRAMS, programOf } from "./programs.mjs";
export { runAiTask, taskPrompt, HANDOFF_PROMPT, HANDOFF_FILE, handoffFileOf, readAiState, parseRetryAt, loadLimits } from "./aiRun.mjs";
export { createDispatcher } from "./queue.mjs";
export { suggestParallel, readResources } from "./resources.mjs";
export function convOf(f) {
    const id = Math.floor(Number(f?.conv) || 0);
    return id > 0 ? { conv: id, ...(f.temp === true ? { temp: true } : {}) } : {};
}
const RUN_ERR = { stalled: "stuck", failed: "failed", spawn: "spawn", quota: "quota", auth: "auth", noreply: "no_reply" };
export function createRunner({ dataDir, api = null, getAi = null, onEvent = () => { }, onResources = () => { }, env, run, resourceEveryMs, watchResources = true, maxParallel = null, beforeResume = null }) {
    const localMax = maxParallel == null ? null : Math.max(1, Math.floor(maxParallel));
    let manual = localMax;
    let cfg = { ctxHandoffPct: DEFAULTS.ctxThresholdPct, stallMs: DEFAULTS.stallMs };
    const limits = loadLimits(join(dataDir, "limits.json"));
    const ais = new Map(), names = new Map();
    const call = async (m, p, b) => { if (!api)
        return null; try {
        return await api(m, p, b);
    }
    catch (e) {
        onEvent({ type: "api_error", path: p, status: e?.status, code: e?.code, message: String(e?.message || e) });
        return null;
    } };
    const dispatcher = createDispatcher({
        maxParallel: manual ?? readResources().suggested,
        beforeResume,
        onEvent: (e) => {
            const who = names.get(String(e.aiId)) || String(e.aiId), r = e.result || {};
            if (e.type === "error")
                e.message = r.kind === "stalled" ? `${who} 卡住了（${r.error}），已停；看连接器日志` : r.kind === "spawn" ? `${who} 起不来：找不到程序或没权限（${String(r.error || "").slice(0, 120)}）` : r.kind === "noreply" ? `${who} 跑完了但没在群里回话（提醒后重跑一次还是没回），这条记着；在 App 里点「重启这个 AI」重跑` : `${who} 这次没跑成：${String(r.error || "").slice(0, 160)}`;
            if (e.type === "context")
                e.message = `${who} 上下文满了，已写交接、换新会话重跑这条`;
            if (e.type === "paused")
                e.message = r.kind === "quota" ? `${who} 的额度用完了，${new Date(e.retryAt).toLocaleString()} 再跑这条` : r.kind === "auth" ? `${who} 登录过期了，这条先留着；在这台电脑上重新登录后会自动补跑` : `${who} 起不来（${String(r.error || "").slice(0, 120)}），这条先留着；修好后会自动补跑`;
            onEvent(e);
            if (e.type === "done" || e.type === "error" || e.type === "paused") {
                if (r.dropped)
                    return;
                call("POST", "/api/board/computers/run", { ai: e.aiId, id: e.msgId, ok: e.type === "done", ms: r.ms ?? null, ctx_pct: r.ctxPct ?? null, err: e.type === "done" ? null : RUN_ERR[r.kind] || "failed", ...(e.type === "paused" ? { retry_at: e.retryAt, pending: true } : {}) });
            }
        },
        runTask: async (task, { signal } = {}) => {
            const c = getAi ? await getAi(task.aiId) : ais.get(String(task.aiId));
            if (!c) {
                onEvent({ type: "dropped", aiId: task.aiId, msgId: task.msgId, message: "不是挂在这台电脑上的 AI" });
                return { ok: true, dropped: true };
            }
            if (c.name)
                names.set(String(task.aiId), c.name);
            const ai = { aiId: task.aiId, folder: join(dataDir, "ai", String(c.folder || task.aiId)), program: c.program || "claude-code", model: c.model, args: c.args, boardBase: c.boardBase || null, mcpLock: c.mcpLock, convTmpRoot: join(dataDir, "conv-tmp", String(task.aiId).replace(/[^\w-]/g, "_")) };
            if (c.folder && /^\/|^[A-Za-z]:[\\/]/.test(String(c.folder)))
                ai.folder = String(c.folder);
            return runAiTask(ai, task, { stallMs: cfg.stallMs, ctxThresholdPct: cfg.ctxHandoffPct, env, run, signal, limits, requireReply: true });
        },
    });
    const stopWatch = watchResources ? startResourceWatch((r) => { if (manual == null)
        dispatcher.setMaxParallel(r.suggested); try {
        onResources({ ...r, maxParallel: dispatcher.maxParallel, manual: manual != null });
    }
    catch { } }, resourceEveryMs ? { everyMs: resourceEveryMs } : {}) : () => { };
    return {
        configure(me = {}) {
            if (me.ctx_handoff_pct != null)
                cfg.ctxHandoffPct = Number(me.ctx_handoff_pct);
            if (me.stuck_minutes != null)
                cfg.stallMs = Math.max(1, Number(me.stuck_minutes)) * 60000;
            if ("max_parallel" in me) {
                manual = me.max_parallel == null ? localMax : Math.max(1, Math.floor(me.max_parallel));
                dispatcher.setMaxParallel(manual ?? readResources().suggested);
            }
            if (Array.isArray(me.ais)) {
                ais.clear();
                for (const a of me.ais) {
                    ais.set(String(a.ai_id), { program: a.program, folder: a.folder, name: a.name });
                    if (a.name)
                        names.set(String(a.ai_id), a.name);
                }
            }
            return { ...cfg, maxParallel: dispatcher.maxParallel, ais: ais.size };
        },
        async handleFrame(f) {
            if (!f || f.t !== "ai" || f.ai == null || f.id == null)
                return false;
            await call("POST", "/api/board/computers/ack", { ai: f.ai, id: f.id });
            return dispatcher.enqueue({ aiId: f.ai, msgId: f.id, channel: f.ch, kind: f.kind, skipped: f.skipped, ...convOf(f) });
        },
        submit(msg) { return dispatcher.enqueue({ aiId: msg.aiId, msgId: msg.msgId, channel: msg.channel, kind: msg.kind }); },
        status: () => dispatcher.status(),
        resumeAi: (aiId) => dispatcher.resume(aiId),
        restartAi: (aiId) => dispatcher.restart(aiId),
        setMaxParallel(n) { manual = n == null ? null : Math.max(1, Math.floor(n)); dispatcher.setMaxParallel(manual ?? readResources().suggested); },
        get maxParallel() { return dispatcher.maxParallel; },
        get busy() { return dispatcher.busy; },
        get config() { return { ...cfg }; },
        async drain({ pollMs = 500, timeoutMs = 20 * 60 * 1000 } = {}) { const t0 = Date.now(); while (dispatcher.busy && Date.now() - t0 < timeoutMs)
            await new Promise((r) => setTimeout(r, pollMs)); stopWatch(); return dispatcher.busy === 0; },
        stop() { stopWatch(); },
    };
}
export function connectorRunner(opts = {}) {
    let runner = null, ctxRef = null;
    const listeners = new Set();
    const onEvent = (e) => { try {
        opts.onEvent?.(e);
    }
    catch { } if (["paused", "error", "done", "context"].includes(e.type))
        for (const f of listeners) {
            try {
                f(e);
            }
            catch { }
        } };
    const ensure = (ctx) => {
        ctxRef = ctx || ctxRef;
        if (!runner)
            runner = createRunner({
                dataDir: ctxRef.dir,
                beforeResume: async (aiId) => (ctxRef.checkAi ? ctxRef.checkAi(aiId) : true),
                api: async (m, p, b) => (p.endsWith("/ack") ? ctxRef.api.ack(b.ai, b.id) : p.endsWith("/run") ? ctxRef.api.run(b) : null),
                getAi: async (aiId) => { const a = (ctxRef.me?.ais || []).find((x) => String(x.ai_id) === String(aiId)); return a ? { program: a.program, folder: ctxRef.aiFolder(aiId), name: a.name, boardBase: ctxRef.api?.base || null } : null; },
                ...opts,
                onEvent,
            });
        return runner;
    };
    return {
        onConfig(me, ctx) { const { ais, ...rest } = me || {}; return ensure(ctx).configure(rest); },
        onTask(t, ctx) { return ensure(ctx).handleFrame({ t: "ai", ai: t.ai, id: t.id, ch: t.ch, kind: t.kind, skipped: t.skipped, ...convOf(t) }); },
        restartAi(ai) { return runner ? runner.restartAi(ai) : false; },
        resumeAi(ai) { return runner ? runner.resumeAi(ai) : false; },
        stop() { runner?.stop(); },
        holds() {
            const out = {};
            for (const x of runner ? runner.status() : []) {
                if (x.state === "paused")
                    out[x.aiId] = { reason: x.lastError === "quota" ? "rate_limit" : x.lastError || "blocked", until: x.pausedUntil, queued: x.queued };
                else if (x.state === "error")
                    out[x.aiId] = { reason: "stuck", until: null, queued: x.queued, detail: String(x.lastError || "").slice(0, 200) };
                else if (x.lastError === "context")
                    out[x.aiId] = { reason: "context", until: null, queued: x.queued };
            }
            return out;
        },
        onChange(f) { listeners.add(f); return () => listeners.delete(f); },
        get runner() { return runner; },
        get busy() { return runner ? runner.busy : 0; },
    };
}
