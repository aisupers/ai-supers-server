import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { existsSync, mkdirSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
export const LABEL = "app.aisupers.connector";
export const UNIT = "aisupers-connector";
const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const sdq = (s) => `"${String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/%/g, "%%")}"`;
const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
export function planAutostart(ctx) {
    const { platform, user, home, dataDir } = ctx;
    const argv = [...ctx.exec, "run"];
    if (ctx.docker)
        return { kind: "docker", level: "boot", files: [], cmds: [], undo: [], note: "Docker: run the container with --restart unless-stopped" };
    if (platform === "darwin") {
        const daemon = !!ctx.admin;
        const path = daemon ? `/Library/LaunchDaemons/${LABEL}.plist` : join(home, "Library", "LaunchAgents", `${LABEL}.plist`);
        const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
${argv.map((a) => `    <string>${xml(a)}</string>`).join("\n")}
  </array>
${daemon ? `  <key>UserName</key><string>${xml(user)}</string>\n` : ""}  <key>EnvironmentVariables</key>
  <dict>
    <key>HOME</key><string>${xml(home)}</string>
    <key>AISUPERS_CONNECTOR_HOME</key><string>${xml(dataDir)}</string>
    <key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${xml(join(home, ".local", "bin"))}</string>
  </dict>
  <key>WorkingDirectory</key><string>${xml(dataDir)}</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key>
  <dict><key>SuccessfulExit</key><false/></dict>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>${xml(join(dataDir, "logs", "connector.out.log"))}</string>
  <key>StandardErrorPath</key><string>${xml(join(dataDir, "logs", "connector.err.log"))}</string>
</dict>
</plist>
`;
        const domain = daemon ? "system" : `gui/${ctx.uid}`;
        return {
            kind: daemon ? "launchdaemon" : "launchagent",
            level: daemon ? "boot" : "login",
            files: [{ path, content: plist, mode: 0o644 }],
            cmds: [["launchctl", "bootout", `${domain}/${LABEL}`, "?"], ["launchctl", "bootstrap", domain, path], ["launchctl", "enable", `${domain}/${LABEL}`]],
            undo: [["launchctl", "bootout", `${domain}/${LABEL}`, "?"]],
            remove: [path],
            sudo: daemon,
        };
    }
    if (platform === "win32") {
        if (ctx.admin && ctx.winsw) {
            const dir = join(dataDir, "service");
            const xmlFile = join(dir, `${UNIT}.xml`);
            const conf = `<service>
  <id>${UNIT}</id>
  <name>AISupers Connector</name>
  <description>Puts the AIs on this computer into your AI workspace.</description>
  <executable>${xml(argv[0])}</executable>
  <arguments>${argv.slice(1).map((a) => `"${xml(a)}"`).join(" ")}</arguments>
  <workingdirectory>${xml(dataDir)}</workingdirectory>
  <env name="AISUPERS_CONNECTOR_HOME" value="${xml(dataDir)}"/>
  <startmode>Automatic</startmode>
  <delayedAutoStart>true</delayedAutoStart>
  <onfailure action="restart" delay="10 sec"/>
  <onfailure action="restart" delay="20 sec"/>
  <onfailure action="restart" delay="60 sec"/>
  <resetfailure>1 hour</resetfailure>
  <serviceaccount>
    <username>.\\${xml(user)}</username>
    <prompt>console</prompt>
    <allowservicelogon>true</allowservicelogon>
  </serviceaccount>
  <logpath>${xml(join(dataDir, "logs"))}</logpath>
  <log mode="roll-by-size"><sizeThreshold>10240</sizeThreshold><keepFiles>5</keepFiles></log>
</service>
`;
            const exe = join(dir, `${UNIT}.exe`);
            return {
                kind: "winsvc", level: "boot",
                files: [{ path: xmlFile, content: conf, mode: 0o644 }],
                copy: [{ from: ctx.winsw, to: exe }],
                cmds: [[exe, "install"], [exe, "start"]],
                undo: [[exe, "stop", "?"], [exe, "uninstall", "?"]],
                remove: [xmlFile, exe],
            };
        }
        const loopFile = join(dataDir, "run-loop.cmd");
        const loop = `@echo off\r\n:run\r\n${argv.map((a) => `"${a}"`).join(" ")}\r\nif %ERRORLEVEL% EQU 75 (timeout /t 2 /nobreak >nul & goto run)\r\nif not %ERRORLEVEL% EQU 0 if exist "${argv[argv.length - 2]}" (timeout /t 10 /nobreak >nul & goto run)\r\nexit /b %ERRORLEVEL%\r\n`;
        const tr = /\s/.test(loopFile) ? `"${loopFile}"` : loopFile;
        if (ctx.admin) {
            return {
                kind: "schtasks-boot", level: "boot", files: [{ path: loopFile, content: loop, mode: 0o644 }], remove: [loopFile],
                cmds: [["schtasks", "/Create", "/F", "/TN", "AISupersConnector", "/SC", "ONSTART", "/RU", String(ctx.user || ""), "/NP", "/RL", "LIMITED", "/TR", tr], ["schtasks", "/Run", "/TN", "AISupersConnector", "?"]],
                undo: [["schtasks", "/End", "/TN", "AISupersConnector", "?"], ["schtasks", "/Delete", "/F", "/TN", "AISupersConnector", "?"]],
                note: "Starts when the computer starts, even before anyone logs in.",
            };
        }
        return {
            kind: "schtasks-logon", level: "login", files: [{ path: loopFile, content: loop, mode: 0o644 }], remove: [loopFile],
            cmds: [["schtasks", "/Create", "/F", "/TN", "AISupersConnector", "/SC", "ONLOGON", "/RL", "LIMITED", "/TR", tr], ["schtasks", "/Run", "/TN", "AISupersConnector", "?"]],
            undo: [["schtasks", "/End", "/TN", "AISupersConnector", "?"], ["schtasks", "/Delete", "/F", "/TN", "AISupersConnector", "?"]],
            note: "Starts after you log in. Install as administrator to start before login.",
        };
    }
    if (ctx.alpine && ctx.admin) {
        const path = `/etc/init.d/${UNIT}`;
        const script = `#!/sbin/openrc-run
description="AISupers Connector"
supervisor=supervise-daemon
command=${shq(argv[0])}
command_args=${shq(argv.slice(1).map(shq).join(" "))}
command_user=${shq(user)}
directory=${shq(dataDir)}
respawn_delay=5
respawn_max=0
export HOME=${shq(home)}
export AISUPERS_CONNECTOR_HOME=${shq(dataDir)}
output_log=${shq(join(dataDir, "logs", "connector.out.log"))}
error_log=${shq(join(dataDir, "logs", "connector.err.log"))}
depend() { need net; after firewall; }
`;
        return {
            kind: "openrc", level: "boot",
            files: [{ path, content: script, mode: 0o755 }],
            cmds: [["rc-update", "add", UNIT, "default"], ["rc-service", UNIT, "restart"]],
            undo: [["rc-service", UNIT, "stop", "?"], ["rc-update", "del", UNIT, "default", "?"]],
            remove: [path], sudo: true,
        };
    }
    const system = !!ctx.admin;
    const unit = `[Unit]
Description=AISupers Connector
Wants=network-online.target
After=network-online.target
StartLimitIntervalSec=0

[Service]
Type=simple
${system ? `User=${user}\n` : ""}Environment=${sdq(`HOME=${home}`)}
Environment=${sdq(`AISUPERS_CONNECTOR_HOME=${dataDir}`)}
WorkingDirectory=${dataDir}
ExecStart=${argv.map(sdq).join(" ")}
Restart=on-failure
RestartSec=5

[Install]
WantedBy=${system ? "multi-user.target" : "default.target"}
`;
    if (system) {
        const path = `/etc/systemd/system/${UNIT}.service`;
        return {
            kind: "systemd", level: "boot",
            files: [{ path, content: unit, mode: 0o644 }],
            cmds: [["systemctl", "daemon-reload"], ["systemctl", "enable", "--now", `${UNIT}.service`], ["systemctl", "restart", `${UNIT}.service`]],
            undo: [["systemctl", "disable", "--now", `${UNIT}.service`, "?"]],
            remove: [path], sudo: true,
        };
    }
    const path = join(home, ".config", "systemd", "user", `${UNIT}.service`);
    return {
        kind: "systemd-user", level: "boot",
        files: [{ path, content: unit, mode: 0o644 }],
        cmds: [["systemctl", "--user", "daemon-reload"], ["systemctl", "--user", "enable", "--now", `${UNIT}.service`], ["loginctl", "enable-linger", user, "?"]],
        undo: [["systemctl", "--user", "disable", "--now", `${UNIT}.service`, "?"]],
        remove: [path],
    };
}
function runAll(cmds, run) {
    const out = [];
    for (const c of cmds) {
        const optional = c[c.length - 1] === "?";
        const argv = optional ? c.slice(0, -1) : c;
        try {
            out.push({ argv, ok: true, out: run(argv) });
        }
        catch (e) {
            if (!optional)
                throw Object.assign(new Error(`${argv.join(" ")} failed: ${String(e.stderr || e.message).trim().slice(0, 300)}`), { argv });
            out.push({ argv, ok: false });
        }
    }
    return out;
}
const defaultRun = (argv) => execFileSync(argv[0], argv.slice(1), { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
export function enableAutostart(plan, { run = defaultRun, fs = { existsSync, mkdirSync, writeFileSync } } = {}) {
    for (const f of plan.files) {
        if (!fs.existsSync(dirname(f.path)))
            fs.mkdirSync(dirname(f.path), { recursive: true });
        fs.writeFileSync(f.path, f.content, { mode: f.mode });
    }
    for (const c of plan.copy || [])
        run(process.platform === "win32" ? ["cmd", "/c", "copy", "/Y", c.from, c.to] : ["cp", c.from, c.to]);
    return runAll(plan.cmds, run);
}
export function disableAutostart(plan, { run = defaultRun, rm = (p) => rmSync(p, { force: true }) } = {}) {
    const out = runAll(plan.undo, run);
    for (const p of plan.remove || [])
        rm(p);
    return out;
}
export function autostartStatus(plan, { run = defaultRun, exists = existsSync } = {}) {
    const ok = (argv) => { try {
        return run(argv);
    }
    catch {
        return null;
    } };
    let enabled = false;
    switch (plan.kind) {
        case "docker":
            enabled = true;
            break;
        case "launchdaemon":
            enabled = exists(plan.files[0].path) && ok(["launchctl", "print", `system/${LABEL}`]) != null;
            break;
        case "launchagent":
            enabled = exists(plan.files[0].path) && ok(["launchctl", "print", plan.cmds[1][2] + "/" + LABEL]) != null;
            break;
        case "systemd":
            enabled = /^enabled/m.test(ok(["systemctl", "is-enabled", `${UNIT}.service`]) || "");
            break;
        case "systemd-user": {
            enabled = /^enabled/m.test(ok(["systemctl", "--user", "is-enabled", `${UNIT}.service`]) || "");
            const linger = /Linger=yes/.test(ok(["loginctl", "show-user", plan.cmds[2][2], "--property=Linger"]) || "");
            if (enabled && !linger)
                return { kind: plan.kind, enabled, level: "login" };
            break;
        }
        case "openrc":
            enabled = (ok(["rc-update", "show", "default"]) || "").includes(UNIT);
            break;
        case "winsvc":
            enabled = /RUNNING|STOPPED|START_PENDING/.test(ok(["sc", "query", UNIT]) || "");
            break;
        case "schtasks-logon":
        case "schtasks-boot":
            enabled = ok(["schtasks", "/Query", "/TN", "AISupersConnector"]) != null;
            break;
    }
    return { kind: plan.kind, enabled, level: enabled ? plan.level : "off" };
}
export function autostartWire(st) {
    if (!st?.enabled)
        return "none";
    return ({ launchdaemon: "daemon", launchagent: "agent", winsvc: "service", openrc: "service", docker: "service",
        "schtasks-logon": "task", "schtasks-boot": "service", systemd: "systemd", "systemd-user": st.level === "boot" ? "linger" : "agent" })[st.kind] || "none";
}
export function stableNode(execPath, exists = existsSync, real = realpathSync) {
    if (!/node(\.exe)?$/.test(execPath))
        return execPath;
    for (const p of ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"]) {
        try {
            if (exists(p) && real(p) === real(execPath))
                return p;
        }
        catch { }
    }
    return execPath;
}
export function realUserHome(user = process.env.SUDO_USER, platform = process.platform, run = (c, a) => execFileSync(c, a, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })) {
    if (!user)
        return homedir();
    try {
        if (platform === "darwin") {
            const h = run("dscl", [".", "-read", `/Users/${user}`, "NFSHomeDirectory"]).split(":").pop().trim();
            if (h.startsWith("/"))
                return h;
        }
        else {
            const h = run("getent", ["passwd", user]).trim().split(":")[5];
            if (h && h.startsWith("/"))
                return h;
        }
    }
    catch { }
    return platform === "darwin" ? `/Users/${user}` : `/home/${user}`;
}
