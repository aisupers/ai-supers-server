import { relayRewrite } from "../server/relay3127";
import { Hono } from "hono";
import { registerBoard } from "./boardApp";
import { registerAdmin } from "./boardAdminApp";
import { registerPlaza } from "./plazaApp";
import { registerSupport } from "./supportApi";
import { registerPay } from "./payApp";
export { BoardWorkspaceDO } from "./boardWsDO";
export { BoardHubDO } from "./boardHubDO";
export { WsAiRunnerDO } from "./wsAiDO";
import { WorkerEntrypoint } from "cloudflare:workers";
import { cfgScope } from "../server/boardCfgCache";
export class BoardInternal extends WorkerEntrypoint<any> {
    async supportAlert(content: string): Promise<void> {
        const { insertSupportAlert } = await import("../server/boardSupportAlert");
        await insertSupportAlert((this.env as any).CONTROL_DB, String(content || ""));
        try {
            const { publishNew } = await import("../server/boardHub");
            await publishNew(this.env, (this.env as any).CONTROL_DB, null);
        }
        catch { }
    }
    async wsYrPrice(): Promise<{
        usdCents: number;
        cnyFen: number;
    }> {
        return (await import("../server/legalPriceTokens109319")).wsYrPriceOf((this.env as any).CONTROL_DB);
    }
    async studentProvision(o: {
        email: string;
        openId: string;
        name?: string | null;
    }): Promise<{
        ok: boolean;
        memberId?: number;
        created?: boolean;
        error?: string;
    }> {
        const { provisionStudent } = await import("../server/boardStudents");
        return provisionStudent((this.env as any).CONTROL_DB, o);
    }
    async teamServiceProvision(o: {
        email: string;
        openId: string;
        name?: string | null;
        lang?: string | null;
    }): Promise<{
        ok: boolean;
        clientId?: number;
        techId?: number;
        groupId?: number;
        created?: boolean;
        error?: string;
    }> {
        const { provisionTeamService } = await import("../server/teamService3233");
        return provisionTeamService(this.env, (this.env as any).CONTROL_DB, o);
    }
    async ossGroupRemove(email: string, licenseId: string): Promise<number> {
        const env: any = this.env;
        const { ossGroupRemove } = await import("../server/ossUsers3843");
        const { wsDb } = await import("../server/boardWorkspace");
        const db = async (ws: number) => {
            const d = await wsDb(env, env.CONTROL_DB, ws);
            if (!d)
                throw new Error("对外工作台的库连不上");
            return d;
        };
        return ossGroupRemove(env.CONTROL_DB, db, String(email || ""), String(licenseId || ""));
    }
    async teamServiceStop(email: string, why: "refund" | "chargeback"): Promise<{
        ok: boolean;
        stopped: Array<{
            groupId: number;
            clientId: number;
        }>;
    }> {
        const { stopTeamService } = await import("../server/teamService3233");
        const db = (this.env as any).CONTROL_DB;
        const r = await stopTeamService(db, String(email || ""), why === "chargeback" ? "chargeback" : "refund");
        if (r.stopped.length) {
            const masked = String(email || "").replace(/^(.{2}).*(@.*)$/, "$1***$2");
            const text = `🧊 $497 AI 团队服务已自动停（${why === "chargeback" ? "拒付，邮箱 + 付款账户已拉黑" : "客户全额退款"}）：${masked} 的客户号 + 落地组 ${r.stopped.map((x) => "c:" + x.groupId).join(" ")} 已冻结（不删，后台可人工解除）`;
            await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', '系统', 'c:42', 'system', NULL, ?, 0, ?, NULL)").bind(text, Date.now()).run().catch((e: any) => console.error("[teamServiceStop notice]", e?.message));
            try {
                const { publishNew } = await import("../server/boardHub");
                await publishNew(this.env, db, null);
            }
            catch { }
        }
        return r;
    }
    async studentRevoke(email: string): Promise<number[]> {
        const { revokeStudent } = await import("../server/boardStudents");
        return revokeStudent((this.env as any).CONTROL_DB, String(email || ""));
    }
    async studentNotice(content: string): Promise<void> {
        const { insertStudentNotice } = await import("../server/boardSupportAlert");
        if (!(await insertStudentNotice((this.env as any).CONTROL_DB, String(content || ""))))
            return;
        try {
            const { publishNew } = await import("../server/boardHub");
            await publishNew(this.env, (this.env as any).CONTROL_DB, null);
        }
        catch { }
    }
    async ossNotice(content: string): Promise<boolean> {
        const db = (this.env as any).CONTROL_DB;
        const text = String(content || "").replace(/(^|\s)[@＠]+/g, "$1").slice(0, 2000);
        if (!db || !text.trim())
            return false;
        const row: any = await db.prepare("SELECT v FROM board_config WHERE k = 'oss_feedback_ch' LIMIT 1").first().catch(() => null);
        const ch = String(row?.v || "");
        if (!/^(c|x|b):[0-9:]+$/.test(ch)) {
            console.warn("[oss notice] 没配 oss_feedback_ch，没写进群：", text.slice(0, 80));
            return false;
        }
        await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', '开源版', ?, 'system', NULL, ?, 0, ?, NULL)").bind(ch, text, Date.now()).run();
        try {
            const { publishNew } = await import("../server/boardHub");
            await publishNew(this.env, db, null);
        }
        catch { }
        return true;
    }
    async supportRemoteHistory(email: string): Promise<any[]> {
        const env: any = this.env;
        const { supportRemoteHistory } = await import("../server/supportRemote108464");
        const { wsDb } = await import("../server/boardWorkspace");
        return supportRemoteHistory(env.CONTROL_DB, (ws) => wsDb(env, env.CONTROL_DB, ws), String(email || "").slice(0, 200));
    }
    async supportRemoteOutput(email: string, ws: number, cmdId: number): Promise<string | null> {
        const env: any = this.env;
        const { supportRemoteOutput } = await import("../server/supportRemote108464");
        const { wsDb } = await import("../server/boardWorkspace");
        return supportRemoteOutput(env.CONTROL_DB, (w) => wsDb(env, env.CONTROL_DB, w), env.STORAGE, String(email || "").slice(0, 200), Math.floor(Number(ws)), Math.floor(Number(cmdId)));
    }
    async tierSync(email: string): Promise<number> {
        const T = await import("../server/tierGroups3094");
        return T.tgAfterMoney(this.env, (this.env as any).CONTROL_DB, String(email || "").slice(0, 200));
    }
    async appNotice(ev: any): Promise<string> {
        const N = await import("../server/appBossNotice");
        const s = (v: any, n = 120) => String(v ?? "").slice(0, n);
        if ((ev?.kind === "paid" || ev?.kind === "refund") && ev?.email) {
            const p = (async () => { const T = await import("../server/tierGroups3094"); await T.tgAfterMoney(this.env, (this.env as any).CONTROL_DB, String(ev.email).slice(0, 200)); })().catch((e: any) => console.error("[tg after money]", e?.message || e));
            try {
                this.ctx.waitUntil(p);
            }
            catch { }
        }
        if (ev?.kind === "paid")
            return N.notifyAppMoney(this.env, (this.env as any).CONTROL_DB, { kind: "paid", ref: s(ev.ref, 200), email: s(ev.email, 200), plan: s(ev.plan, 60), amount: s(ev.amount, 30), method: ["card", "alipay", "xunhupay"].includes(ev.method) ? ev.method : "card", renew: !!ev.renew });
        if (ev?.kind === "refund")
            return N.notifyAppMoney(this.env, (this.env as any).CONTROL_DB, { kind: "refund", ref: s(ev.ref, 200), email: s(ev.email, 200), amount: s(ev.amount, 30), full: !!ev.full, dispute: !!ev.dispute });
        return "ignored";
    }
}
const app = new Hono<any>();
declare const __OSS__: boolean | undefined;
const OSS_BUILD = true;
app.use("*", async (c, next) => { const r = await (await import("./ossActivateRoutes6933")).ossHandle(c); return r || next(); });
app.use("*", async (c, next) => {
    const { isPluginHost, reqHost } = await import("../server/boardHosts");
    if (!isPluginHost(c.env, reqHost(c.req.raw)))
        return next();
    const { servePluginHost } = await import("../server/boardPluginApi");
    return servePluginHost(c.req.raw, c.env);
});
;
app.get("/board/oss-ad.json", async (c) => {
    const A = await import("../server/ossAd3951");
    return c.json({ items: await A.readOssAds((c.env as any).CONTROL_DB) }, 200, A.OSS_AD_HEADERS);
});
app.get("/api/oss-market/list", async (c) => {
    const M = await import("../server/ossMarket4042");
    return c.json(await M.ossMarketList((c.env as any).CONTROL_DB, (c.env as any).STORAGE), 200, { "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" });
});
app.post("/api/oss-market/status", async (c) => {
    const b: any = await c.req.json().catch(() => ({}));
    const shares = Array.isArray(b?.shares) ? b.shares.map(String) : [];
    return c.json({ status: await (await import("../server/ossMarket4042")).ossMarketStatus((c.env as any).CONTROL_DB, shares) }, 200, { "Cache-Control": "no-store" });
});
app.get("/board/official-ad.json", async (c) => {
    const A = await import("../server/ossAd3951");
    return c.json({ items: await A.readOssAds((c.env as any).CONTROL_DB, A.OFFICIAL_AD_KEY) }, 200, A.OSS_AD_HEADERS);
});
app.use("*", async (c, next) => {
    const H = await import("../server/boardHosts");
    if (!H.isOssUiHost(c.env, H.reqHost(c.req.raw)))
        return next();
    if (!H.ossUiPathOk(c.req.method, new URL(c.req.url).pathname))
        return c.notFound();
    if (c.req.method === "GET") {
        const to = await H.ossOwnPageRedirect(c.env, H.reqHost(c.req.raw), new URL(c.req.url).pathname, c.req.query("oss") || "");
        if (to)
            return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store" } });
    }
    return next();
});
registerPay(app);
app.use("*", async (c, next) => {
    const H = await import("../server/boardHosts");
    const a = H.legacyAdminRedirect(c.env, c.req.raw);
    if (a === "404")
        return c.notFound();
    if (a)
        return new Response(null, { status: 301, headers: { Location: a, "Cache-Control": "no-store" } });
    const b = H.legacyBoardRedirect(c.env, c.req.raw);
    if (b)
        return new Response(null, { status: 301, headers: { Location: b, "Cache-Control": "no-store", Vary: "User-Agent, Sec-Fetch-Dest" } });
    return next();
});
app.post("/api/oss/ping", async (c, next) => {
    if ((c.req.header("host") || "").toLowerCase().split(":")[0] === String((c.env as any).ADMIN_HOST || "").toLowerCase())
        return next();
    const { recordOssPing } = await import("../server/ossPing3824");
    const r = await recordOssPing((c.env as any).CONTROL_DB, await c.req.json().catch(() => null), c.req.header("cf-connecting-ip") || "");
    return c.json(r.json, r.status as any, { "Cache-Control": "no-store" });
});
app.get("/oss/join", async (c, next) => {
    if ((c.req.header("host") || "").toLowerCase().split(":")[0] === String((c.env as any).ADMIN_HOST || "").toLowerCase())
        return next();
    const { joinPageHtml } = await import("../server/ossUsers3843");
    return c.html(joinPageHtml(), 200, { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
        "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'unsafe-inline'; connect-src 'self' https://cloudflareinsights.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" });
});
app.post("/api/oss/join", async (c, next) => {
    const host = (c.req.header("host") || "").toLowerCase().split(":")[0];
    if (host === String((c.env as any).ADMIN_HOST || "").toLowerCase())
        return next();
    const env: any = c.env;
    const { ossJoin } = await import("../server/ossUsers3843");
    const { wsDb } = await import("../server/boardWorkspace");
    const db = async (ws: number) => {
        const d = await wsDb(env, env.CONTROL_DB, ws);
        if (!d)
            throw new Error("对外工作台的库连不上，请稍后再试");
        return d;
    };
    const r = await ossJoin(env.CONTROL_DB, db, await c.req.json().catch(() => null), c.req.header("cf-connecting-ip") || "", String(env.BOARD_HOST || host));
    return c.json(r.json, r.status as any, { "Cache-Control": "no-store" });
});
app.post("/api/oss/feedback", async (c, next) => {
    if ((c.req.header("host") || "").toLowerCase().split(":")[0] === String((c.env as any).ADMIN_HOST || "").toLowerCase())
        return next();
    if (Number(c.req.header("content-length") || 0) > 2200000)
        return c.json({ error: "too large" }, 413);
    const { recordOssFeedback } = await import("../server/ossFeedback3835");
    const r = await recordOssFeedback(c.env as any, await c.req.json().catch(() => null), c.req.header("cf-connecting-ip") || "");
    if (r.status === 200) {
        try {
            const { publishNew } = await import("../server/boardHub");
            await publishNew(c.env, (c.env as any).CONTROL_DB, null);
        }
        catch { }
    }
    return c.json(r.json, r.status as any, { "Cache-Control": "no-store" });
});
registerAdmin(app);
registerPlaza(app);
registerSupport(app);
registerBoard(app);
app.get("/", (c) => c.redirect("/board", 302));
export default {
    fetch: (req: Request, env: any, ctx: any) => {
        const u = new URL(req.url);
        if (u.hostname === "cn.dlxai.ai")
            return Response.redirect("https://ai.aisupers.app" + u.pathname + u.search, 302);
        if (u.pathname === "/__ver")
            return Response.json({ v: String(env.CF_VERSION_METADATA?.id || "").slice(0, 8) || null, beta: u.hostname === "" }, { headers: { "cache-control": "no-store" } });
        return (async () => { const K = await import("../server/ossKeys107962"); K.installUsageCounter(); const e2 = await K.ossEnv(env); return cfgScope(() => app.fetch(relayRewrite(req, e2.RELAY_SECRET), e2, ctx)); })();
        return cfgScope(() => app.fetch(relayRewrite(req, env.RELAY_SECRET), env, ctx));
    },
    async scheduled(ev: any, env0: any, ctx: any) {
        let env = env0;
        {
            const K = await import("../server/ossKeys107962");
            K.installUsageCounter();
            env = await K.ossEnv(env0);
        }
        {
            const cr = String(ev?.cron || ""), one = cr === "* * * * *", nm = one ? "每分钟：提醒 / 闹钟、客服转交、群消息补推" : "每 10 分钟：失联点名、工作台清理 / 档位 / 用量、自媒体选题、审片回收站";
            const SD = await import("../server/boardSched5683");
            const paused = await SD.schedPausedName(env.CONTROL_DB, "cf:team", nm);
            ctx.waitUntil((async () => {
                try {
                    await SD.schedReport(env.CONTROL_DB, "cf:team", [{ source: "cf-cron", name: nm, freq: one ? "每 1 分钟" : "每 10 分钟", freqSec: one ? 60 : 600, cmd: "worker/team.ts scheduled " + cr, owner: "开发负责人", lastAt: Date.now(), lastOk: true, lastMsg: paused ? "已暂停（这一轮跳过）" : "" }]);
                }
                catch { }
            })());
            if (paused)
                return;
        }
        ctx.waitUntil((async () => {
            try {
                const { runDueReminders } = await import("../server/boardReminders");
                const n = await runDueReminders(env.CONTROL_DB, env);
                if (n)
                    console.log("[reminders] 发了", n);
                const { runDueWsReminders } = await import("../server/boardReminders"), { wsDb } = await import("../server/boardWorkspace");
                const w = await runDueWsReminders(env.CONTROL_DB, env, (ws) => wsDb(env, env.CONTROL_DB, ws, { noCount: true }));
                if (w)
                    console.log("[ws reminders] 发了", w);
            }
            catch (e: any) {
                console.error("[reminders]", e?.message);
            }
            try {
                const { supAutoReleaseRun } = await import("./boardApp");
                const n = await supAutoReleaseRun(env, ctx);
                if (n)
                    console.log("[sup release]", n);
            }
            catch (e: any) {
                console.error("[sup release]", e?.message);
            }
            try {
                const { supportCron } = await import("../server/boardSupportAi");
                const n = await supportCron(env, env.CONTROL_DB);
                if (n)
                    console.log("[support cron]", n);
            }
            catch (e: any) {
                console.error("[support cron]", e?.message);
            }
            try {
                const { svcEscalate } = await import("../server/boardSvcTicket108464");
                const n = await svcEscalate(env, env.CONTROL_DB);
                if (n)
                    console.log("[svc escalate]", n);
            }
            catch (e: any) {
                console.error("[svc escalate]", e?.message);
            }
            try {
                const { publishNew } = await import("../server/boardHub");
                await publishNew(env, env.CONTROL_DB, null);
            }
            catch { }
        })());
        if (ev?.cron && ev.cron !== "*/10 * * * *")
            return;
        ctx.waitUntil((async () => {
            try {
                const A = await import("../server/ossActivate6933");
                const r = await A.ossDailyCheck(env.CONTROL_DB, String(env.OIDC_ISSUER || "https://ai.aisupers.app").replace(/\/+$/, ""));
                if (r.checked) {
                    (await import("./ossActivateRoutes6933")).ossCacheClear();
                    console.log("[oss check]", r.state, r.err || "");
                }
            }
            catch (e: any) {
                console.error("[oss check]", e?.message);
            }
        })());
        if (String((env as any).BOARD_AUTO_FAILOVER || "") === "1")
            ctx.waitUntil((async () => {
                try {
                    const H = await import("../server/boardHost6165");
                    for (const m of H.BOARD_DUTY_MEMBERS) {
                        const r = await H.boardHostFailover(env.CONTROL_DB, m);
                        if (r) {
                            await env.CONTROL_DB.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', '系统', ?, 'system', NULL, ?, 0, ?, NULL)").bind(H.BOARD_HOST_SWITCH_CH, `${r.text}（自动：${r.from} 15 分钟没心跳，值班机换到 ${r.to}）`, Date.now()).run();
                            console.log("[host failover]", JSON.stringify(r));
                        }
                    }
                }
                catch (e: any) {
                    console.error("[host failover]", e?.message);
                }
            })());
        ctx.waitUntil((async () => {
            try {
                const PL = await import("../server/boardPlaid6523");
                if (!PL.plaidReady(env))
                    return;
                const F = await import("../server/boardFinance");
                for (const d of await PL.plaidDue(env.CONTROL_DB)) {
                    const r = await F.finPlaidSync(env, env.CONTROL_DB, d.owner, d.itemId);
                    const bad = r.items.filter((i) => !i.ok);
                    if (bad.length)
                        console.error("[plaid sync]", bad.map((i) => i.err).join("; "));
                }
            }
            catch (e: any) {
                console.error("[plaid sync]", e?.message);
            }
        })());
        ctx.waitUntil((async () => {
            try {
                await (await import("../server/boardFinNotify6552")).finDailyTick(env, env.CONTROL_DB);
            }
            catch (e: any) {
                console.error("[fin daily]", e?.message);
            }
        })());
        ctx.waitUntil((async () => {
            try {
                const n = await (await import("../server/boardFinance")).finBillSyncTick(env.CONTROL_DB, env);
                if (n.length)
                    console.log("[fin bill sync]", n.join(","));
            }
            catch (e: any) {
                console.error("[fin bill sync]", e?.message);
            }
        })());
        ctx.waitUntil((async () => {
            try {
                const RT = await import("../server/boardReviewTrash");
                const m = await RT.trashMoveSome(env.CONTROL_DB, env.STORAGE, 12);
                const p = await RT.trashPurge(env.CONTROL_DB, env.STORAGE);
                if (m || p)
                    console.log("[review trash] moved", m, "purged", p);
            }
            catch (e: any) {
                if (!/no such table/i.test(String(e?.message)))
                    console.error("[review trash]", e?.message);
            }
        })());
        ctx.waitUntil((async () => {
            try {
                const { tpaCron } = await import("../server/boardTopicAuto");
                const r = await tpaCron(env, env.CONTROL_DB, Date.now());
                if (r !== "idle" && r !== "off")
                    console.log("[tp auto]", r);
            }
            catch (e: any) {
                console.error("[tp auto]", e?.message);
            }
        })());
        ctx.waitUntil((async () => {
            try {
                if (new Date().getUTCMinutes() < 10) {
                    try {
                        const { syncDeletedAccounts } = await import("../server/boardWorkspace");
                        const n = await syncDeletedAccounts(env, env.CONTROL_DB);
                        if (n)
                            console.log("[3313 关工作台]", n);
                    }
                    catch (e: any) {
                        console.error("[3313 关工作台]", e?.message);
                    }
                }
                try {
                    const { purgeClosedWorkspaces } = await import("../server/boardWorkspace");
                    const d = await purgeClosedWorkspaces(env, env.CONTROL_DB, env.STORAGE);
                    if (d.length)
                        console.log("[board ws purge] 删掉", d.join(","));
                }
                catch (e: any) {
                    console.error("[board ws purge]", e?.message);
                }
                try {
                    const { syncWsTiersDaily } = await import("../server/boardWsTiers");
                    const n = await syncWsTiersDaily(env, env.CONTROL_DB);
                    if (n)
                        console.log("[ws tiers] 改了", n);
                }
                catch (e: any) {
                    console.error("[ws tiers]", e?.message);
                }
                try {
                    const { tgSweepDaily } = await import("../server/tierGroups3094");
                    const r = await tgSweepDaily(env, env.CONTROL_DB);
                    if (r && (r.done || r.failed))
                        console.log("[tg sweep]", JSON.stringify(r));
                }
                catch (e: any) {
                    console.error("[tg sweep]", e?.message);
                }
                try {
                    const { purgeOverKeepDaily } = await import("../server/boardWsTiers");
                    const W = await import("../server/boardWorkspace");
                    const { noticeKeepDaily } = await import("../server/boardWsTiers");
                    const sent = await noticeKeepDaily(env, env.CONTROL_DB, (ws) => W.wsDb(env, env.CONTROL_DB, ws));
                    if (sent)
                        console.log("[ws keep notice] 发了", sent);
                    const d = await purgeOverKeepDaily(env.CONTROL_DB, (ws) => W.wsDb(env, env.CONTROL_DB, ws));
                    if (Object.keys(d).length)
                        console.log("[ws keep purge] 删掉", JSON.stringify(d));
                }
                catch (e: any) {
                    console.error("[ws keep purge]", e?.message);
                }
                try {
                    const U = await import("../server/boardWsUsage");
                    const W = await import("../server/boardWorkspace");
                    const P = await import("../server/boardWsPolicy");
                    const n = await U.snapshotWsUsage(env.CONTROL_DB, async (ws) => { const db: any = await W.wsDb(env, env.CONTROL_DB, ws); return db?.wsUsageDays ? db.wsUsageDays(3) : null; }, (ws) => P.wsUsageCaps(env.CONTROL_DB, ws));
                    if (n) {
                        console.log("[ws usage snap]", n);
                        const s = await U.reportSelfDbSuggest(env.CONTROL_DB);
                        if (s)
                            console.log("[ws selfdb suggest] 报了", s);
                    }
                }
                catch (e: any) {
                    console.error("[ws usage snap]", e?.message);
                }
                try {
                    const { purgeOldModeration } = await import("../server/boardWsModeration");
                    const n = await purgeOldModeration(env.CONTROL_DB);
                    if (n)
                        console.log("[ws moderation purge] 删掉", n);
                }
                catch (e: any) {
                    console.error("[ws moderation purge]", e?.message);
                }
                try {
                    const { remindStaleGroupTasks } = await import("../server/boardTodos");
                    await remindStaleGroupTasks(env.CONTROL_DB);
                }
                catch (e: any) {
                    console.error("[group tasks remind]", e?.message);
                }
                try {
                    const home = env.CONTROL_DB as D1Database;
                    const last: any = await home.prepare("SELECT v FROM board_config WHERE k = 'cam_sweep_at'").first().catch(() => null);
                    if (Date.now() - Number(last?.v || 0) > 3600000) {
                        await home.prepare("INSERT INTO board_config (k, v) VALUES ('cam_sweep_at', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(String(Date.now())).run();
                        const C = await import("../server/boardCam");
                        const W = await import("../server/boardWorkspace");
                        const S = await import("../server/boardWsStorage");
                        let n = await C.sweepStaleCamUploads(home, env.STORAGE, null);
                        for (const ws of await C.camSweepWorkspaces(home)) {
                            const db = await W.wsDb(env, home, ws);
                            if (!db)
                                continue;
                            n += await C.sweepStaleCamUploads(db, env.STORAGE, (r) => S.wsMpRelease(home, ws, r.r2Key.split("/").pop()!, r.uploadId));
                        }
                        if (n)
                            console.log("[cam sweep] 清掉", n);
                        try {
                            const SC = await import("../server/camScripts");
                            await SC.ensureCamScripts(home);
                            const p = await SC.purgeCamScriptsTrash(home);
                            if (p)
                                console.log("[cam scripts purge] 清掉", p);
                        }
                        catch (e: any) {
                            console.error("[cam scripts purge]", e?.message);
                        }
                    }
                }
                catch (e: any) {
                    console.error("[cam sweep]", e?.message);
                }
                try {
                    const { appNoticeHourly } = await import("../server/appBossNotice");
                    const n = await appNoticeHourly(env, env.CONTROL_DB);
                    if (n)
                        console.log("[app notice hourly]", n);
                }
                catch (e: any) {
                    console.error("[app notice hourly]", e?.message);
                }
                try {
                    const home = env.CONTROL_DB as D1Database;
                    const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
                    const last: any = await home.prepare("SELECT v FROM board_config WHERE k = 'conn_purge_day'").first().catch(() => null);
                    if (last?.v !== day) {
                        await home.prepare("INSERT INTO board_config (k, v) VALUES ('conn_purge_day', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(day).run();
                        const CN = await import("../server/boardConnector");
                        const W = await import("../server/boardWorkspace");
                        let n = await CN.purgeConnOld(home).catch(() => 0);
                        for (const ws of await CN.connWorkspaces(home)) {
                            const db = await W.wsDb(env, home, ws);
                            if (db)
                                n += await CN.purgeConnOld(db).catch(() => 0);
                        }
                        if (n)
                            console.log("[connector purge] 删掉", n);
                    }
                }
                catch (e: any) {
                    console.error("[connector purge]", e?.message);
                }
                try {
                    const { checkSecurityMonitor } = await import("../server/boardWatchdog");
                    await checkSecurityMonitor(env.CONTROL_DB, (env as any).SECURITY_MONITOR);
                }
                catch (e: any) {
                    console.error("[security monitor heartbeat]", e?.message);
                }
                try {
                    const { fetchFreeSiteUsage, alertFreeSitesToSecretary } = await import("../server/boardAdminPages");
                    const r = await alertFreeSitesToSecretary(env.CONTROL_DB, await fetchFreeSiteUsage(env));
                    if (r === "posted")
                        console.log("[free sites] 已报董秘");
                }
                catch (e: any) {
                    console.error("[free sites alert]", e?.message);
                }
                try {
                    const { postWakeStats } = await import("../server/boardWakeStats");
                    if ((await postWakeStats(env.CONTROL_DB)) === "posted")
                        console.log("[wake stats] 已报董秘");
                }
                catch (e: any) {
                    console.error("[wake stats]", e?.message);
                }
                const { runBoardWatchdog } = await import("../server/boardWatchdog");
                const r = await runBoardWatchdog(env.CONTROL_DB);
                if (r.posted)
                    console.log(`[board watchdog] ${r.mode} 失联 ${r.missing.join("、") || "无"}，回来 ${r.back.join("、") || "无"}`);
            }
            catch (e: any) {
                console.error("[board watchdog] 失败:", e?.message);
            }
        })());
    },
};
