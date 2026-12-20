import { getCurrentTenantId } from "./db";
const SINGLE = "__single__";
export type TenantCache<T> = {
    get(): Promise<T>;
    clear(): void;
    clearAll(): void;
    set(value: T): void;
};
export function createTenantCache<T>(ttlMs: number, loader: () => Promise<T>): TenantCache<T> {
    const store = new Map<string, {
        value: T;
        at: number;
    }>();
    return {
        async get(): Promise<T> {
            const key = getCurrentTenantId() || SINGLE;
            const now = Date.now();
            const hit = store.get(key);
            if (hit && now - hit.at < ttlMs)
                return hit.value;
            const value = await loader();
            store.set(key, { value, at: now });
            return value;
        },
        clear() {
            store.delete(getCurrentTenantId() || SINGLE);
        },
        clearAll() {
            store.clear();
        },
        set(value: T) {
            store.set(getCurrentTenantId() || SINGLE, { value, at: Date.now() });
        },
    };
}
export function currentScopeKey(): string {
    return getCurrentTenantId() || SINGLE;
}
