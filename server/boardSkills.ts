export const SKILLS_DDL = "CREATE TABLE IF NOT EXISTS board_skills (id TEXT PRIMARY KEY, category TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, meta TEXT NOT NULL, skill_md TEXT, updated_at INTEGER NOT NULL)";
export const SKILLS_MAX = 400;
export const SKILL_MD_MAX = 200 * 1024;
export async function canSyncSkills(home: D1Database, who: {
    kind?: string;
    memberId?: number | null;
}): Promise<boolean> {
    if (who.kind === "boss")
        return true;
    let ids: number[] = [10];
    try {
        const r: any = await home.prepare("SELECT v FROM board_config WHERE k = 'skills_sync_members'").first();
        if (r?.v) {
            const a = JSON.parse(String(r.v));
            if (Array.isArray(a))
                ids = a.map(Number).filter((n) => n > 0);
        }
    }
    catch { }
    return who.memberId != null && ids.includes(Number(who.memberId));
}
const str = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
export type SkillMeta = {
    id: string;
    name: string;
    category: string;
    title_zh: string;
    desc_zh: string;
    when_zh: string;
    source: string;
    license: string;
    customer_ok: boolean;
    note_zh: string;
    path: string;
    files: string[];
};
export function cleanSkill(x: any): {
    meta: SkillMeta;
    md: string | null;
} | null {
    const id = str(x?.id, 100);
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(id))
        return null;
    const files = Array.isArray(x?.files) ? x.files.slice(0, 50).map((f: unknown) => str(f, 300)).filter(Boolean) : [];
    const meta: SkillMeta = {
        id, name: str(x?.name, 120), category: str(x?.category, 60), title_zh: str(x?.title_zh, 120),
        desc_zh: str(x?.desc_zh, 2000), when_zh: str(x?.when_zh, 2000), source: str(x?.source, 300),
        license: str(x?.license, 120), customer_ok: x?.customer_ok === true, note_zh: str(x?.note_zh, 2000),
        path: str(x?.path, 300), files,
    };
    const md = typeof x?.skillMd === "string" ? x.skillMd : null;
    return { meta, md };
}
export async function syncSkills(home: D1Database, list: unknown, now = Date.now()): Promise<{
    ok: true;
    n: number;
} | {
    ok: false;
    error: string;
}> {
    if (!Array.isArray(list))
        return { ok: false, error: "skills 要是数组" };
    if (list.length > SKILLS_MAX)
        return { ok: false, error: `一次最多 ${SKILLS_MAX} 个，这次 ${list.length} 个` };
    const rows: {
        meta: SkillMeta;
        md: string | null;
    }[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < list.length; i++) {
        const r = cleanSkill(list[i]);
        if (!r)
            return { ok: false, error: `第 ${i + 1} 个 id 不合格（只能字母数字和 . _ : -，不超过 100 字）` };
        if (seen.has(r.meta.id))
            return { ok: false, error: `id 重复：${r.meta.id}` };
        if (r.md && new TextEncoder().encode(r.md).length > SKILL_MD_MAX)
            return { ok: false, error: `${r.meta.id} 的 SKILL.md 超过 200KB` };
        seen.add(r.meta.id);
        rows.push(r);
    }
    await home.prepare(SKILLS_DDL).run();
    const ins = home.prepare("INSERT INTO board_skills (id, category, sort, meta, skill_md, updated_at) VALUES (?, ?, ?, ?, ?, ?)");
    await home.batch([
        home.prepare("DELETE FROM board_skills"),
        ...rows.map((r, i) => ins.bind(r.meta.id, r.meta.category, i, JSON.stringify(r.meta), r.md, now)),
    ]);
    return { ok: true, n: rows.length };
}
export async function listSkills(home: D1Database): Promise<{
    skills: (SkillMeta & {
        hasMd: boolean;
    })[];
    updatedAt: number | null;
}> {
    const rs = ((await home.prepare("SELECT meta, skill_md IS NOT NULL AS has_md, updated_at FROM board_skills ORDER BY sort").all().catch(() => ({ results: [] })))?.results || []) as any[];
    let updatedAt: number | null = null;
    const skills = rs.map((r) => { updatedAt = Math.max(updatedAt || 0, Number(r.updated_at) || 0); return { ...JSON.parse(String(r.meta)), hasMd: !!r.has_md }; });
    return { skills, updatedAt };
}
export async function getSkill(home: D1Database, id: string): Promise<(SkillMeta & {
    skillMd: string | null;
}) | null> {
    const r: any = await home.prepare("SELECT meta, skill_md FROM board_skills WHERE id = ?").bind(String(id).slice(0, 100)).first().catch(() => null);
    return r ? { ...JSON.parse(String(r.meta)), skillMd: r.skill_md ?? null } : null;
}
