import os from "node:os";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
export function availableMemMB({ platform = process.platform, osMod = os, readFile = readFileSync, exec = execFileSync } = {}) {
    try {
        if (platform === "linux") {
            const m = /MemAvailable:\s+(\d+)\s*kB/.exec(String(readFile("/proc/meminfo", "utf8")));
            if (m)
                return Math.round(Number(m[1]) / 1024);
        }
        if (platform === "darwin") {
            const t = String(exec("vm_stat", { encoding: "utf8", timeout: 3000 })), page = Number(/page size of (\d+) bytes/.exec(t)?.[1]) || 4096;
            const n = (k) => Number(new RegExp(`Pages ${k}:\\s+(\\d+)`).exec(t)?.[1]) || 0;
            const pages = n("free") + n("inactive") + n("speculative") + n("purgeable");
            if (pages > 0)
                return Math.round((pages * page) / 1048576);
        }
    }
    catch { }
    return Math.round(osMod.freemem() / 1048576);
}
export const PER_AI = { cores: 1, memMB: 800 };
export function suggestParallel({ cpus, freeMemMB }) {
    const byCpu = Math.floor((Number(cpus) || 1) / PER_AI.cores), byMem = Math.floor((Number(freeMemMB) || 0) / PER_AI.memMB);
    return Math.max(1, Math.min(byCpu, byMem));
}
export function readResources({ osMod = os, memMB = availableMemMB } = {}) {
    const cpus = (osMod.availableParallelism ? osMod.availableParallelism() : osMod.cpus().length) || 1;
    const freeMemMB = memMB({ osMod }), totalMemMB = Math.round(osMod.totalmem() / 1048576);
    return { cpus, freeMemMB, totalMemMB, suggested: suggestParallel({ cpus, freeMemMB }), at: Date.now() };
}
export function startResourceWatch(onReport, { everyMs = 30 * 60 * 1000, read = readResources, setTimer = setInterval, clearTimer = clearInterval } = {}) {
    const tick = () => { try {
        onReport(read());
    }
    catch { } };
    tick();
    const h = setTimer(tick, everyMs);
    h?.unref?.();
    return () => clearTimer(h);
}
