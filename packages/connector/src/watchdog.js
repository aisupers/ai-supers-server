import { Worker } from "node:worker_threads";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
export const BEAT_MS = 30000;
export const STALL_MS = 120000;
export const SAFE_AFTER = 5;
export const CRASH_WINDOW_MS = 60 * 60000;
export const STABLE_MS = 10 * 60000;
export const CLEAN_CODES = new Set([0, 75, 129, 130, 143]);
const WORKER = `
const { parentPort, workerData } = process.getBuiltinModule("node:worker_threads");
let last = Date.now();
parentPort.on("message", (m) => { if (m === "beat") last = Date.now(); if (m === "stop") process.exit(0); });
setInterval(() => {
  if (Date.now() - last > workerData.stallMs) {
    try { process.getBuiltinModule("node:fs").appendFileSync(workerData.logFile, new Date().toISOString() + " watchdog: main loop stuck for " + Math.round((Date.now() - last) / 1000) + " s, killing the connector so the service starts it again\\n"); } catch {}
    process.kill(workerData.pid, "SIGKILL");
  }
}, workerData.checkMs);
`;
export function startWatchdog({ dir, beatMs = BEAT_MS, stallMs = STALL_MS, checkMs = 5000, clock = globalThis, WorkerImpl = Worker } = {}) {
    const w = new WorkerImpl(WORKER, { eval: true, workerData: { pid: process.pid, stallMs, checkMs, logFile: join(dir, "logs", "connector.log") } });
    w.unref?.();
    const t = clock.setInterval(() => { try {
        w.postMessage("beat");
    }
    catch { } }, beatMs);
    t?.unref?.();
    return { stop() { clock.clearInterval(t); try {
            w.postMessage("stop");
        }
        catch { } } };
}
const pidAlive = (pid) => { if (!(Number(pid) > 0))
    return false; try {
    process.kill(Number(pid), 0);
    return true;
}
catch (e) {
    return e?.code === "EPERM";
} };
export function crashGuard(dir, { pid = process.pid, alive = pidAlive } = {}) {
    const f = join(dir, "runs.json");
    const read = () => { try {
        const j = JSON.parse(readFileSync(f, "utf8"));
        return { open: j.open ?? null, pid: Number(j.pid) || null, unclean: Array.isArray(j.unclean) ? j.unclean.filter(Number.isFinite) : [] };
    }
    catch {
        return { open: null, pid: null, unclean: [] };
    } };
    const write = (j) => { try {
        writeFileSync(f, JSON.stringify(j) + "\n", { mode: 0o600 });
    }
    catch { } };
    let mine = null;
    return {
        start(now = Date.now()) {
            const j = read();
            if (j.open != null && !(j.pid && j.pid !== pid && alive(j.pid)))
                j.unclean.push(Number(j.open));
            j.unclean = j.unclean.filter((t) => now - t < CRASH_WINDOW_MS).slice(-20);
            j.open = now;
            j.pid = pid;
            mine = now;
            write(j);
            return { safeMode: j.unclean.length >= SAFE_AFTER, crashes: j.unclean.length };
        },
        clean(code = 0) { if (!CLEAN_CODES.has(Number(code)))
            return; const j = read(); if (mine != null && j.open != null && j.open !== mine)
            return; j.open = null; j.pid = null; write(j); },
        stable() { const j = read(); j.unclean = []; write(j); },
    };
}
