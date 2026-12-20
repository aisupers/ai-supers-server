// GET /__selfcheck — is this server healthy? { ok, version, items: [{ key, status: ok|warn|fail, title, detail, fix }] }
// ok = no item is "fail" (the automatic update rolls back on ok:false). "warn" = works, but the owner should look.
// Every item says, in Chinese and English, what was checked and — when not green — how to fix it.
// Opened in a browser (Accept: text/html) the same result is shown as a page (main.mjs → selfcheckHtml).
import { statfsSync } from "node:fs";
import { randomBytes } from "node:crypto";

// ok / name too: the updater (supervisor.mjs) lists the items that are not ok by name
const item = (key, status, title, detail, fix = null) => ({ key, name: key, ok: status !== "fail", status, title, detail, fix });
const both = (zh, en) => ({ zh, en });
// "3 分钟前" / "3 min ago" — no raw timestamps on the page
const ago = (t) => {
  const m = Math.max(0, Math.round((Date.now() - Number(t)) / 60_000));
  if (m < 1) return { zh: "刚刚", en: "just now" };
  if (m < 120) return { zh: `${m} 分钟前`, en: `${m} min ago` };
  const h = Math.round(m / 60);
  return h < 48 ? { zh: `${h} 小时前`, en: `${h} h ago` } : { zh: `${Math.round(h / 24)} 天前`, en: `${Math.round(h / 24)} days ago` };
};

async function timed(p, msLimit, what) {
  let t;
  try { return await Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${what}: no answer in ${msLimit / 1000}s`)), msLimit); })]); }
  finally { clearTimeout(t); }
}

export async function selfcheck({ env, control, files, ns, version, port, dataDir, cronState }) {
  const items = [];
  const run = async (key, fn) => { try { items.push(await fn()); } catch (e) { items.push(item(key, "fail", both(key, key), both(String(e?.message || e), String(e?.message || e)), both("看容器日志（docker logs）找这一项的报错", "Check the container log (docker logs) for this error"))); } };

  // 1. main database
  await run("db", async () => {
    const c = control.conn();
    const q = c.prepare("PRAGMA quick_check").get();
    const okq = Object.values(q)[0] === "ok";
    const tables = c.prepare("SELECT count(*) n FROM sqlite_master WHERE type = 'table'").get().n;
    const migs = c.prepare("SELECT count(*) n FROM d1_migrations").get().n;
    c.exec("CREATE TABLE IF NOT EXISTS _selfcheck (k TEXT PRIMARY KEY, at INTEGER)");
    c.prepare("INSERT INTO _selfcheck (k, at) VALUES ('w', ?) ON CONFLICT(k) DO UPDATE SET at = excluded.at").run(Date.now());
    return okq
      ? item("db", "ok", both("数据库", "Database"), both(`主库正常，${tables} 张表，已跑 ${migs} 个表结构更新`, `Main database OK: ${tables} tables, ${migs} table updates applied`))
      : item("db", "fail", both("数据库", "Database"), both("主库检查没通过：" + JSON.stringify(q), "Database check failed: " + JSON.stringify(q)), both("停掉容器，用 /data/backups 里最近的备份恢复（见安装文档「备份与恢复」）", "Stop the container and restore the latest backup from /data/backups (install guide → Backup and restore)"));
  });

  // 2. workspace databases (one SQLite file per workspace)
  await run("workspaces", async () => {
    const n = ns.BOARD_WS_DO;
    const stub = n.get(n.idFromName("__selfcheck"));
    const r = await timed(stub.query({ sql: "SELECT count(*) AS n FROM board_messages", params: [] }), 10_000, "workspace database");
    const rows = r?.results || r?.rows || [];
    const nFiles = Math.max(0, n.files() - 1);
    return item("workspaces", "ok", both("工作台库", "Workspace databases"), both(`每个工作台一个 SQLite 文件，能建能读（现有 ${nFiles} 个工作台库）`, `One SQLite file per workspace; create + read OK (${nFiles} workspace database${nFiles === 1 ? "" : "s"})`));
  });

  // 3. files
  await run("files", async () => {
    const k = `__selfcheck/${randomBytes(6).toString("hex")}.txt`, body = "selfcheck " + Date.now();
    await files.STORAGE.put(k, body, { httpMetadata: { contentType: "text/plain" } });
    const got = await (await files.STORAGE.get(k))?.text();
    await files.STORAGE.delete(k);
    if (got !== body) return item("files", "fail", both("文件存储", "File storage"), both("写进去的文件读回来不一样", "A file written could not be read back"), both("看 /data 所在磁盘是不是只读或坏了", "Check that the disk under /data is writable and healthy"));
    let free = null;
    try { const s = statfsSync(dataDir); free = Number(s.bavail) * Number(s.bsize); } catch {}
    const gb = free == null ? null : free / 1024 ** 3;
    if (gb != null && gb < 1) return item("files", "warn", both("文件存储", "File storage"), both(`能读写，但磁盘只剩 ${gb.toFixed(2)} GB`, `Read / write OK, but only ${gb.toFixed(2)} GB free`), both("清理磁盘或给服务器加磁盘，满了会传不了文件、存不了消息", "Free up or add disk space — when it is full, uploads and new messages fail"));
    return item("files", "ok", both("文件存储", "File storage"), both(`能读写${gb != null ? `，磁盘还剩 ${gb.toFixed(1)} GB` : ""}`, `Read / write OK${gb != null ? `, ${gb.toFixed(1)} GB free` : ""}`));
  });

  // 4. live push: a real WebSocket to ourselves through the same path the app uses
  await run("push", async () => {
    if (!/^[0-9a-f]{64}$/.test(String(env.BOARD_TICKET_SECRET || ""))) return item("push", "fail", both("实时推送", "Live push"), both("推送签名钥匙没有", "The push signing key is missing"), both("删掉 /data/secrets.json 里坏的那一行后重启容器，会自动重新生成", "Remove the broken line from /data/secrets.json and restart the container; it is made again"));
    const hub = ns.BOARD_HUB.get(ns.BOARD_HUB.idFromName("__selfcheck"));
    const t = randomBytes(24).toString("hex");
    const tr = await hub.fetch("https://hub/ticket", { method: "POST", body: JSON.stringify({ ticket: t, channels: "*", member: null }) });
    if (!tr.ok) throw new Error("ticket " + tr.status);
    const got = await timed(new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/__selfcheck/ws?t=${t}`);
      ws.onopen = async () => {
        const id = Date.now();
        try { await hub.fetch("https://hub/publish", { method: "POST", body: JSON.stringify({ rows: [{ id, channel: "selfcheck" }], max: id }) }); } catch (e) { reject(e); }
      };
      ws.onmessage = (ev) => { try { ws.close(); } catch {} resolve(String(ev.data)); };
      ws.onerror = () => reject(new Error("WebSocket connection to this server failed"));
    }), 5000, "push");
    return item("push", "ok", both("实时推送", "Live push"), both("WebSocket 连上、发一条马上收到", "WebSocket connected; a test message arrived at once"));
  });

  // 5. activation (account center)
  await run("activation", async () => {
    let kv = {};
    try { for (const r of control.conn().prepare("SELECT k, v FROM oss_kv").all()) kv[r.k] = r.v; } catch { /* table made on first visit */ }
    const OK = 36 * 3600e3, LOCK = 7 * 864e5, now = Date.now();
    const iss = String(env.OIDC_ISSUER || "https://ai.aisupers.app").replace(/\/+$/, "");
    const host = String(env.BOARD_HOST || "").trim();
    let reach = null;
    try { const r = await timed(fetch(iss + "/.well-known/openid-configuration"), 8000, "account center"); reach = r.ok; } catch { reach = false; }
    const net = reach ? both("账号中心连得上", "account center reachable") : both(`连不上账号中心 ${iss}`, `cannot reach the account center ${iss}`);
    const netFix = both(`服务器要能访问 ${iss}（出站 443）`, `The server must be able to reach ${iss} (outbound HTTPS)`);
    if (!kv.owner_sub || !kv.refresh) return item("activation", "warn", both("激活", "Activation"), both(`还没激活；${net.zh}`, `Not activated yet; ${net.en}`), reach ? both(`用浏览器打开 https://${host || "<你的域名>"}，点「用 AI 超级 App 账号激活」`, `Open https://${host || "<your domain>"} in a browser and click “Activate with an AI Supers account”`) : netFix);
    const age = now - Number(kv.last_ok_at || kv.activated_at || 0);
    if (age < OK) return item("activation", "ok", both("激活", "Activation"), both(`已激活，${ago(kv.last_ok_at || kv.activated_at).zh}核验过`, `Activated; verified ${ago(kv.last_ok_at || kv.activated_at).en}`));
    if (age < LOCK) { const d = Math.ceil((LOCK - age) / 864e5); return item("activation", "warn", both("激活", "Activation"), both(`超过一天没核验上（${kv.last_err || net.zh}），还能用 ${d} 天`, `Not verified for over a day (${kv.last_err || net.en}); keeps working ${d} more day(s)`), reach ? both("站长打开网站，点「重新核验」", "The owner opens the site and clicks “Verify again”") : netFix); }
    return item("activation", "fail", both("激活", "Activation"), both("超过 7 天没核验，已锁定（数据都在）", "Not verified for 7 days — locked (all data is kept)"), reach ? both("站长打开网站重新激活", "The owner opens the site and activates again") : netFix);
  });

  // 6. scheduled jobs
  await run("cron", async () => {
    const up = Date.now() - cronState.started;
    const m = cronState.runs["* * * * *"], t = cronState.runs["*/10 * * * *"];
    const bad = [m, t].filter((x) => x && x.ok === false);
    const line = (x, zh, en) => (x ? [`${zh}：${ago(x.last).zh}跑过${x.ok === false ? "，失败了" : ""}`, `${en}: ran ${ago(x.last).en}${x.ok === false ? ", failed" : ""}`] : [`${zh}：还没到点`, `${en}: not due yet`]);
    const [mz, me] = line(m, "每分钟", "every minute"), [tz, te] = line(t, "每 10 分钟", "every 10 min");
    if (bad.length) return item("cron", "fail", both("定时任务", "Scheduled jobs"), both(`${mz}；${tz}：${bad[0].err}`, `${me}; ${te}: ${bad[0].err}`), both("看 docker logs 里 [cron …] 的报错；多半是网络或磁盘问题", "See the [cron …] lines in docker logs; usually a network or disk problem"));
    if (!m && up > 3 * 60_000) return item("cron", "fail", both("定时任务", "Scheduled jobs"), both("启动 3 分钟了每分钟任务一次都没跑", "Running for 3 minutes but the every-minute job never ran"), both("重启容器；还不行看 docker logs", "Restart the container; if it persists, check docker logs"));
    if (m && Date.now() - m.last > 5 * 60_000) return item("cron", "fail", both("定时任务", "Scheduled jobs"), both(`每分钟任务 5 分钟没跑了（${mz}）`, `The every-minute job has not run for 5 minutes (${me})`), both("重启容器", "Restart the container"));
    return item("cron", "ok", both("定时任务", "Scheduled jobs"), both(`${mz}；${tz}`, `${me}; ${te}`));
  });

  // 7. version / address
  await run("version", async () => {
    const nv = process.versions.node.split(".").map(Number);
    const nodeOk = nv[0] > 22 || (nv[0] === 22 && nv[1] >= 5);
    if (!nodeOk) return item("version", "fail", both("版本", "Version"), both(`程序 ${version}，Node ${process.versions.node} 太旧`, `App ${version}, Node ${process.versions.node} is too old`), both("用官方镜像，或装 Node 22.5 以上", "Use the official image, or Node 22.5+"));
    const host = String(env.BOARD_HOST || "").trim();
    if (!host) return item("version", "fail", both("版本 / 地址", "Version / address"), both(`程序 ${version} · Node ${process.versions.node} · 没设对外地址`, `App ${version} · Node ${process.versions.node} · public address not set`), both("启动时加 -e DOMAIN=你的域名（自动 HTTPS），只有 IP 就加 -e PUBLIC_IP=这台的 IP（自签证书）；激活和登录都要 https 地址", "Start with -e DOMAIN=your.domain (automatic HTTPS), or -e PUBLIC_IP=this server's IP (self-signed certificate); activation and sign-in need an https address"));
    return item("version", "ok", both("版本 / 地址", "Version / address"), both(`程序 ${version} · Node ${process.versions.node} · https://${host}`, `App ${version} · Node ${process.versions.node} · https://${host}`));
  });

  const ok = !items.some((x) => x.status === "fail");
  return { ok, version, at: new Date().toISOString(), items };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** the same result as a page (Chinese when the browser prefers it, English otherwise) */
export function selfcheckHtml(r, zh) {
  if (!r.items) {   // the public view: only ok / not ok, and where the owner sees the details
    const head = r.ok ? (zh ? "服务器正常" : "Server OK") : (zh ? "服务器有问题" : "The server has a problem");
    const how = zh ? "详细结果只给站长看：在 App 里登录站长账号后打开，或在服务器上运行 docker exec ai-supers node oss-runtime/selfcheck-cli.mjs" : "Details are for the owner only: open this while signed in as the owner, or run docker exec ai-supers node oss-runtime/selfcheck-cli.mjs on the server";
    r = { ...r, version: "", at: new Date().toISOString(), items: [{ key: "all", status: r.ok ? "ok" : "fail", title: { zh: head, en: head }, detail: { zh: how, en: how }, fix: null }] };
  }
  const L = (x) => (x ? (zh ? x.zh : x.en) : "");
  const mark = { ok: "✓", warn: "!", fail: "✕" };
  const rows = r.items.map((x) => `<li class="${x.status}"><span class="m">${mark[x.status]}</span><div><b>${esc(L(x.title))}</b><p>${esc(L(x.detail))}</p>${x.fix && x.status !== "ok" ? `<p class="fix">${esc(zh ? "怎么修：" : "How to fix: ")}${esc(L(x.fix))}</p>` : ""}</div></li>`).join("");
  const head = r.ok ? (r.items.some((x) => x.status === "warn") ? (zh ? "能用，有几项要看一下" : "Working — a few things to look at") : (zh ? "全部正常" : "All good")) : (zh ? "有问题要修" : "Something needs fixing");
  return `<!doctype html><html lang="${zh ? "zh" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${zh ? "服务器自检" : "Server self-check"}</title>
<style>:root{--bg:#f5f6f8;--card:#fff;--text:#1d2129;--sub:#6b7280;--ok:#16a34a;--warn:#d97706;--fail:#dc2626;--line:#e5e7eb}
@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#1a1d24;--text:#e8eaed;--sub:#9aa0a6;--ok:#4ade80;--warn:#fbbf24;--fail:#f87171;--line:#2a2f3a}}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 -apple-system,"PingFang SC","Segoe UI",sans-serif;padding:24px 16px}
.c{max-width:640px;margin:0 auto;background:var(--card);border-radius:14px;padding:22px 20px;box-shadow:0 2px 12px rgba(0,0,0,.06)}
h1{font-size:20px;margin:0 0 4px}.sub{color:var(--sub);margin:0 0 16px;font-size:13px}ul{list-style:none;margin:0;padding:0}
li{display:flex;gap:12px;padding:12px 0;border-top:1px solid var(--line)}li p{margin:2px 0 0;color:var(--sub);overflow-wrap:anywhere}li p.fix{color:var(--text)}
.m{flex:0 0 26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700}
.ok .m{background:var(--ok)}.warn .m{background:var(--warn)}.fail .m{background:var(--fail)}</style></head>
<body><div class="c"><h1>${esc(head)}</h1><p class="sub">${r.version ? esc(zh ? "版本" : "Version") + " " + esc(r.version) + " · " : ""}${esc(r.at.slice(0, 16).replace("T", " "))} UTC</p><ul>${rows}</ul></div></body></html>`;
}
