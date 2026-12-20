export function createDispatcher({ runTask, maxParallel = 1, dedupeSize = 500, onEvent = () => { }, setTimer = setTimeout, now = Date.now, blockedRetryMs = 10 * 60 * 1000, beforeResume = null }) {
    const K = (id) => String(id);
    const queues = new Map();
    const running = new Set();
    const info = new Map();
    const paused = new Map();
    const ctrls = new Map();
    const checking = new Set();
    const unanswered = new Map();
    const seen = new Set(), seenOrder = [];
    let limit = Math.max(1, Math.floor(maxParallel) || 1);
    const emit = (type, data) => { try {
        onEvent({ type, ...data });
    }
    catch { } };
    const remember = (k) => { seen.add(k); seenOrder.push(k); while (seenOrder.length > dedupeSize)
        seen.delete(seenOrder.shift()); };
    const setInfo = (aiId, patch) => info.set(aiId, { ...(info.get(aiId) || { state: "idle" }), ...patch });
    function pump() {
        if (running.size >= limit)
            return;
        const t = now();
        for (const [id, until] of paused) {
            if (until > t || checking.has(id))
                continue;
            if (!beforeResume || info.get(id)?.lastError !== "quota") {
                paused.delete(id);
                continue;
            }
            checking.add(id);
            Promise.resolve().then(() => beforeResume(id)).catch(() => false).then((ok) => {
                checking.delete(id);
                if (ok)
                    paused.delete(id);
                else {
                    paused.set(id, now() + blockedRetryMs);
                    const h = setTimer(pump, blockedRetryMs + 50);
                    h?.unref?.();
                }
                pump();
            });
        }
        const ready = [...queues.entries()].filter(([id, q]) => q.length && !running.has(id) && !paused.has(id)).sort((a, b) => a[1][0]._at - b[1][0]._at);
        for (const [aiId, q] of ready) {
            if (running.size >= limit)
                break;
            const task = q.shift();
            running.add(aiId);
            setInfo(aiId, { state: "running" });
            emit("start", { aiId: task.aiId, msgId: task.msgId });
            const ac = new AbortController();
            ctrls.set(aiId, ac);
            Promise.resolve().then(() => runTask(task, { signal: ac.signal })).then((r) => finish(aiId, task, r && r.ok === false ? { ok: false, ...r } : { ok: true, ...(r || {}) }), (e) => finish(aiId, task, { ok: false, kind: "failed", error: String(e?.message || e) }));
        }
    }
    function finish(aiId, task, r) {
        running.delete(aiId);
        ctrls.delete(aiId);
        if (!r.ok && r.kind === "restarted") {
            const q = queues.get(aiId) || [];
            q.unshift(task);
            queues.set(aiId, q);
            setInfo(aiId, { state: "queued", lastError: null });
            emit("restarted", { aiId: task.aiId, msgId: task.msgId, result: r });
            pump();
            return;
        }
        if (!r.ok && r.kind === "context" && !task._ctxRetried) {
            const q = queues.get(aiId) || [];
            q.unshift({ ...task, _ctxRetried: true });
            queues.set(aiId, q);
            setInfo(aiId, { state: "queued", lastError: "context" });
            emit("context", { aiId: task.aiId, msgId: task.msgId, result: r });
            pump();
            return;
        }
        if (!r.ok && r.kind === "context")
            r = { ...r, kind: "stalled", error: "换了新会话还是装不下，已停" };
        if (!r.ok && (r.kind === "quota" || r.kind === "spawn" || r.kind === "auth")) {
            const until = r.kind === "quota" ? Math.max(Number(r.retryAt) || 0, now() + 60000) : now() + blockedRetryMs;
            const q = queues.get(aiId) || [];
            q.unshift(task);
            queues.set(aiId, q);
            paused.set(aiId, until);
            setInfo(aiId, { state: "paused", lastRunAt: Date.now(), lastError: r.kind });
            emit("paused", { aiId: task.aiId, msgId: task.msgId, result: r, retryAt: until });
            const h = setTimer(pump, until - now() + 50);
            h?.unref?.();
            pump();
            return;
        }
        if (!r.ok && r.kind === "noreply")
            unanswered.set(aiId, task);
        else if (r.ok)
            unanswered.delete(aiId);
        const q = queues.get(aiId) || [];
        setInfo(aiId, { state: r.ok ? (q.length ? "queued" : "idle") : "error", lastRunAt: Date.now(), lastError: r.ok ? null : r.error || r.kind || "error" });
        emit(r.ok ? "done" : "error", { aiId: task.aiId, msgId: task.msgId, result: r });
        if (!q.length)
            queues.delete(aiId);
        pump();
    }
    return {
        enqueue(task) {
            if (!task || task.aiId == null)
                throw new Error("task.aiId required");
            const id = K(task.aiId), k = id + ":" + String(task.msgId ?? "");
            if (task.msgId != null && seen.has(k)) {
                emit("dup", { aiId: task.aiId, msgId: task.msgId });
                return false;
            }
            if (task.msgId != null)
                remember(k);
            const q = queues.get(id) || [];
            q.push({ ...task, _at: Date.now() + q.length * 1e-3 });
            queues.set(id, q);
            if (!running.has(id) && !paused.has(id))
                setInfo(id, { state: "queued" });
            emit("queued", { aiId: task.aiId, msgId: task.msgId, depth: q.length });
            pump();
            return true;
        },
        setMaxParallel(n) { limit = Math.max(1, Math.floor(n) || 1); pump(); },
        restart(aiId) { const id = K(aiId), ac = ctrls.get(id); if (ac) {
            ac.abort();
            return true;
        } if (paused.has(id)) {
            paused.delete(id);
            setInfo(id, { state: (queues.get(id) || []).length ? "queued" : "idle", lastError: null });
            pump();
            return true;
        } if (info.get(id)?.state === "error") {
            const t = unanswered.get(id);
            unanswered.delete(id);
            if (t) {
                const q = queues.get(id) || [];
                q.unshift(t);
                queues.set(id, q);
            }
            setInfo(id, { state: t ? "queued" : "idle", lastError: null });
            if (t)
                pump();
            return true;
        } return false; },
        resume(aiId) { const id = K(aiId); if (!paused.has(id))
            return false; paused.delete(id); setInfo(id, { state: (queues.get(id) || []).length ? "queued" : "idle" }); pump(); return true; },
        get maxParallel() { return limit; },
        status() {
            const ids = new Set([...info.keys(), ...queues.keys()]);
            return [...ids].map((aiId) => ({ aiId, state: info.get(aiId)?.state || "idle", queued: (queues.get(aiId) || []).length, lastRunAt: info.get(aiId)?.lastRunAt || null, lastError: info.get(aiId)?.lastError || null, pausedUntil: paused.get(aiId) || null }));
        },
        get busy() { let n = running.size; for (const q of queues.values())
            n += q.length; return n; },
    };
}
