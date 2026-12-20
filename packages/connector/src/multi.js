import { rmSync } from "node:fs";
import { join } from "node:path";
import { listWorkspaces, migrateLegacy, addWorkspace, readConfig, readDeviceKey, ensureDirs, wsIdOf, WS_ID_RE } from "./paths.js";
import { pairStart, pairPoll, makeApi } from "./api.js";
import { writeJoined, forgetJoined } from "./joined.js";
export const RESCAN_MS = 10000;
export function createHost({ root, makeConnector, log = (...a) => console.log(new Date().toISOString(), ...a), clock = globalThis, migrate = migrateLegacy, rescanMs = RESCAN_MS, onAllStopped = null } = {}) {
    ensureDirs(root);
    const items = new Map();
    const listeners = new Set();
    let timer = null, stopped = false;
    const changed = (e) => { for (const f of listeners) {
        try {
            f(e);
        }
        catch { }
    } };
    const linkedFor = (id) => () => [...items.values()].filter((x) => x.id !== id && !x.stopped).length;
    const prefixed = (id) => (...a) => log(`[${id}]`, ...a);
    function startOne(w) {
        if (items.has(w.id) || stopped)
            return items.get(w.id);
        const first = [...items.values()].find((x) => !x.stopped && x.c);
        const machineWide = !first;
        const shared = first?.c?.state?.updater;
        const updater = machineWide || !shared ? undefined : { start: () => null, stop() { }, info: () => shared.info(), now: () => shared.now(), defer: (h) => shared.defer(h) };
        const it = { id: w.id, dir: w.dir, c: null, stopped: false, key: readDeviceKey(w.dir) };
        items.set(w.id, it);
        try {
            it.c = makeConnector({ id: w.id, dir: w.dir, machineWide, hosted: true, linked: linkedFor(w.id), log: prefixed(w.id), updater, onStopped: (why) => onStopped(w.id, why) });
        }
        catch (e) {
            prefixed(w.id)(`can't start this workspace: ${e.message}`);
            it.stopped = true;
            changed({ type: "error", id: w.id, message: e.message });
            return it;
        }
        Promise.resolve().then(() => it.c.start()).catch((e) => prefixed(w.id)(`start: ${e.message}`));
        changed({ type: "added", id: w.id });
        for (const x of items.values())
            if (x !== it && x.c && !x.stopped)
                x.c.sendStatus?.(true).catch?.(() => { });
        return it;
    }
    function onStopped(id, why) {
        const it = items.get(id);
        if (it)
            it.stopped = true;
        log(`[${id}] stopped (${why}) — the other workspaces keep running`);
        changed({ type: "stopped", id, why });
        if (![...items.values()].some((x) => !x.stopped))
            onAllStopped?.(why);
    }
    function rescan() {
        const now = new Map(listWorkspaces(root).map((w) => [w.id, w]));
        let removed = false;
        for (const it of [...items.values()]) {
            const k = readDeviceKey(it.dir);
            if (k === it.key)
                continue;
            try {
                it.c?.stop();
            }
            catch { }
            items.delete(it.id);
            if (!k) {
                removed = true;
                log(`[${it.id}] unpaired on this computer — stopped it; the other workspaces keep running`);
                changed({ type: "removed", id: it.id });
            }
            else
                log(`[${it.id}] paired again with a new key — restarting it`);
        }
        for (const w of now.values())
            if (!items.has(w.id)) {
                log(`[${w.id}] new workspace found — starting it`);
                startOne(w);
            }
        if (!stopped && removed && ![...items.values()].some((x) => !x.stopped))
            onAllStopped?.("unpaired");
    }
    return {
        async start() {
            const moved = migrate(root);
            if (moved)
                log(`[${moved}] moved this computer's workspace into ws/${moved}/ (several workspaces can be connected now; the AI folders stay where they are)`);
            const skipped = [];
            for (const w of listWorkspaces(root, skipped))
                startOne(w);
            for (const id of skipped)
                log(`[${id}] not started: its config.json has no platform address (lost or broken) — pair this workspace again: aisupers-connector pair`);
            timer = clock.setInterval(rescan, rescanMs);
            timer?.unref?.();
            return items.size;
        },
        stop() {
            stopped = true;
            if (timer)
                clock.clearInterval(timer);
            for (const it of items.values()) {
                try {
                    it.c?.stop();
                }
                catch { }
            }
        },
        list: () => [...items.values()].map(({ id, dir, c }) => ({ id, dir, c })),
        primary: () => [...items.values()].find((x) => x.c && !x.stopped)?.c || [...items.values()].find((x) => x.c)?.c || null,
        get size() { return [...items.values()].filter((x) => !x.stopped).length; },
        rescan,
        onChange(f) { listeners.add(f); return () => listeners.delete(f); },
        addPairing({ base = readConfig(root).platformUrl, name, os = process.platform, arch = process.arch, ws } = {}) {
            return {
                start: () => pairStart({ base, name, os, arch, ws, linked: [...items.values()].filter((x) => !x.stopped).length }),
                poll: (s) => pairPoll({ base, deviceCode: s.device_code, interval: s.interval, expiresIn: s.expires_in }),
                base,
            };
        },
        onPaired(r, base = readConfig(root).platformUrl) {
            const old = items.get(wsIdOf(base, r.device_key));
            const w = addWorkspace(root, { platformUrl: base, deviceKey: r.device_key });
            try {
                rmSync(join(w.dir, "state.json"), { force: true });
            }
            catch { }
            try {
                writeJoined(w.dir, r);
            }
            catch { }
            if (old) {
                try {
                    old.c?.stop();
                }
                catch { }
                items.delete(w.id);
            }
            return startOne(w);
        },
        async unpair(id) {
            if (!WS_ID_RE.test(String(id)))
                throw new Error("unknown workspace");
            const it = items.get(id);
            const dir = it?.dir || join(root, "ws", id);
            const key = readDeviceKey(dir);
            if (!key)
                throw new Error("unknown workspace");
            try {
                it?.c?.stop();
            }
            catch { }
            let told = false;
            try {
                await makeApi({ base: readConfig(dir).platformUrl, deviceKey: key }).unpair();
                told = true;
            }
            catch (e) {
                if (e?.status === 401)
                    told = true;
                else
                    log(`[${id}] couldn't reach the platform (${e.message}) — the key is removed here anyway; disconnect this computer in the App too`);
            }
            for (const f of ["device.key", "state.json", "held.json"]) {
                try {
                    rmSync(join(dir, f), { force: true });
                }
                catch { }
            }
            forgetJoined(dir);
            items.delete(id);
            log(`[${id}] disconnected${told ? "" : " (on this computer only)"} — the other workspaces keep running`);
            changed({ type: "removed", id });
            return { ok: true, told };
        },
    };
}
