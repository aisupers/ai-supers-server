import { networkInterfaces } from "node:os";
export function addrFingerprint(ifaces = networkInterfaces()) {
    const out = [];
    for (const [name, list] of Object.entries(ifaces || {}))
        for (const a of list || [])
            if (!a.internal)
                out.push(`${name}/${a.address}`);
    return out.sort().join(",");
}
export function watchWake(onWake, { tickMs = 5000, sleepGapMs = 20000, netEvery = 2, clock = globalThis, now = Date.now, ifaces = networkInterfaces } = {}) {
    let last = now();
    let fp = addrFingerprint(ifaces());
    let n = 0;
    const t = clock.setInterval(() => {
        const at = now();
        const gap = at - last;
        last = at;
        if (gap > sleepGapMs)
            return onWake(`woke after ${Math.round(gap / 1000)} s`);
        if (++n % netEvery)
            return;
        const f = addrFingerprint(ifaces());
        if (f !== fp) {
            fp = f;
            onWake("network changed");
        }
    }, tickMs);
    t?.unref?.();
    return () => clock.clearInterval(t);
}
