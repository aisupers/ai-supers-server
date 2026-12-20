import { isOssBuild } from "../shared/ossBuild";
export async function ossHiddenChannels(wdb: D1Database): Promise<Set<string>> {
    const out = new Set<string>();
    ;
    const rows: any = await wdb.prepare("SELECT v FROM board_config WHERE k IN ('sup_off', 'sup_ai_g')").all().catch(() => null);
    for (const r of rows?.results || []) {
        const n = Number(r?.v || 0);
        if (Number.isInteger(n) && n > 0)
            out.add("c:" + n);
    }
    return out;
}
export async function ossHideChannels<T extends {
    id: string;
}>(wdb: D1Database, channels: T[]): Promise<T[]> {
    ;
    const hid = await ossHiddenChannels(wdb);
    return hid.size ? channels.filter((c) => !hid.has(String(c.id))) : channels;
}
