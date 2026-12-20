import { TRIAL_MS, checkLatest, stageUpdate, switchCurrent, startupUpdate, rollback, commitUpdate, readUpdate, writeUpdate } from "./update.js";
export const UPDATE_EVERY_MS = 6 * 3600000;
export const FIRST_CHECK_MS = 10 * 60000;
export const DEFAULT_UPDATE_BASE = "https://ai.aisupers.app/connect";
export function inWindow(win, d = new Date()) {
    const m = String(win || "").match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
    if (!m)
        return true;
    const now = d.getHours() * 60 + d.getMinutes(), a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
    return a <= b ? now >= a && now < b : now >= a || now < b;
}
export function makeUpdater({ dir, cfg = {}, layout, version, log = () => { }, clock = globalThis, isIdle = () => true, isHealthy = () => false, okAis = () => null, onState = () => { }, exit = (c) => process.exit(c), fetchImpl, stage = stageUpdate, check = checkLatest, now = () => Date.now() }) {
    let available = null, staged = null, timer = null, trialTimer = null, waitTimer = null, busy = false;
    const base = cfg.updateBase || DEFAULT_UPDATE_BASE;
    function restartInto(msg) { log(msg); clock.setTimeout(() => exit(75), 200); }
    function start() {
        const r = startupUpdate({ dir, layout, version, now: now() });
        if (r === "rollback") {
            restartInto(`update to v${version} failed — going back to v${readUpdate(dir).from}`);
            return "rollback";
        }
        if (r === "trial") {
            log(`running the new version v${version} — it has ${TRIAL_MS / 60000} minutes to connect and pass the self-check`);
            const t0 = now();
            trialTimer = clock.setInterval(() => {
                if (isHealthy(readUpdate(dir).okAis)) {
                    clock.clearInterval(trialTimer);
                    trialTimer = null;
                    commitUpdate({ dir, layout, now: now() });
                    log(`update to v${version} done`);
                    onState();
                    return;
                }
                if (now() - t0 >= TRIAL_MS) {
                    clock.clearInterval(trialTimer);
                    trialTimer = null;
                    const u = readUpdate(dir);
                    rollback({ dir, layout, u, reason: `v${version} didn't connect / pass the self-check within ${TRIAL_MS / 60000} minutes`, now: now() });
                    restartInto(`automatic update failed — rolled back to v${u.from}`);
                }
            }, 10000);
        }
        timer = clock.setTimeout(function loop() { tick().finally(() => { timer = clock.setTimeout(loop, UPDATE_EVERY_MS); }); }, FIRST_CHECK_MS);
        return r;
    }
    async function tick({ force = false } = {}) {
        if (busy || trialTimer)
            return null;
        busy = true;
        try {
            const info = await check({ base, current: version, fetchImpl });
            available = info ? info.version : null;
            if (!info)
                return null;
            if (!layout?.managed) {
                log(`v${info.version} is out — update it the way it was installed (${layout?.why || "package manager"})`);
                return null;
            }
            const u = readUpdate(dir);
            if (!force && (cfg.autoUpdate === false || (u.deferUntil && now() < u.deferUntil)))
                return null;
            if (!force && u.state === "rolled_back" && u.to === info.version)
                return null;
            if (staged !== info.version) {
                await stage(info, { layout, fetchImpl });
                staged = info.version;
                log(`v${info.version} downloaded and checked — switching when no AI is working`);
            }
            waitAndSwap(info.version, force);
            return info.version;
        }
        catch (e) {
            log(`update check: ${e.message}`);
            return null;
        }
        finally {
            busy = false;
        }
    }
    function waitAndSwap(to, force) {
        if (waitTimer)
            return;
        const go = () => {
            if (!isIdle() || (!force && !inWindow(cfg.updateWindow))) {
                waitTimer = clock.setTimeout(go, 60000);
                return;
            }
            waitTimer = null;
            writeUpdate(dir, { state: "trying", from: version, to, at: now(), tries: 0, okAis: okAis() });
            switchCurrent(layout, to);
            restartInto(`switching to v${to} — restarting`);
        };
        go();
    }
    return {
        start, tick,
        now: () => tick({ force: true }),
        defer(hours = 24) { const h = Math.min(Math.max(Number(hours) || 24, 1), 24 * 30); writeUpdate(dir, { ...readUpdate(dir), deferUntil: now() + h * 3600000 }); log(`automatic update put off for ${h} h`); },
        info() { const u = readUpdate(dir); return { version, available, managed: !!layout?.managed, state: u.state || null, from: u.from || null, to: u.to || null, reason: u.reason || null }; },
        stop() { for (const t of [timer, waitTimer])
            if (t)
                clock.clearTimeout(t); if (trialTimer)
            clock.clearInterval(trialTimer); },
    };
}
