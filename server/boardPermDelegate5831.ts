export const PERM_BOSS_ID = 1;
export const PERM_HQ_GROUP = 142;
export const PERM_REQ_TTL_MS = 24 * 3600000;
export const PERM_NOREPLY_MS = 30 * 60000;
export const PERM_DELEGATES_DEFAULT = [10];
export const PERM_DENY_GROUPS = [42];
export const PERM_DENY_NAME = /安全|财务|钥匙|密码|收款/;
export const PERM_YES = new Set(["同意", "可以", "批准", "好", "好的", "行", "ok", "👍", "同意的"]);
export const PERM_ACTIONS = ["group_add", "group_remove", "client_groups", "member_kind"] as const;
export type PermAction = (typeof PERM_ACTIONS)[number];
const SCHEMA = [
    "CREATE TABLE IF NOT EXISTS board_perm_req (id INTEGER PRIMARY KEY AUTOINCREMENT, msg_id INTEGER NOT NULL, channel TEXT NOT NULL, caller INTEGER NOT NULL, action TEXT NOT NULL, params TEXT NOT NULL, summary TEXT NOT NULL, at INTEGER NOT NULL, exp INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', approval_id INTEGER UNIQUE, done_at INTEGER)",
    "CREATE INDEX IF NOT EXISTS ix_board_perm_req_ch ON board_perm_req(channel, msg_id)",
];
const ready = new WeakSet<object>();
async function schema(db: D1Database) { if (ready.has(db as object))
    return; for (const q of SCHEMA)
    await db.prepare(q).run(); ready.add(db as object); }
export type PermCaller = {
    memberId: number;
    name: string;
};
export type PermPost = (channel: string, content: string) => Promise<number>;
type Out = {
    status: number;
    body: any;
};
const bad = (status: number, error: string, extra: Record<string, unknown> = {}): Out => ({ status, body: { error, ...extra } });
export async function permDelegates(db: D1Database): Promise<number[]> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'perm_delegates'").first().catch(() => null);
    const ids = String(r?.v ?? "").split(",").map((x) => Math.floor(Number(x.trim()))).filter((n) => n > 0);
    return ids.length ? ids : PERM_DELEGATES_DEFAULT;
}
const int = (v: unknown) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };
const member = (db: D1Database, id: number) => db.prepare("SELECT id, name, kind, status FROM board_members WHERE id = ?").bind(id).first<any>();
const group = (db: D1Database, id: number) => db.prepare("SELECT id, name, status, project_id FROM board_groups WHERE id = ?").bind(id).first<any>();
const inGroup = async (db: D1Database, gid: number, mid: number) => !!(await db.prepare("SELECT 1 AS x FROM board_group_members WHERE group_id = ? AND member_id = ?").bind(gid, mid).first());
async function groupOk(db: D1Database, gid: number): Promise<{
    ok: true;
    name: string;
} | {
    ok: false;
    why: string;
}> {
    const g = await group(db, gid);
    if (!g || g.status !== "active")
        return { ok: false, why: `没有 c:${gid} 这个群（或已解散）` };
    if (PERM_DENY_GROUPS.includes(gid) || PERM_DENY_NAME.test(String(g.name || "")))
        return { ok: false, why: `「${g.name}」这个群不能代加 / 代移，要老板本人改` };
    try {
        if (await (await import("./tierGroups3094")).tgTierOfHub(db, gid))
            return { ok: false, why: `「${g.name}」是总部交流群，不能代改` };
    }
    catch { }
    return { ok: true, name: String(g.name) };
}
export async function permPlan(db: D1Database, caller: PermCaller, actionIn: unknown, p: any): Promise<{
    action: PermAction;
    params: Record<string, unknown>;
    summary: string;
} | {
    error: string;
}> {
    const action = String(actionIn || "") as PermAction;
    if (!(PERM_ACTIONS as readonly string[]).includes(action))
        return { error: `action 只能是 ${PERM_ACTIONS.join(" / ")}` };
    const dele = await permDelegates(db);
    const tgt = async (id: number): Promise<{
        error: string;
    } | {
        m: any;
    }> => {
        const m = await member(db, id);
        if (!m || m.status !== "active")
            return { error: `没有 #${id} 这个成员` };
        if (id === PERM_BOSS_ID || m.kind === "boss")
            return { error: "老板不能被代改" };
        if (id === caller.memberId || dele.includes(id))
            return { error: "代办人不能改自己 / 别的代办人" };
        return { m };
    };
    if (action === "group_add" || action === "group_remove") {
        const gid = int(p?.groupId), mid = int(p?.memberId);
        if (!gid || !mid)
            return { error: "要 groupId + memberId" };
        const t = await tgt(mid);
        if ("error" in t)
            return t;
        const g = await groupOk(db, gid);
        if (!g.ok)
            return { error: g.why };
        const has = await inGroup(db, gid, mid);
        if (action === "group_add") {
            if (t.m.kind === "client")
                return { error: "甲方进群走 client_groups（甲方只看得到进群后的消息）" };
            if (has)
                return { error: `${t.m.name} 已经在「${g.name}」里了` };
            try {
                if (await (await import("./boardSiteNotify")).visitorGroupRefuses(db, gid, t.m.kind))
                    return { error: `「${g.name}」是访客群，只收真人` };
            }
            catch { }
            return { action, params: { groupId: gid, memberId: mid }, summary: `把 ${t.m.name}（#${mid}）拉进群「${g.name}」（c:${gid}）。拉进去后他能看到这个群以后的消息` };
        }
        if (!has)
            return { error: `${t.m.name} 不在「${g.name}」里` };
        return { action, params: { groupId: gid, memberId: mid }, summary: `把 ${t.m.name}（#${mid}）移出群「${g.name}」（c:${gid}）` };
    }
    if (action === "client_groups") {
        const cid = int(p?.clientId);
        const t = await tgt(cid);
        if ("error" in t)
            return t;
        if (t.m.kind !== "client")
            return { error: `#${cid} 不是甲方` };
        const want = [...new Set((Array.isArray(p?.groupIds) ? p.groupIds : []).map(int).filter(Boolean))].sort((a: any, b: any) => a - b).slice(0, 50) as number[];
        const names: string[] = [];
        const mp = await (await import("./board")).mgrProjectId(db).catch(() => 0);
        for (const gid of want) {
            const g = await groupOk(db, gid);
            if (!g.ok)
                return { error: g.why };
            const row = await group(db, gid);
            if (mp && Number(row?.project_id) === mp)
                return { error: `「${g.name}」不能拉甲方` };
            names.push(`「${g.name}」`);
        }
        const had = ((await db.prepare("SELECT gm.group_id AS id, g.name FROM board_group_members gm JOIN board_groups g ON g.id = gm.group_id WHERE g.status = 'active' AND gm.member_id = ?").bind(cid).all()).results || []) as any[];
        const gone = had.filter((x) => !want.includes(Number(x.id)));
        for (const x of gone) {
            const g = await groupOk(db, Number(x.id));
            if (!g.ok)
                return { error: `${t.m.name} 现在在「${x.name}」里，这个群不能代移 —— 要老板本人改` };
        }
        return { action, params: { clientId: cid, groupIds: want }, summary: `甲方 ${t.m.name}（#${cid}）能进的群改成：${names.join("、") || "（一个都不进）"}${gone.length ? `；会被移出：${gone.map((x) => `「${x.name}」`).join("、")}` : ""}` };
    }
    const mid = int(p?.memberId);
    const t = await tgt(mid);
    if ("error" in t)
        return t;
    if (String(p?.kind || "") !== "client")
        return { error: "第一批只能改成甲方（client）；改成 AI 要老板本人在后台改" };
    if (t.m.kind !== "dev")
        return { error: `#${mid} 现在不是 AI 工位（${t.m.kind}），不能代改` };
    return { action, params: { memberId: mid, kind: "client" }, summary: `把 ${t.m.name}（#${mid}）从 AI 工位改成甲方：之后只看得到被拉进的群里进群以后的消息，内部群看不到` };
}
export async function permAsk(db: D1Database, caller: PermCaller, b: any, post: PermPost, now = Date.now()): Promise<Out> {
    await schema(db);
    if (!(await permDelegates(db)).includes(caller.memberId))
        return bad(403, "你不在代办名单里");
    const pl = await permPlan(db, caller, b?.action, b?.params);
    if ("error" in pl)
        return bad(400, pl.error);
    const channel = b?.where === "c142" ? `c:${PERM_HQ_GROUP}` : `b:${caller.memberId}`;
    const params = JSON.stringify(pl.params);
    const ins: any = await db.prepare("INSERT INTO board_perm_req (msg_id, channel, caller, action, params, summary, at, exp) VALUES (0, ?, ?, ?, ?, ?, ?, ?) RETURNING id").bind(channel, caller.memberId, pl.action, params, pl.summary, now, now + PERM_REQ_TTL_MS).first();
    const rid = Number(ins?.id);
    const how = channel.startsWith("c:") ? "请点「回复」这条，回「同意」" : "回「同意」（点不点回复都行）";
    let msgId = 0;
    try {
        msgId = await post(channel, `🔐 ${caller.name} 请老板批准（权限请求 #${rid}）：\n${pl.summary}\n\n同意就${how}；不同意不用理，24 小时后自动作废。`);
    }
    catch { }
    if (!(msgId > 0)) {
        await db.prepare("UPDATE board_perm_req SET status = 'failed' WHERE id = ?").bind(rid).run();
        return bad(500, "请求消息没发出去，再试一次");
    }
    await db.prepare("UPDATE board_perm_req SET msg_id = ? WHERE id = ?").bind(msgId, rid).run();
    return { status: 200, body: { ok: true, reqId: rid, msgId, channel, summary: pl.summary } };
}
export function permParseReply(content: string): {
    replyTo: number;
    rest: string;
} | {
    replyTo: 0;
    rest: string;
} | null {
    const s = String(content || "");
    const m = /^↩ 回复 #(\d+) [^：\n]{1,40}：([^\n]*)\n?/.exec(s);
    if (!m)
        return /^\s*↩/.test(s) ? null : { replyTo: 0, rest: s };
    if (/^(?:第 \d+ 条|全部)「/.test(m[2]))
        return null;
    const rest = s.slice(m[0].length);
    if (/(^|\n)↩/.test(rest))
        return null;
    return { replyTo: Number(m[1]), rest };
}
export const permIsYes = (t: string) => PERM_YES.has(String(t || "").replace(/[\s\p{P}]/gu, "").toLowerCase());
export async function permCheckApproval(db: D1Database, req: any, approvalId: number): Promise<string | null> {
    const a: any = await db.prepare("SELECT id, channel, member_id, via_plugin, status, content, created_at FROM board_messages WHERE id = ?").bind(approvalId).first();
    if (!a)
        return "没有这条同意消息";
    if (Number(a.member_id) !== PERM_BOSS_ID)
        return "同意那条不是老板本人发的";
    const boss = await member(db, PERM_BOSS_ID);
    if (!boss || boss.kind !== "boss" || boss.status !== "active")
        return "老板账号不对";
    if (Number(a.via_plugin || 0))
        return "同意那条是插件代发的，不算";
    if (String(a.status || "") === "system")
        return "同意那条是系统消息，不算";
    if (String(a.channel) !== String(req.channel))
        return "同意那条不在请求所在的对话里";
    if (!(Number(a.id) > Number(req.msg_id)) || !(Number(a.created_at) >= Number(req.at)))
        return "同意那条早于请求";
    if (Number(a.created_at) > Number(req.exp))
        return "请求已过期后才同意";
    const r = permParseReply(String(a.content || ""));
    if (!r)
        return "同意那条引用了别的 / 好几条，不算";
    if (r.replyTo) {
        if (r.replyTo !== Number(req.msg_id))
            return "同意那条回复的不是这个请求";
    }
    else {
        if (String(req.channel).startsWith("c:"))
            return "群里必须点「回复」这条请求再说同意";
        if (Number(a.created_at) - Number(req.at) > PERM_NOREPLY_MS)
            return "没点回复的同意要在请求后 30 分钟内";
        const first: any = await db.prepare("SELECT MIN(id) AS id FROM board_messages WHERE channel = ? AND member_id = ? AND id > ?").bind(req.channel, PERM_BOSS_ID, req.msg_id).first();
        if (Number(first?.id) !== Number(a.id))
            return "这不是请求之后老板在这里的第一条，请点「回复」这条请求再说同意";
        const other: any = await db.prepare("SELECT COUNT(*) AS n FROM board_perm_req WHERE channel = ? AND id != ? AND msg_id > ? AND msg_id < ?").bind(req.channel, req.id, req.msg_id, a.id).first();
        if (Number(other?.n))
            return "中间还有别的请求，分不清同意的是哪件，请点「回复」那条请求";
    }
    if (!permIsYes(r.rest))
        return "同意那条不是「同意 / 可以 / 好」这类话（要整条就是这个词）";
    return null;
}
async function permDo(db: D1Database, caller: PermCaller, action: PermAction, p: any, say: PermPost, now: number): Promise<void> {
    const by = `${caller.name}（代老板）`;
    if (action === "group_add") {
        const m = await member(db, p.memberId);
        await db.prepare("INSERT OR IGNORE INTO board_group_members (group_id, member_id, added_at) VALUES (?, ?, ?)").bind(p.groupId, p.memberId, now).run();
        await say(`c:${p.groupId}`, `${by} 邀请 @${m?.name} 加入了群聊`);
    }
    else if (action === "group_remove") {
        const m = await member(db, p.memberId);
        await db.prepare("DELETE FROM board_group_members WHERE group_id = ? AND member_id = ?").bind(p.groupId, p.memberId).run();
        await say(`c:${p.groupId}`, `${by} 把 ${m?.name} 移出了群聊`);
    }
    else if (action === "client_groups") {
        const m = await member(db, p.clientId);
        const had = ((await db.prepare("SELECT gm.group_id AS id FROM board_group_members gm JOIN board_groups g ON g.id = gm.group_id WHERE g.status = 'active' AND gm.member_id = ?").bind(p.clientId).all()).results || []).map((x: any) => Number(x.id));
        for (const gid of (p.groupIds as number[]).filter((x) => !had.includes(x))) {
            await db.prepare("INSERT OR IGNORE INTO board_group_members (group_id, member_id, added_at) VALUES (?, ?, ?)").bind(gid, p.clientId, now).run();
            await say(`c:${gid}`, `${by} 邀请甲方 @${m?.name} 加入了群聊。甲方只看得到从现在起的消息（进群前的聊天记录、群文件、任务看不到），说话注意分寸；内部的事到内部群说。`);
        }
        for (const gid of had.filter((x) => !(p.groupIds as number[]).includes(x))) {
            await db.prepare("DELETE FROM board_group_members WHERE group_id = ? AND member_id = ?").bind(gid, p.clientId).run();
            await say(`c:${gid}`, `${by} 把甲方 ${m?.name} 移出了群聊`);
        }
    }
    else {
        await db.prepare("UPDATE board_members SET kind = 'client' WHERE id = ? AND kind = 'dev'").bind(p.memberId).run();
    }
}
export async function permApply(db: D1Database, caller: PermCaller, b: any, say: PermPost, now = Date.now()): Promise<Out> {
    await schema(db);
    if (!(await permDelegates(db)).includes(caller.memberId))
        return bad(403, "你不在代办名单里");
    const rid = int(b?.reqId), aid = int(b?.approvalId);
    if (!rid || !aid)
        return bad(400, "要 reqId + approvalId");
    const req: any = await db.prepare("SELECT * FROM board_perm_req WHERE id = ?").bind(rid).first();
    const audit = (ok: boolean, why: string, before: unknown = null) => db.prepare("INSERT INTO board_admin_audit (at, uid, email, action, target, before_json, after_json) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(now, caller.memberId, String(caller.name || "").slice(0, 40), ok ? "perm_delegate" : "perm_delegate_refused", `perm_req:${rid}`, JSON.stringify(before), JSON.stringify({ action: req?.action, params: req?.params ? JSON.parse(req.params) : null, approvalId: aid, reqMsg: req?.msg_id, why })).run();
    const refuse = async (why: string, status = 400) => { await audit(false, why); return bad(status, why); };
    if (!req || Number(req.caller) !== caller.memberId)
        return refuse("没有这个请求（或不是你发的）", 404);
    if (req.status !== "pending")
        return refuse(`这个请求已经${req.status === "done" ? "办过" : "作废"}了`);
    if (now > Number(req.exp)) {
        await db.prepare("UPDATE board_perm_req SET status = 'expired' WHERE id = ?").bind(rid).run();
        return refuse("请求已过 24 小时，作废了，重新问");
    }
    const used: any = await db.prepare("SELECT id FROM board_perm_req WHERE approval_id = ?").bind(aid).first();
    if (used)
        return refuse("这条同意已经批过别的请求了");
    const why = await permCheckApproval(db, req, aid);
    if (why)
        return refuse(why);
    const pl = await permPlan(db, caller, req.action, JSON.parse(req.params));
    if ("error" in pl)
        return refuse(`现在改不了：${pl.error}`);
    if (pl.summary !== req.summary || JSON.stringify(pl.params) !== req.params)
        return refuse("问完之后情况变了（摘要对不上），重新问一次");
    const claim = await db.prepare("UPDATE board_perm_req SET status = 'done', approval_id = ?, done_at = ? WHERE id = ? AND status = 'pending' AND approval_id IS NULL").bind(aid, now, rid).run().catch(() => null);
    if (!claim || !Number((claim as any).meta?.changes))
        return refuse("这个请求或这条同意刚被用过了");
    await permDo(db, caller, pl.action, pl.params, say, now);
    await audit(true, "ok", { summary: req.summary });
    await say(String(req.channel), `✅ 已按老板 #${aid} 的同意办好（权限请求 #${rid}）：${req.summary}`);
    return { status: 200, body: { ok: true, reqId: rid, done: req.summary } };
}
