import { spawn, execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const WIN_HOLD = "$s='[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);';"
    + "$t=Add-Type -MemberDefinition $s -Name P -Namespace W -PassThru;"
    + "while($true){[void]$t::SetThreadExecutionState(0x80000001);Start-Sleep -Seconds 60}";
export function sleepGuardPlan(platform = process.platform) {
    if (platform === "darwin")
        return { cmd: "caffeinate", args: ["-s"], acOnlyByOs: true };
    if (platform === "linux")
        return { cmd: "systemd-inhibit", args: ["--what=sleep:idle", "--who=aisupers-connector", "--why=AI agents are working", "--mode=block", "sleep", "infinity"] };
    if (platform === "win32")
        return { cmd: "powershell", args: ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", WIN_HOLD] };
    return null;
}
export function onMains(platform = process.platform, { run = (c, a) => execFileSync(c, a, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10000, windowsHide: true }), sysPower = "/sys/class/power_supply" } = {}) {
    try {
        if (platform === "darwin") {
            const o = run("pmset", ["-g", "batt"]);
            return /AC Power/.test(o) ? true : /Battery Power/.test(o) ? false : null;
        }
        if (platform === "linux") {
            if (!existsSync(sysPower))
                return true;
            const ac = readdirSync(sysPower).filter((d) => { try {
                return readFileSync(join(sysPower, d, "type"), "utf8").trim() === "Mains";
            }
            catch {
                return false;
            } });
            if (!ac.length)
                return true;
            return ac.some((d) => { try {
                return readFileSync(join(sysPower, d, "online"), "utf8").trim() === "1";
            }
            catch {
                return false;
            } });
        }
        if (platform === "win32") {
            const o = run("powershell", ["-NoProfile", "-NonInteractive", "-Command", "(Get-CimInstance Win32_Battery | Select-Object -First 1).BatteryStatus"]).trim();
            return o === "" ? true : o === "2";
        }
    }
    catch { }
    return null;
}
export function startSleepGuard({ enabled = true, platform = process.platform, log = () => { }, clock = globalThis, spawnImpl = spawn, mains = () => onMains(platform), everyMs = 10 * 60000 } = {}) {
    const plan = sleepGuardPlan(platform);
    let child = null, state = enabled ? "off" : "off", stopped = false, failed = false;
    const kill = () => { if (child) {
        try {
            child.kill();
        }
        catch { }
        child = null;
    } };
    const tick = () => {
        if (stopped || !enabled || !plan || failed)
            return;
        const ac = mains() !== false;
        if (plan.acOnlyByOs) {
            if (child) {
                state = ac ? "on" : "battery";
                return;
            }
        }
        else if (!ac) {
            if (child) {
                kill();
                log("on battery — not keeping the computer awake");
            }
            state = "battery";
            return;
        }
        if (child)
            return;
        try {
            child = spawnImpl(plan.cmd, plan.args, { stdio: "ignore", windowsHide: true });
            child.on?.("error", () => { child = null; failed = true; state = "unavailable"; log(`can't keep the computer awake here (${plan.cmd} not available)`); });
            child.on?.("exit", () => { if (!stopped && !failed) {
                child = null;
                state = "off";
            } });
            state = ac ? "on" : "battery";
        }
        catch {
            failed = true;
            state = "unavailable";
        }
    };
    if (!enabled)
        state = "off";
    else if (!plan)
        state = "unavailable";
    tick();
    const t = enabled && plan ? clock.setInterval(tick, everyMs) : null;
    t?.unref?.();
    return {
        state: () => state,
        stop() { stopped = true; if (t)
            clock.clearInterval(t); kill(); state = "off"; },
    };
}
