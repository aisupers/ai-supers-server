export const PROG_REVIEW_DAYS = 7;
export const PROG_DONE_DAYS = 30;
export const PROG_NOTE_MAX = 500;
export type ProgGroup = "review" | "doing" | "done";
const DISPATCH_RE = /^【派·([^#】]{1,40})#(\d{1,9})】\s*/;
export function parseDispatch(text: unknown): {
    from: string;
    ref: number;
    title: string;
} | null {
    const s = String(text ?? "");
    const m = DISPATCH_RE.exec(s);
    if (!m)
        return null;
    return { from: m[1].trim(), ref: Number(m[2]), title: s.slice(m[0].length).trim() };
}
let schemaDone = new WeakSet<object>();
export async function progressSchema(db: D1Database): Promise<void> {
    if (schemaDone.has(db as object))
        return;
    schemaDone.add(db as object);
    for (const col of ["review_state TEXT", "reviewed_by INTEGER", "reviewed_at INTEGER", "review_note TEXT", "review_reply INTEGER"]) {
        await db.prepare(`ALTER TABLE board_todos ADD COLUMN ${col}`).run().catch(() => { });
    }
}
export function progGroupOf(t: {
    status: string;
    review_state?: string | null;
    done_at?: number | null;
}, now = Date.now()): ProgGroup | null {
    if (t.status !== "done")
        return "doing";
    if (t.review_state === "ok")
        return Number(t.done_at || 0) > now - PROG_DONE_DAYS * 86400e3 ? "done" : null;
    return Number(t.done_at || 0) > now - PROG_REVIEW_DAYS * 86400e3 ? "review" : null;
}
export function progStep(t: {
    status: string;
    review_state?: string | null;
}): {
    step: number;
    label: "doing" | "blocked" | "todo" | "review" | "done";
} {
    if (t.status === "done")
        return t.review_state === "ok" ? { step: 6, label: "done" } : { step: 5, label: "review" };
    if (t.status === "blocked")
        return { step: 3, label: "blocked" };
    if (t.status === "doing")
        return { step: 3, label: "doing" };
    return { step: 2, label: "todo" };
}
export type ProgWho = {
    memberId?: number | null;
    kind?: string;
    ws?: number | null;
};
export function progReviewers(cfg: unknown, _ws?: number | null): number[] {
    return String(cfg ?? "").split(/[\s,]+/).map((x) => Math.floor(Number(x))).filter((n) => n > 0);
}
export function canReview(who: ProgWho, todo: {
    member_id: number;
}, src: {
    member_id?: number | null;
} | null, reviewers: number[]): boolean {
    const me = Number(who.memberId);
    if (!(me > 0) || me === Number(todo.member_id))
        return false;
    if (who.kind === "boss")
        return true;
    if (reviewers.includes(me))
        return true;
    return !!src && Number(src.member_id) === me;
}
export type ProgCard = {
    id: number;
    member: number;
    title: string;
    from: string;
    ref: number;
    channel: string | null;
    group: ProgGroup;
    status: string;
    step: number;
    label: string;
    note: string | null;
    prog: string | null;
    eta: string | null;
    dispatchedAt: number | null;
    createdAt: number;
    doneAt: number | null;
    reviewedAt: number | null;
    reviewNote: string | null;
    reviewState: string | null;
    canReview: boolean;
};
export function progressBoard(rows: any[], srcs: Map<number, {
    channel: string;
    member_id: number | null;
    created_at: number;
}>, who: ProgWho, reviewers: number[], o: {
    project?: string | null;
} = {}, now = Date.now()) {
    const out: Record<ProgGroup, ProgCard[]> = { review: [], doing: [], done: [] };
    const projects = new Map<string, number>();
    for (const r of rows) {
        const d = parseDispatch(r.text);
        if (!d)
            continue;
        const grp = progGroupOf(r, now);
        if (!grp)
            continue;
        const src = srcs.get(d.ref) || null;
        const ch = src?.channel || null;
        if (ch)
            projects.set(ch, (projects.get(ch) || 0) + 1);
        if (o.project && ch !== o.project)
            continue;
        const st = progStep(r);
        out[grp].push({
            id: Number(r.id), member: Number(r.member_id), title: d.title, from: d.from, ref: d.ref, channel: ch, group: grp,
            status: String(r.status), step: st.step, label: st.label, note: r.note ?? null, prog: r.step ?? null, eta: r.eta ?? null,
            dispatchedAt: src ? Number(src.created_at) : null, createdAt: Number(r.created_at), doneAt: r.done_at == null ? null : Number(r.done_at),
            reviewedAt: r.reviewed_at == null ? null : Number(r.reviewed_at), reviewNote: r.review_note ?? null, reviewState: r.review_state ?? null,
            canReview: grp === "review" && canReview(who, r, src, reviewers),
        });
    }
    out.review.sort((a, b) => Number(a.doneAt) - Number(b.doneAt));
    out.doing.sort((a, b) => (a.label === "blocked" ? 0 : 1) - (b.label === "blocked" ? 0 : 1) || b.createdAt - a.createdAt);
    out.done.sort((a, b) => Number(b.reviewedAt) - Number(a.reviewedAt));
    return { ...out, projects: [...projects.entries()].map(([channel, n]) => ({ channel, n })).sort((a, b) => b.n - a.n) };
}
export async function progressReview(db: D1Database, id: number, action: string, noteIn: unknown, by: number, replyId: number | null, now = Date.now()): Promise<{
    ok: true;
    state: "ok" | "rejected";
} | {
    ok: false;
    error: string;
    status: number;
}> {
    const note = String(noteIn ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, PROG_NOTE_MAX);
    if (action !== "ok" && action !== "reject")
        return { ok: false, error: "bad_action", status: 400 };
    if (action === "reject" && !note)
        return { ok: false, error: "need_note", status: 400 };
    const sql = action === "ok"
        ? "UPDATE board_todos SET review_state = 'ok', reviewed_by = ?, reviewed_at = ?, review_note = ?, review_reply = ?, updated_at = ? WHERE id = ? AND status = 'done' AND (review_state IS NULL OR review_state = 'rejected')"
        : "UPDATE board_todos SET review_state = 'rejected', reviewed_by = ?, reviewed_at = ?, review_note = ?, review_reply = ?, updated_at = ?, status = 'doing', done_at = NULL WHERE id = ? AND status = 'done' AND (review_state IS NULL OR review_state = 'rejected')";
    const r = await db.prepare(sql).bind(by, now, note || null, replyId, now, id).run();
    if (!Number(r.meta?.changes || 0))
        return { ok: false, error: "not_waiting", status: 409 };
    return { ok: true, state: action === "ok" ? "ok" : "rejected" };
}
export const TRAIL_SCAN = 1500;
const HASH_RE = /(?<![0-9a-fA-F])[0-9a-f]{9,40}(?![0-9a-fA-F])/g;
export type TrailMsg = {
    id: number;
    channel: string;
    member_id: number | null;
    author?: string | null;
    content: string;
    attachments?: string | null;
    created_at: number;
};
export type TrailStep = {
    key: "dispatch" | "pickup" | "handback" | "check" | "review" | "release";
    at: number | null;
    by: string | null;
    msg: number | null;
    text: string | null;
};
export function trailHashes(texts: Array<string | null | undefined>): string[] {
    const out = new Set<string>();
    for (const t of texts)
        for (const m of String(t || "").match(HASH_RE) || [])
            if (/[a-f]/.test(m) && /\d/.test(m))
                out.add(m.slice(0, 9));
    return [...out];
}
export const hasRef = (c: string, ref: number) => new RegExp("#" + ref + "(?![0-9])").test(c);
export function hasHash(c: string, hashes: string[]): boolean {
    if (!hashes.length)
        return false;
    for (const tok of c.match(/(?<![0-9a-fA-F])[0-9a-f]{7,40}(?![0-9a-fA-F])/g) || [])
        if (hashes.some((h) => tok.startsWith(h) || h.startsWith(tok)))
            return true;
    return false;
}
const mentions = (c: string, ref: number, hashes: string[]) => hasRef(c, ref) || hasHash(c, hashes);
export function progressTrail(o: {
    ref: number;
    srcCh: string | null;
    src: TrailMsg | null;
    todo: {
        member_id: number;
        note?: string | null;
        created_at: number;
        done_at?: number | null;
        review_state?: string | null;
        reviewed_at?: number | null;
    };
    memberName: (id: number | null | undefined) => string;
    msgs: TrailMsg[];
}) {
    const { ref, todo } = o;
    const mine = o.msgs.filter((m) => m.channel === o.srcCh && Number(m.member_id) === Number(todo.member_id) && m.id > ref && hasRef(m.content, ref));
    const back = mine.find((m) => /(做完|做好|改好|修好|完成|已交|交付|已上线)/.test(m.content)) || mine[mine.length - 1] || null;
    const hashes = trailHashes([todo.note, ...mine.map((m) => m.content)]);
    const after = (t: number) => o.msgs.filter((m) => m.created_at >= t && Number(m.member_id) !== Number(todo.member_id) && mentions(m.content, ref, hashes));
    const t0 = back ? back.created_at : Number(todo.done_at || 0);
    const check = t0 ? after(t0).find((m) => /(\*\*过\*\*|审过|复审.{0,6}过|：过|过，可以发|✅ 通过  )/.test(m.content)) || null : null;
    const release = t0 ? after(t0).find((m) => /(已上线|已发布|已发版|发版完成|已发 )/.test(m.content)) || null : null;
    const step = (key: TrailStep["key"], m: TrailMsg | null, at?: number | null, text?: string | null, by?: string | null): TrailStep => ({ key, at: m ? Number(m.created_at) : at ?? null, by: m ? (m.member_id != null ? o.memberName(m.member_id) : m.author || null) : by ?? null, msg: m ? m.id : null, text: m ? m.content.slice(0, 200) : text ?? null });
    const steps: TrailStep[] = [
        step("dispatch", o.src),
        step("pickup", null, todo.created_at, null, o.memberName(todo.member_id)),
        step("handback", back, todo.done_at ?? null, todo.note ?? null, todo.done_at ? o.memberName(todo.member_id) : null),
        step("check", check),
        step("review", null, todo.review_state === "ok" ? todo.reviewed_at ?? null : null, null, null),
        step("release", release),
    ];
    const products: Array<{
        key: string;
        name: string;
        type: string;
        size: number;
        msg: number;
    }> = [];
    for (const m of mine) {
        let a: any[] = [];
        try {
            a = JSON.parse(String(m.attachments || "[]"));
        }
        catch { }
        for (const x of Array.isArray(a) ? a : [])
            if (x && x.key)
                products.push({ key: String(x.key), name: String(x.name || ""), type: String(x.type || ""), size: Number(x.size || 0), msg: m.id });
    }
    return { steps, products: products.slice(0, 30), handback: mine.slice(0, 5).map((m) => ({ id: m.id, at: Number(m.created_at), text: m.content.slice(0, 4000) })), hashes };
}
