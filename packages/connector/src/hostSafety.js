import { existsSync, readFileSync, readdirSync, statSync, accessSync, constants } from "node:fs";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
export const OVERRIDE_ENV = "AISUPERS_ALLOW_UNSAFE_HOST";
export const SERVER_PROC_MARK = "oss-runtime/supervisor.mjs";
export const SERVER_FILE_MARKS = ["/opt/aisupers/docker-compose.yml", "/var/lib/docker/volumes/ai-supers-data", "/var/lib/docker/volumes/aisupers_platform-data"];
const SERVER_CONTAINER_RE = /(^|[\s/_-])(ai-supers|aisupers[-_]platform|aisupers\/server|ai-supers-server)/i;
export function dockerSockets(env = process.env, home = homedir()) {
    const s = ["/var/run/docker.sock", "/run/docker.sock", "/run/podman/podman.sock"];
    if (env.XDG_RUNTIME_DIR)
        s.push(join(env.XDG_RUNTIME_DIR, "docker.sock"), join(env.XDG_RUNTIME_DIR, "podman", "podman.sock"));
    s.push(join(home, ".docker", "run", "docker.sock"));
    const m = /^unix:\/\/(\/.+)$/.exec(String(env.DOCKER_HOST || ""));
    if (m)
        s.push(m[1]);
    return [...new Set(s)];
}
export function groupGid(groupFile, want) {
    for (const line of String(groupFile || "").split("\n")) {
        const [name, , gid] = line.split(":");
        if (name === want && /^\d+$/.test(gid || ""))
            return Number(gid);
    }
    return null;
}
export const dockerGid = (groupFile) => groupGid(groupFile, "docker");
export const VM_GROUPS = ["lxd", "incus", "incus-admin"];
export const remoteDockerHost = (env) => (/^(tcp|ssh):\/\//i.test(String(env?.DOCKER_HOST || "")) ? String(env.DOCKER_HOST) : null);
export function judgeHost(f) {
    const env = f.env || {};
    const out = { ok: true, reasons: [], details: [], inContainer: !!f.inContainer, override: env[OVERRIDE_ENV] === "1" };
    if (f.platform === "win32")
        return out;
    const add = (code, detail) => { out.reasons.push(code); if (detail)
        out.details.push(detail); };
    if (f.uid === 0)
        add("root", "uid 0");
    const linux = f.platform === "linux";
    if (linux) {
        const sock = (f.sockets || []).find((s) => s.usable);
        const inGroup = f.dockerGid != null && (f.groups || []).includes(f.dockerGid);
        if (sock || inGroup)
            add("docker", sock ? sock.path : "docker group");
        const vm = Object.entries(f.vmGids || {}).filter(([, gid]) => gid != null && (f.groups || []).includes(gid)).map(([n]) => n);
        if (vm.length)
            add("vm", `${vm.join(" / ")} group`);
    }
    if (f.remoteDocker && !out.reasons.includes("docker"))
        add("docker", f.remoteDocker);
    if (f.sudoNoPass)
        add("sudo", "sudo -n");
    const srv = [];
    if (f.procHasServer)
        srv.push(SERVER_PROC_MARK);
    for (const p of f.serverFiles || [])
        srv.push(p);
    if (f.dockerServer)
        srv.push(`docker: ${f.dockerServer}`);
    if (srv.length)
        add("server", srv.join(", "));
    if (out.reasons.length && !out.override)
        out.ok = false;
    return out;
}
const run = (cmd, args, timeout = 4000) => { try {
    return spawnSync(cmd, args, { stdio: ["ignore", "pipe", "ignore"], timeout, encoding: "utf8" });
}
catch {
    return { status: null, stdout: "" };
} };
function procHasServer() {
    let ids = [];
    try {
        ids = readdirSync("/proc").filter((d) => /^\d+$/.test(d));
    }
    catch {
        return false;
    }
    for (const id of ids) {
        try {
            if (readFileSync(`/proc/${id}/cmdline`, "utf8").includes(SERVER_PROC_MARK))
                return true;
        }
        catch { }
    }
    return false;
}
export function hostFacts({ env = process.env, platform = process.platform } = {}) {
    const f = { platform, env, uid: process.getuid?.() ?? -1, groups: [], dockerGid: null, vmGids: {}, remoteDocker: null, sockets: [], sudoNoPass: false, procHasServer: false, serverFiles: [], dockerServer: null, inContainer: false };
    if (platform === "win32")
        return f;
    try {
        f.groups = process.getgroups?.() || [];
    }
    catch { }
    try {
        const g = readFileSync("/etc/group", "utf8");
        f.dockerGid = dockerGid(g);
        for (const n of VM_GROUPS)
            f.vmGids[n] = groupGid(g, n);
    }
    catch { }
    for (const p of dockerSockets(env)) {
        try {
            if (statSync(p).isSocket()) {
                let usable = false;
                try {
                    accessSync(p, constants.R_OK | constants.W_OK);
                    usable = true;
                }
                catch { }
                f.sockets.push({ path: p, usable });
            }
        }
        catch { }
    }
    f.inContainer = existsSync("/.dockerenv") || existsSync("/run/.containerenv");
    const sudo = run("sudo", ["-n", "-k", "true"]);
    f.sudoNoPass = sudo.status === 0;
    if (platform === "linux")
        f.procHasServer = procHasServer();
    f.serverFiles = SERVER_FILE_MARKS.filter((p) => { try {
        return existsSync(p);
    }
    catch {
        return false;
    } });
    {
        let cand = remoteDockerHost(env) ? `DOCKER_HOST=${remoteDockerHost(env)}` : null;
        if (!cand && platform === "linux") {
            const ctx = String(env.DOCKER_CONTEXT || run("docker", ["context", "show"]).stdout || "").trim();
            if (ctx && ctx !== "default")
                cand = `docker context ${ctx.slice(0, 40)}`;
        }
        if (cand && run("docker", ["info", "--format", "{{.ID}}"], 8000).status === 0)
            f.remoteDocker = cand;
    }
    if (f.sockets.some((s) => s.usable)) {
        const r = run("docker", ["ps", "--format", "{{.Names}} {{.Image}}"]);
        const hit = String(r.stdout || "").split("\n").find((l) => SERVER_CONTAINER_RE.test(l));
        if (hit)
            f.dockerServer = hit.trim().slice(0, 80);
    }
    return f;
}
const WHY = {
    root: { zh: "连接器在用 root（最高权限）运行", en: "the connector is running as root" },
    docker: { zh: "这个用户能用 Docker（能用 Docker 就等于有最高权限，能进工作台容器、读写它的数据）", en: "this user can use Docker (which is the same as root: it can enter the workspace container and its data)" },
    vm: { zh: "这个用户在 lxd / incus 组（能起特权容器、挂主机的根目录，等于最高权限）", en: "this user is in the lxd / incus group (it can start privileged containers and mount the host's root — the same as root)" },
    sudo: { zh: "这个用户不用输密码就能 sudo", en: "this user can sudo without a password" },
    server: { zh: "这台机器上就跑着 AI 超级 App 开源版服务器", en: "the AI Supers open-source server runs on this same machine" },
};
export function refusalText(r) {
    const srv = r.reasons.includes("server");
    const zh = [
        "为了安全，连接器不在这台机器上用这个身份运行 AI：",
        ...r.reasons.map((c) => `  · ${WHY[c].zh}`),
        "  连接器启动的 AI（Claude Code / Codex）和连接器有一样的权限。上面这种情况下，AI 能直接改工作台服务器的程序和数据库 —— 我们只让 AI 通过 MCP 用服务器，不让它碰程序和数据。",
        "  请换一种装法（任选一种）：",
        "  ① 服务器上用一行命令「一机全装」：curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all —— 连接器装在自己的容器里，碰不到工作台的程序和数据",
        "  ② 把连接器装到另一台电脑（自己的 Mac / Windows / 另一台服务器）",
        ...(srv ? [] : ["  ③ 在这台机器上新建一个普通用户（不是 root、不在 docker / lxd 组、不能免密 sudo），用它装连接器：sudo adduser aiworker，然后 su - aiworker 再跑安装命令"]),
        "  说明：https://aisupers.app/connect（开源包 docs/开源/安装-Docker.md「AI 不要装在服务器本机」）",
    ];
    const en = [
        "For safety, the connector won't run AIs on this machine as this user:",
        ...r.reasons.map((c) => `  · ${WHY[c].en}`),
        "  The AIs the connector starts (Claude Code / Codex) get the same permissions as the connector. Here they could change the workspace server's program and database directly — AIs may only use the server through MCP.",
        "  Install it another way (pick one):",
        "  1) on the server, the one-line all-in-one install: curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all — the connector gets its own container and can't reach the server's program or data",
        "  2) install the connector on another computer (your Mac / Windows / another server)",
        ...(srv ? [] : ["  3) create a normal user on this machine (not root, not in the docker / lxd group, no passwordless sudo) and install the connector as that user: sudo adduser aiworker; su - aiworker; then run the install command"]),
        "  Docs: https://aisupers.app/connect (open-source package: docs/开源/Install-Docker.en.md, \"Don't run the AIs on the server itself\")",
    ];
    return zh.concat("", en).join("\n");
}
export function overrideWarning(r) {
    return `⚠ ${OVERRIDE_ENV}=1: running anyway although ${r.reasons.join(" + ")} (${r.details.join("; ")}) — the AIs here can change the server's program and database. For our own test machines only; not recommended.`;
}
export function checkHostSafety(facts = hostFacts()) {
    const r = judgeHost(facts);
    if (!r.ok)
        throw Object.assign(new Error(refusalText(r)), { code: "unsafe_host", reasons: r.reasons });
    return { ...r, warning: r.reasons.length ? overrideWarning(r) : null };
}
