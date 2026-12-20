import { getCurrentD1 } from "./db";
export const STORAGE_BYTES_KEY = "storage_r2_bytes";
export const STORAGE_RECONCILED_KEY = "storage_r2_reconciled_at";
export const STORAGE_WARNED_KEY = "storage_warned_80";
export const STORAGE_UNCOUNTED_PREFIXES = ["backups/", "prerender/", "t/"];
export function storageCounted(key: string): boolean {
    const k = String(key || "").replace(/^\/+/, "");
    return !!k && !STORAGE_UNCOUNTED_PREFIXES.some((p) => k.startsWith(p));
}
export async function addStorageBytes(delta: number, d1: D1Database | undefined = getCurrentD1()): Promise<void> {
    const n = Math.trunc(Number(delta) || 0);
    if (!n || !d1)
        return;
    await d1.prepare(`INSERT INTO system_settings (setting_key, value, updatedAt) VALUES (?, ?, ?)
     ON CONFLICT(setting_key) DO UPDATE SET value = CAST(MAX(0, CAST(COALESCE(system_settings.value, '0') AS INTEGER) + ?) AS TEXT), updatedAt = excluded.updatedAt`).bind(STORAGE_BYTES_KEY, String(Math.max(0, n)), Date.now(), n).run();
}
export async function storageFileBytes(d1: D1Database | undefined = getCurrentD1()): Promise<number> {
    if (!d1)
        return 0;
    const r: any = await d1.prepare("SELECT value FROM system_settings WHERE setting_key = ?").bind(STORAGE_BYTES_KEY).first().catch(() => null);
    return Math.max(0, Number(r?.value || 0) || 0);
}
export async function storageDbBytes(d1: D1Database | undefined = getCurrentD1()): Promise<number> {
    if (!d1)
        return 0;
    try {
        const r: any = await d1.prepare("SELECT 1 AS x").run();
        return Math.max(0, Number(r?.meta?.size_after || 0) || 0);
    }
    catch {
        return 0;
    }
}
export async function storageUsedBytes(d1: D1Database | undefined = getCurrentD1()): Promise<{
    db: number;
    files: number;
    total: number;
}> {
    const [db, files] = await Promise.all([storageDbBytes(d1), storageFileBytes(d1)]);
    return { db, files, total: db + files };
}
export async function storageCapBytes(fresh = false): Promise<{
    cap: number;
    plan: string;
}> {
    try {
        const { currentTenantPlan } = await import("./planGate");
        const st = await currentTenantPlan(fresh ? { fresh: true } : undefined);
        if (st.kind !== "plan")
            return { cap: 0, plan: "" };
        const { quotaForPlan } = await import("./tenantUsage");
        const mb = Number(quotaForPlan(st.plan).storageMb) || 0;
        return { cap: mb > 0 ? mb * 1024 * 1024 : 0, plan: st.plan };
    }
    catch {
        return { cap: 0, plan: "" };
    }
}
export async function storageRoomError(adding: number): Promise<string | null> {
    try {
        const add = Math.max(0, Number(adding) || 0);
        let { cap, plan } = await storageCapBytes();
        if (!cap)
            return null;
        const used = await storageUsedBytes();
        if (used.total + add <= cap)
            return null;
        ({ cap, plan } = await storageCapBytes(true));
        if (!cap || used.total + add <= cap)
            return null;
        const { msg } = await import("./messages");
        const mb = (b: number) => (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0);
        return msg("quota.storageFull", { used: mb(used.total), cap: mb(cap), adding: mb(add), plan });
    }
    catch {
        return null;
    }
}
export async function assertStorageRoom(adding: number): Promise<void> {
    const m = await storageRoomError(adding);
    if (m) {
        const { TRPCError } = await import("@trpc/server");
        throw new TRPCError({ code: "FORBIDDEN", message: m });
    }
}
export async function noteStoragePut(key: string, size: number, before: number): Promise<void> {
    if (!storageCounted(key))
        return;
    try {
        await addStorageBytes((Number(size) || 0) - (Number(before) || 0));
        await maybeWarnStorage();
    }
    catch (e: any) {
        console.warn("[storageQuota] 记账失败（不影响上传）:", e?.message);
    }
}
export async function noteStorageDelete(sizes: Array<{
    key: string;
    size: number;
}>): Promise<void> {
    const n = sizes.filter((s) => storageCounted(s.key)).reduce((a, s) => a + (Number(s.size) || 0), 0);
    if (!n)
        return;
    try {
        await addStorageBytes(-n);
    }
    catch (e: any) {
        console.warn("[storageQuota] 记账失败（不影响删除）:", e?.message);
    }
}
export async function maybeWarnStorage(): Promise<void> {
    const d1 = getCurrentD1();
    if (!d1)
        return;
    const { cap } = await storageCapBytes();
    if (!cap)
        return;
    const used = await storageUsedBytes(d1);
    const pct = used.total / cap;
    const warned: any = await d1.prepare("SELECT value FROM system_settings WHERE setting_key = ?").bind(STORAGE_WARNED_KEY).first().catch(() => null);
    const set = (v: string) => d1.prepare("INSERT INTO system_settings (setting_key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(setting_key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt").bind(STORAGE_WARNED_KEY, v, Date.now()).run();
    if (pct < 0.7) {
        if (warned?.value === "1")
            await set("0");
        return;
    }
    if (pct < 0.8 || warned?.value === "1")
        return;
    await set("1");
    try {
        const { siteOwnerEmail } = await import("./ownerNotify");
        const { ownerMailLang, L } = await import("./mailI18n");
        const to = await siteOwnerEmail();
        if (!to)
            return;
        const u: any = await d1.prepare("SELECT id FROM users WHERE lower(email) = ? LIMIT 1").bind(to.toLowerCase()).first();
        if (!u?.id)
            return;
        const lang = await ownerMailLang(to);
        const p = Math.round(pct * 100);
        const { notifyUser } = await import("./notifications");
        await notifyUser({
            userId: Number(u.id), type: "system", priority: "normal", groupKey: "storage_80",
            title: L(lang, { zh: `存储空间已用 ${p}%`, en: `Storage ${p}% used`, es: `Almacenamiento al ${p}%`, vi: `Đã dùng ${p}% dung lượng lưu trữ`, ko: `저장 공간 ${p}% 사용`, ja: `ストレージを ${p}% 使用中` }),
            body: L(lang, {
                zh: "满了之后新文件传不上去（已有的文件不受影响）。可以删掉不用的文件，或者升级套餐。",
                en: "Once it's full, new files can't be uploaded (existing files stay as they are). Delete files you don't need, or upgrade your plan.",
                es: "Cuando se llene no podrás subir archivos nuevos (los que ya tienes no se tocan). Borra los que no necesites o mejora tu plan.",
                vi: "Khi đầy sẽ không tải được tệp mới (tệp hiện có không bị ảnh hưởng). Hãy xóa tệp không dùng hoặc nâng cấp gói.",
                ko: "가득 차면 새 파일을 올릴 수 없습니다(기존 파일은 그대로). 필요 없는 파일을 지우거나 요금제를 올리세요.",
                ja: "いっぱいになると新しいファイルをアップロードできません（既存のファイルはそのまま）。不要なファイルを削除するか、プランをアップグレードしてください。",
            }),
            actionUrl: "/admin?tab=siteDomains#sec=usage",
        });
    }
    catch (e: any) {
        console.warn("[storageQuota] 80% 提示没写进去:", e?.message);
    }
}
export async function reconcileStorageBytes(bucket: R2Bucket, d1: D1Database | undefined = getCurrentD1()): Promise<{
    bytes: number;
    objects: number;
}> {
    if (!d1)
        return { bytes: 0, objects: 0 };
    let cursor: string | undefined, bytes = 0, objects = 0, pages = 0;
    do {
        const r: any = await (bucket as any).list({ limit: 1000, ...(cursor ? { cursor } : {}) });
        for (const o of r?.objects || []) {
            if (storageCounted(o.key)) {
                bytes += Number(o.size || 0);
                objects++;
            }
        }
        cursor = r?.truncated ? r.cursor : undefined;
        pages++;
    } while (cursor && pages < 200);
    const now = Date.now();
    await d1.batch([
        d1.prepare("INSERT INTO system_settings (setting_key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(setting_key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt").bind(STORAGE_BYTES_KEY, String(bytes), now),
        d1.prepare("INSERT INTO system_settings (setting_key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(setting_key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt").bind(STORAGE_RECONCILED_KEY, String(now), now),
    ]);
    return { bytes, objects };
}
