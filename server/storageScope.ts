import { getCurrentTenantId } from "./db";
let legacyBareTenants = new Set<string>(["platform"]);
export function setLegacyBareStorageTenants(ids: string[]) {
    legacyBareTenants = new Set(ids.map((s) => s.trim()).filter(Boolean));
}
export function storagePrefix(): string {
    const t = getCurrentTenantId();
    if (!t || legacyBareTenants.has(t))
        return "";
    return `t/${t}/`;
}
const strip = (key: string, p: string) => (p && key.startsWith(p) ? key.slice(p.length) : key);
function unscopeObject<T extends {
    key?: string;
} | null>(obj: T, p: string): T {
    if (!p)
        return obj;
    if (obj && typeof obj === "object" && typeof (obj as any).key === "string") {
        try {
            return new Proxy(obj as any, {
                get(t, prop) {
                    if (prop === "key")
                        return strip((t as any).key, p);
                    const v = (t as any)[prop];
                    return typeof v === "function" ? v.bind(t) : v;
                },
            });
        }
        catch {
            return obj;
        }
    }
    return obj;
}
export function tenantBucket(bucket: R2Bucket): R2Bucket {
    const wrapper: any = {
        async get(key: string, options?: any) {
            const p = storagePrefix();
            return unscopeObject(await (bucket as any).get(p + key, options), p);
        },
        async head(key: string) {
            const p = storagePrefix();
            return unscopeObject(await (bucket as any).head(p + key), p);
        },
        async put(key: string, value: any, options?: any) {
            const p = storagePrefix();
            const { storageCounted, noteStoragePut } = await import("./storageQuota");
            const counted = storageCounted(key);
            const before = counted ? Number((await (bucket as any).head(p + key).catch(() => null))?.size || 0) : 0;
            const obj = await (bucket as any).put(p + key, value, options);
            if (counted && obj)
                await noteStoragePut(key, Number(obj.size || 0), before);
            return unscopeObject(obj, p);
        },
        async delete(keys: string | string[]) {
            const p = storagePrefix();
            const list = Array.isArray(keys) ? keys : [keys];
            const { storageCounted, noteStorageDelete } = await import("./storageQuota");
            const sizes = await Promise.all(list.filter(storageCounted).map(async (k) => ({ key: k, size: Number((await (bucket as any).head(p + k).catch(() => null))?.size || 0) })));
            const r = await (bucket as any).delete(Array.isArray(keys) ? keys.map((k) => p + k) : p + keys);
            await noteStorageDelete(sizes);
            return r;
        },
        async list(options?: any) {
            const p = storagePrefix();
            const opts = { ...(options || {}) };
            opts.prefix = p + (options?.prefix || "");
            if (options?.startAfter)
                opts.startAfter = p + options.startAfter;
            const res: any = await (bucket as any).list(opts);
            if (!p)
                return res;
            return {
                ...res,
                objects: (res.objects || []).map((o: any) => unscopeObject(o, p)),
                delimitedPrefixes: (res.delimitedPrefixes || []).map((d: string) => strip(d, p)),
            };
        },
        async createMultipartUpload(key: string, options?: any) {
            const p = storagePrefix();
            return (bucket as any).createMultipartUpload(p + key, options);
        },
        resumeMultipartUpload(key: string, uploadId: string) {
            const p = storagePrefix();
            return (bucket as any).resumeMultipartUpload(p + key, uploadId);
        },
        __raw: bucket,
        __scoped: true,
    };
    return wrapper as R2Bucket;
}
