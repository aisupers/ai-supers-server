export async function r2ListAll(bucket: {
    list(o?: any): Promise<any>;
}, opts: Record<string, any> = {}, maxPages = 50): Promise<{
    objects: any[];
    truncated: boolean;
}> {
    const objects: any[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < maxPages; i++) {
        const res: any = await bucket.list({ ...opts, ...(cursor ? { cursor } : {}) });
        objects.push(...(res?.objects || []));
        if (!res?.truncated || !res?.cursor)
            return { objects, truncated: false };
        cursor = res.cursor;
    }
    return { objects, truncated: true };
}
