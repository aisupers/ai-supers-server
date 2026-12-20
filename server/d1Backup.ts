import { getBrandConfig } from "./brandConfig";
import { getDb } from "./db";
import { getStorage } from "../worker/env";
function sqlEscape(value: unknown): string {
    if (value === null || value === undefined)
        return "NULL";
    if (typeof value === "number")
        return String(value);
    if (typeof value === "boolean")
        return value ? "1" : "0";
    if (value instanceof ArrayBuffer || ArrayBuffer.isView(value) || (Array.isArray(value) && value.every((b) => Number.isInteger(b) && b >= 0 && b <= 255))) {
        const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : ArrayBuffer.isView(value) ? new Uint8Array((value as ArrayBufferView).buffer, (value as ArrayBufferView).byteOffset, (value as ArrayBufferView).byteLength) : Uint8Array.from(value as number[]);
        return `X'${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}'`;
    }
    const s = String(value).replace(/'/g, "''");
    return `'${s}'`;
}
async function listUserTables(d1: D1Database): Promise<string[]> {
    const result = await d1.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' ORDER BY name").all<{
        name: string;
    }>();
    return (result.results || []).map(r => r.name);
}
const ALWAYS_SCHEMA_ONLY = new Set<string>(["market_data", "cron_run_logs"]);
type ExportSink = {
    out: (s: string) => Promise<void>;
    fp: (s: string) => Promise<void>;
};
const EXPORT_PAGE_ROWS = 2000;
const INSERT_BATCH = 500;
async function exportTable(d1: D1Database, tableName: string, sink: ExportSink): Promise<{
    schemaOnly: boolean;
    rows: number;
}> {
    const { VOLATILE_TABLES, VOLATILE_SETTING_KEYS } = await import("./d1BackupPolicy");
    const createStmt = await d1.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name = ?`).bind(tableName).first<{
        sql: string;
    }>();
    const cnt = await d1.prepare(`SELECT COUNT(*) AS c FROM "${tableName}"`).first<{
        c: number;
    }>();
    const rowCount = cnt?.c ?? 0;
    const schemaOnly = ALWAYS_SCHEMA_ONLY.has(tableName);
    const volatile = VOLATILE_TABLES.has(tableName);
    let out = `\n-- ============================================================\n`;
    out += `-- Table: ${tableName} (${rowCount} rows${schemaOnly ? " · SCHEMA ONLY，数据未备份，可再生 / 不备" : ""})\n`;
    out += `-- ============================================================\n`;
    out += `DROP TABLE IF EXISTS "${tableName}";\n`;
    if (createStmt?.sql)
        out += createStmt.sql + ";\n";
    if (!volatile)
        await sink.fp(`\u0000T ${tableName}\n${createStmt?.sql || ""}\n`);
    if (schemaOnly) {
        out += `-- ⚠️ 跳过 ${rowCount} 行数据（可再生 / 不备，仅备份结构）。\n`;
        await sink.out(out);
        return { schemaOnly: true, rows: rowCount };
    }
    await sink.out(out);
    const RID = "__bk_rowid";
    let columns: string[] | null = null;
    let last: unknown = null;
    for (let first = true;; first = false) {
        let data: Record<string, unknown>[];
        let paged = true;
        try {
            const q = `SELECT rowid AS "${RID}", * FROM "${tableName}"${first ? "" : ` WHERE rowid > ?`} ORDER BY rowid LIMIT ${EXPORT_PAGE_ROWS}`;
            data = ((first ? await d1.prepare(q).all<Record<string, unknown>>() : await d1.prepare(q).bind(last).all<Record<string, unknown>>()).results) || [];
        }
        catch (e) {
            if (!first)
                throw e;
            paged = false;
            data = (await d1.prepare(`SELECT * FROM "${tableName}"`).all<Record<string, unknown>>()).results || [];
        }
        if (data.length === 0)
            break;
        if (!columns)
            columns = Object.keys(data[0]).filter((c) => c !== RID);
        const colList = columns.map(c => `"${c}"`).join(", ");
        for (let i = 0; i < data.length; i += INSERT_BATCH) {
            const tuples = data.slice(i, i + INSERT_BATCH).map(row => `(${columns!.map(c => sqlEscape(row[c])).join(", ")})`);
            await sink.out(`INSERT INTO "${tableName}" (${colList}) VALUES\n  ${tuples.join(",\n  ")};\n`);
            if (volatile)
                continue;
            for (const t of tuples) {
                if (tableName === "sqlite_sequence" && [...VOLATILE_TABLES].some((v) => t.includes(`'${v}'`)))
                    continue;
                if (tableName === "system_settings" && VOLATILE_SETTING_KEYS.some((k) => t.includes(`'${k}'`)))
                    continue;
                await sink.fp(t + "\n");
            }
        }
        if (!paged || data.length < EXPORT_PAGE_ROWS)
            break;
        last = data[data.length - 1][RID];
    }
    return { schemaOnly: false, rows: rowCount };
}
function streamPacker() {
    const cs = new CompressionStream("gzip");
    const writer = cs.writable.getWriter();
    const gzDone = new Response(cs.readable).arrayBuffer();
    const enc = new TextEncoder();
    let buf: string[] = [], bufLen = 0, sizeBytes = 0;
    let fpBuf: string[] = [], fpLen = 0;
    const digests: Uint8Array[] = [];
    const flushOut = async () => {
        if (!buf.length)
            return;
        const b = enc.encode(buf.join(""));
        buf = [];
        bufLen = 0;
        sizeBytes += b.length;
        await writer.write(b);
    };
    const flushFp = async () => {
        if (!fpBuf.length)
            return;
        const d = await crypto.subtle.digest("SHA-256", enc.encode(fpBuf.join("")));
        fpBuf = [];
        fpLen = 0;
        digests.push(new Uint8Array(d));
    };
    const sink: ExportSink = {
        out: async (s) => { buf.push(s); bufLen += s.length; if (bufLen >= 256 * 1024)
            await flushOut(); },
        fp: async (s) => { fpBuf.push(s); fpLen += s.length; if (fpLen >= 1024 * 1024)
            await flushFp(); },
    };
    return {
        sink,
        async finish(): Promise<{
            gz: Uint8Array;
            sizeBytes: number;
            fp: string;
        }> {
            await flushOut();
            await flushFp();
            await writer.close();
            const gz = new Uint8Array(await gzDone);
            const all = new Uint8Array(digests.length * 32);
            digests.forEach((d, i) => all.set(d, i * 32));
            const fp = "v2:" + [...new Uint8Array(await crypto.subtle.digest("SHA-256", all))].map((b) => b.toString(16).padStart(2, "0")).join("");
            return { gz, sizeBytes, fp };
        },
        abort(e: unknown) { writer.abort(e).catch(() => { }); gzDone.catch(() => { }); },
    };
}
async function gzipString(input: string): Promise<Uint8Array> {
    const stream = new Blob([input]).stream().pipeThrough(new CompressionStream("gzip"));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
}
export async function encryptWithKey(plaintext: Uint8Array, hexKey: string): Promise<Uint8Array> {
    if (!hexKey || hexKey.length !== 64) {
        throw new Error("D1_BACKUP_ENCRYPTION_KEY 必须是 64 位 hex（32 字节）");
    }
    const keyBytes = new Uint8Array(32);
    for (let i = 0; i < 32; i++)
        keyBytes[i] = parseInt(hexKey.substr(i * 2, 2), 16);
    const cryptoKey = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, cryptoKey, plaintext as BufferSource);
    const result = new Uint8Array(12 + ciphertext.byteLength);
    result.set(iv, 0);
    result.set(new Uint8Array(ciphertext), 12);
    return result;
}
export async function decryptWithKey(blob: Uint8Array, hexKey: string): Promise<Uint8Array> {
    if (!hexKey || hexKey.length !== 64)
        throw new Error("D1_BACKUP_ENCRYPTION_KEY 必须是 64 位 hex（32 字节）");
    const keyBytes = new Uint8Array(32);
    for (let i = 0; i < 32; i++)
        keyBytes[i] = parseInt(hexKey.substr(i * 2, 2), 16);
    const cryptoKey = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["decrypt"]);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: blob.slice(0, 12) as BufferSource }, cryptoKey, blob.slice(12) as BufferSource);
    return new Uint8Array(pt);
}
export async function openBackupText(r2: R2Bucket, key: string, encryptionKey?: string): Promise<ReadableStream<string>> {
    const o: any = await r2.get(key);
    if (!o)
        throw new Error(`备份文件不见了：${key}`);
    let gz = new Uint8Array(await o.arrayBuffer());
    if (key.endsWith(".enc"))
        gz = await decryptWithKey(gz, encryptionKey || "");
    return new Blob([gz as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip")).pipeThrough(new TextDecoderStream());
}
export async function sealBytes(text: string, encryptionKey?: string): Promise<Uint8Array> {
    const gz = await gzipString(text);
    return encryptionKey ? await encryptWithKey(gz, encryptionKey) : gz;
}
export async function openBytes(blob: Uint8Array, encryptionKey?: string): Promise<string> {
    let gz = blob;
    if (encryptionKey) {
        try {
            gz = await decryptWithKey(blob, encryptionKey);
        }
        catch (e) {
            if (!(blob[0] === 0x1f && blob[1] === 0x8b))
                throw e;
        }
    }
    return await new Response(new Blob([gz as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}
export async function runD1Backup(d1: D1Database, r2: R2Bucket, encryptionKey?: string, opts?: {
    keyPrefix?: string;
    keyName?: string;
    skipCleanup?: boolean;
    label?: string;
    exportVia?: {
        accountId: string;
        apiToken: string;
        databaseId: string;
    };
}): Promise<{
    key: string;
    sizeBytes: number;
    compressedBytes: number;
    encryptedBytes: number;
    tables: number;
    durationMs: number;
    encrypted: boolean;
    skippedSameAs?: string;
    cleanup?: CleanupResult;
    schemaOnly?: Array<{
        table: string;
        rows: number;
    }>;
}> {
    const start = Date.now();
    if (opts?.exportVia) {
        const res = await exportViaApi(opts.exportVia);
        const head = `-- ${(await getBrandConfig()).brandName} D1 Backup（D1 导出接口）\n-- Generated at: ${new Date().toISOString()}\n-- Database: ${opts?.label || opts.exportVia.databaseId}\n\n`;
        const pk = streamPacker();
        let tableCount = 0;
        try {
            await pk.sink.out(head);
            const { fingerprintLineFilter } = await import("./d1BackupPolicy");
            const f = fingerprintLineFilter((l) => pk.sink.fp(l + "\n"));
            const onLine = async (line: string) => { if (line.startsWith("CREATE TABLE "))
                tableCount++; await f.push(line); };
            const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
            let rest = "";
            for (;;) {
                const { done, value } = await reader.read();
                if (done)
                    break;
                await pk.sink.out(value);
                rest += value;
                let from = 0, nl: number;
                while ((nl = rest.indexOf("\n", from)) >= 0) {
                    await onLine(rest.slice(from, nl));
                    from = nl + 1;
                }
                rest = rest.slice(from);
            }
            if (rest)
                await onLine(rest);
            f.end();
            if (!tableCount)
                throw new Error("导出文件里没有任何表（判成失败，别把空文件当成备份成功）");
        }
        catch (e) {
            pk.abort(e);
            throw e;
        }
        return await packAndStore(r2, await pk.finish(), tableCount, start, encryptionKey, opts);
    }
    const tables = await listUserTables(d1);
    const pk = streamPacker();
    const schemaOnly: Array<{
        table: string;
        rows: number;
    }> = [];
    try {
        let head = `-- ${(await getBrandConfig()).brandName} D1 Backup\n`;
        head += `-- Generated at: ${new Date().toISOString()}\n`;
        head += `-- Tables: ${tables.length}\n`;
        head += `-- Database: ${opts?.label || "tst-db"}\n\n`;
        head += `PRAGMA foreign_keys=OFF;\n`;
        head += `BEGIN TRANSACTION;\n`;
        await pk.sink.out(head);
        for (const table of tables) {
            try {
                const t = await exportTable(d1, table, pk.sink);
                if (t.schemaOnly)
                    schemaOnly.push({ table, rows: t.rows });
            }
            catch (e: any) {
                await pk.sink.out(`-- ⚠️ Failed to export table ${table}: ${e?.message}\n`);
                await pk.sink.fp(`\u0000F ${table}\n`);
                console.error(`[d1Backup] export ${table} failed:`, e);
            }
        }
        await pk.sink.out(`\nCOMMIT;\nPRAGMA foreign_keys=ON;\n`);
    }
    catch (e) {
        pk.abort(e);
        throw e;
    }
    return { ...(await packAndStore(r2, await pk.finish(), tables.length, start, encryptionKey, opts)), schemaOnly };
}
async function exportViaApi(v: {
    accountId: string;
    apiToken: string;
    databaseId: string;
}): Promise<Response> {
    const url = `https://api.cloudflare.com/client/v4/accounts/${v.accountId}/d1/database/${v.databaseId}/export`;
    let bookmark: string | undefined;
    for (let i = 0; i < 30; i++) {
        const r: any = await fetch(url, {
            method: "POST",
            headers: { authorization: `Bearer ${v.apiToken}`, "content-type": "application/json" },
            body: JSON.stringify({ output_format: "polling", ...(bookmark ? { current_bookmark: bookmark } : {}) }),
        }).then((x) => x.json());
        if (!r?.success)
            throw new Error(`D1 导出失败：${JSON.stringify(r?.errors || r).slice(0, 200)}`);
        bookmark = r.result?.at_bookmark;
        if (r.result?.status === "complete") {
            const signed = r.result?.result?.signed_url;
            if (!signed)
                throw new Error("D1 导出完成但没给下载地址");
            const res = await fetch(signed);
            if (!res.ok)
                throw new Error(`下载导出文件失败：HTTP ${res.status}`);
            if (!res.body)
                throw new Error("下载导出文件失败：没有内容");
            return res;
        }
        if (r.result?.status === "error")
            throw new Error(`D1 导出出错：${r.result?.error || ""}`);
        await new Promise((x) => setTimeout(x, 1000));
    }
    throw new Error("D1 导出 30 秒内没完成");
}
async function packAndStore(r2: R2Bucket, body: string | {
    gz: Uint8Array;
    sizeBytes: number;
    fp: string;
}, tableCount: number, start: number, encryptionKey: string | undefined, opts: {
    keyPrefix?: string;
    keyName?: string;
    skipCleanup?: boolean;
} | undefined): Promise<{
    key: string;
    sizeBytes: number;
    compressedBytes: number;
    encryptedBytes: number;
    tables: number;
    durationMs: number;
    encrypted: boolean;
    skippedSameAs?: string;
    cleanup?: CleanupResult;
}> {
    const tables = { length: tableCount };
    const daily = !opts?.keyPrefix && !opts?.keyName && !opts?.skipCleanup;
    const { backupFingerprint, dailySnapshots, shouldSkip } = await import("./d1BackupPolicy");
    const fp = !daily ? "" : typeof body === "string" ? await backupFingerprint(body) : body.fp;
    const sizeBytes = typeof body === "string" ? new TextEncoder().encode(body).length : body.sizeBytes;
    let snaps: Awaited<ReturnType<typeof dailySnapshots>> = [];
    if (daily) {
        const { r2ListAll } = await import("./r2ListAll");
        snaps = dailySnapshots((await r2ListAll(r2, { prefix: "backups/d1/", include: ["customMetadata"] } as any)).objects as any);
        const same = shouldSkip(snaps[0], fp, new Date());
        if (same) {
            const cleanup = await cleanupByPlan(r2, snaps);
            return { key: same.key, sizeBytes, compressedBytes: 0, encryptedBytes: 0, tables: tables.length,
                durationMs: Date.now() - start, encrypted: !!encryptionKey, skippedSameAs: same.date, cleanup };
        }
    }
    const gz = typeof body === "string" ? await gzipString(body) : body.gz;
    let finalBytes: Uint8Array = gz;
    let encrypted = false;
    if (encryptionKey) {
        finalBytes = await encryptWithKey(gz, encryptionKey);
        encrypted = true;
    }
    const now = new Date();
    const yyyy = now.getUTCFullYear();
    const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(now.getUTCDate()).padStart(2, "0");
    const ext = encrypted ? ".sql.gz.enc" : ".sql.gz";
    const prefix = opts?.keyPrefix || "backups/d1/";
    const name = opts?.keyName || `${yyyy}-${mm}-${dd}`;
    const key = `${prefix}${name}${ext}`;
    await r2.put(key, finalBytes, {
        httpMetadata: {
            contentType: encrypted ? "application/octet-stream" : "application/gzip",
            ...(encrypted ? {} : { contentEncoding: "gzip" }),
        },
        customMetadata: {
            tables: String(tables.length),
            uncompressed_bytes: String(sizeBytes),
            compressed_bytes: String(gz.length),
            encrypted: encrypted ? "1" : "0",
            cipher: encrypted ? "AES-256-GCM" : "none",
            generated_at: now.toISOString(),
            ...(fp ? { fp } : {}),
        },
    });
    let cleanup: CleanupResult | undefined;
    if (daily) {
        const fresh = { key, date: name, fp };
        cleanup = await cleanupByPlan(r2, [fresh, ...snaps.filter((x) => x.key !== key)]);
    }
    return {
        key,
        sizeBytes,
        compressedBytes: gz.length,
        encryptedBytes: finalBytes.length,
        tables: tables.length,
        durationMs: Date.now() - start,
        encrypted,
        cleanup,
    };
}
export type CleanupResult = {
    deleted: number;
    kept: number;
    oldest?: string;
    newest?: string;
    halted?: string;
    skipped?: string;
};
async function backupPlan(): Promise<{
    kind: "plan";
    plan: string;
} | {
    kind: "single";
} | {
    kind: "unknown";
}> {
    const { getCurrentTenantId } = await import("./db");
    const tid = getCurrentTenantId();
    if (!tid)
        return { kind: "single" };
    const { storagePrefix } = await import("./storageScope");
    if (storagePrefix() === "")
        return { kind: "plan", plan: "internal" };
    try {
        const { getPlatformControlDb } = await import("./platformContext");
        const ctl = getPlatformControlDb();
        if (!ctl)
            return { kind: "unknown" };
        const row: any = await ctl.prepare("SELECT plan FROM tenants WHERE id = ? LIMIT 1").bind(tid).first();
        if (!row)
            return { kind: "unknown" };
        return { kind: "plan", plan: String(row.plan || "free") };
    }
    catch {
        return { kind: "unknown" };
    }
}
async function cleanupByPlan(r2: R2Bucket, snaps: import("./d1BackupPolicy").DailySnapshot[]): Promise<CleanupResult> {
    try {
        const { retentionFor, planCleanup } = await import("./d1BackupPolicy");
        const plan = await backupPlan();
        if (plan.kind === "single") {
            const { getSettings } = await import("./db");
            const retentionDays = parseInt((await getSettings()).d1_backup_retention_days || "0");
            if (retentionDays > 0) {
                const r0 = await cleanupOldBackups(r2, retentionDays);
                return { deleted: r0.deleted, kept: snaps.length - r0.deleted };
            }
            return { deleted: 0, kept: snaps.length, skipped: "单租户没设保留天数，永久保留" };
        }
        const policy = retentionFor(plan);
        if (!policy)
            return { deleted: 0, kept: snaps.length, skipped: plan.kind === "unknown" ? "查不到档位，一份不删" : `认不出档位 ${(plan as any).plan}，一份不删` };
        const r = planCleanup(snaps, policy, new Date());
        const { getCurrentTenantId } = await import("./db");
        const site = getCurrentTenantId() || "platform";
        if (r.halted) {
            console.error(`[d1Backup] ${site} 清理停手：${r.halted}`);
            try {
                const { secEvent } = await import("./securityEvents");
                await secEvent({ kind: "backup_cleanup_halt", severityHint: "p1", actorType: "platform", tenantId: site, target: `${site}:backup_cleanup_halt`,
                    detail: { why: r.halted, count: snaps.length } } as any);
            }
            catch { }
            return { deleted: 0, kept: r.kept, halted: r.halted };
        }
        for (const d of r.del)
            await r2.delete(d.key);
        const dates = r.del.map((d) => d.date).sort();
        if (r.del.length)
            console.log(`[d1Backup] ${site} 按档位清理：删 ${r.del.length} 份（${dates[0]} ~ ${dates[dates.length - 1]}），留 ${r.kept} 份`);
        return { deleted: r.del.length, kept: r.kept, oldest: dates[0], newest: dates[dates.length - 1] };
    }
    catch (e: any) {
        return { deleted: 0, kept: snaps.length, skipped: `清理出错，一份没删：${String(e?.message || e).slice(0, 120)}` };
    }
}
export function backupResultNote(r: {
    skippedSameAs?: string;
    cleanup?: CleanupResult;
    schemaOnly?: Array<{
        table: string;
        rows: number;
    }>;
}): string {
    const parts: string[] = [];
    if (r.schemaOnly?.length)
        parts.push(`只备结构没备数据：${r.schemaOnly.map((x) => `${x.table}(${x.rows} 行)`).join("、")}`);
    if (r.skippedSameAs)
        parts.push(`数据没变，沿用 ${r.skippedSameAs} 那份`);
    const c = r.cleanup;
    if (c?.halted)
        parts.push(`⚠️ 清理${c.halted}`);
    else if (c?.deleted)
        parts.push(`清理删 ${c.deleted} 份（${c.oldest} ~ ${c.newest}），留 ${c.kept} 份`);
    else if (c?.skipped)
        parts.push(c.skipped);
    return parts.join(" · ");
}
async function cleanupOldBackups(r2: R2Bucket, retentionDays: number): Promise<{
    deleted: number;
}> {
    const { r2ListAll } = await import("./r2ListAll");
    const list = await r2ListAll(r2, { prefix: "backups/d1/", limit: 1000 });
    const today = new Date();
    let deleted = 0;
    for (const obj of list.objects) {
        const match = obj.key.match(/backups\/d1\/(\d{4})-(\d{2})-(\d{2})\.sql\.gz/);
        if (!match)
            continue;
        const [, yyyy, mm, dd] = match;
        const objDate = new Date(`${yyyy}-${mm}-${dd}T00:00:00Z`);
        const ageDays = (today.getTime() - objDate.getTime()) / 86400000;
        const isFirstOfMonth = dd === "01";
        let keep = true;
        if (ageDays > retentionDays) {
            keep = isFirstOfMonth;
        }
        if (!keep) {
            await r2.delete(obj.key);
            deleted++;
        }
    }
    return { deleted };
}
export async function listBackups(r2: R2Bucket): Promise<Array<{
    key: string;
    date: string;
    size: number;
    uncompressedSize: number;
    tables: number;
    uploaded: string;
}>> {
    const { r2ListAll } = await import("./r2ListAll");
    const list = await r2ListAll(r2, { prefix: "backups/d1/", include: ["customMetadata", "httpMetadata"] });
    const items = list.objects
        .filter(o => o.key.endsWith(".sql.gz") || o.key.endsWith(".sql.gz.enc"))
        .map(o => {
        const match = o.key.match(/backups\/d1\/(\d{4}-\d{2}-\d{2})\.sql\.gz(\.enc)?/);
        return {
            key: o.key,
            date: match?.[1] || "",
            size: o.size,
            uncompressedSize: parseInt(o.customMetadata?.uncompressed_bytes || "0"),
            tables: parseInt(o.customMetadata?.tables || "0"),
            encrypted: o.customMetadata?.encrypted === "1",
            cipher: o.customMetadata?.cipher || "none",
            uploaded: (o.uploaded || o.customMetadata?.generated_at || "").toString(),
        };
    })
        .sort((a, b) => b.date.localeCompare(a.date));
    return items;
}
