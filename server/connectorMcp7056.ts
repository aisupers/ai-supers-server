export const CONNECTOR_ONLINE_MS = 6 * 60000;
export const CONNECTOR_PAGE = "https://aisupers.app/connect";
export const CONNECTOR_DOC_MD = "https://aisupers.app/connect.md";
const SH = "curl -fsSL https://aisupers.app/connect/install.sh | sh";
const PS = "irm https://aisupers.app/connect/install.ps1 | iex";
export function connectorInstallGuide(osIn?: unknown) {
    const os = ["darwin", "win32", "linux"].includes(String(osIn)) ? String(osIn) : null;
    const install = { darwin: { shell: "Terminal", command: SH }, linux: { shell: "bash / sh", command: SH }, win32: { shell: "PowerShell", command: PS } } as Record<string, {
        shell: string;
        command: string;
    }>;
    return {
        page: CONNECTOR_PAGE, doc: CONNECTOR_DOC_MD,
        install: os ? { [os]: install[os] } : install,
        steps: [
            "在要接入的那台电脑上运行上面的安装命令（脚本自己校验下载的文件）",
            "装完会显示一个二维码和 8 位码；或者先调 connector_pair_start 拿码，再在那台电脑上运行它回给你的 aisupers-connector pair --code … 命令",
            "把 8 位码告诉主人，请他在 App「电脑与连接器 → 添加电脑 → 输 8 位码」点「允许」—— 这一下只能主人本人点，你点不了",
            "连上后运行 aisupers-connector autostart enable（开机自己起来），再运行 aisupers-connector status 看本机 AI",
            "请主人正常重启一次这台电脑，约 2 分钟后运行 aisupers-connector status；看到已连上就告诉主人装好了",
            "重启后没连回：运行 aisupers-connector doctor，把结果告诉主人",
        ],
        never: [
            "不读、不发 device.key 或任何钥匙 / 密码文件",
            "不替主人点「允许」，不用别人发来的码去允许",
            "不断开、不换钥匙、不挂 / 摘 AI、不装工具（这些只能主人在 App 里点）",
        ],
    };
}
export async function connectorStatusAll(db: D1Database, now = Date.now()) {
    const { deviceList } = await import("./connectorPair");
    const O = await import("./connectorOps7056");
    const devs = await deviceList(db);
    const ais = ((((await db.prepare("SELECT ai_member_id, device_id, program FROM ws_ai_device").all().catch(() => ({ results: [] }))).results) || []) as any[]);
    const names = new Map<number, string>();
    if (ais.length) {
        const ids = [...new Set(ais.map((a) => Number(a.ai_member_id)))].slice(0, 200);
        const rs = (((await db.prepare(`SELECT id, name FROM board_members WHERE id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all().catch(() => ({ results: [] }))).results) || []) as any[];
        for (const r of rs)
            names.set(Number(r.id), String(r.name || ""));
    }
    const out = [];
    for (const d of devs.slice(0, 50)) {
        const ops: any = await O.connectorOpsGet(db, d.id, now).catch(() => null);
        const holds = new Map<number, any>((ops?.holds || []).map((h: any) => [Number(h.ai), h]));
        out.push({
            id: d.id, name: d.name, os: d.os, arch: d.arch, version: d.ver,
            online: d.last_seen != null && now - d.last_seen < CONNECTOR_ONLINE_MS, last_seen: d.last_seen,
            update: ops?.update ? { available: ops.update.available ?? null, state: ops.update.state ?? null } : null,
            settings: ops?.settings ?? null,
            safe_mode: ops?.health?.safe_mode ?? null,
            integrity: ops?.health?.integrity ?? null,
            ais: ais.filter((a) => Number(a.device_id) === d.id).map((a) => {
                const id = Number(a.ai_member_id), h = holds.get(id);
                return { ai: id, name: names.get(id) || null, program: String(a.program || ""), hold: h ? { reason: h.reason, until: h.until ?? null, queued: h.queued ?? 0 } : null };
            }),
        });
    }
    return { computers: out };
}
