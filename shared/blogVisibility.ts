import { and, eq, isNull, lte, or } from "drizzle-orm";
export type BlogVisibilityRow = {
    status?: string | null;
    publishedAt?: number | Date | null;
    deletedAt?: number | Date | null;
};
function toMs(v: number | Date | null | undefined): number | null {
    if (v == null)
        return null;
    return v instanceof Date ? v.getTime() : Number(v);
}
export function isBlogPublicNow(row: BlogVisibilityRow | null | undefined, now: number = Date.now()): boolean {
    if (!row || row.deletedAt)
        return false;
    const pub = toMs(row.publishedAt);
    if (row.status === "published")
        return pub == null || pub <= now;
    if (row.status === "scheduled")
        return pub != null && pub <= now;
    return false;
}
export function blogPublicVisibleSql(blogsTable: {
    status: any;
    publishedAt: any;
    deletedAt: any;
}, now: number = Date.now()) {
    return and(isNull(blogsTable.deletedAt), or(and(eq(blogsTable.status, "published"), or(isNull(blogsTable.publishedAt), lte(blogsTable.publishedAt, now))), and(eq(blogsTable.status, "scheduled"), lte(blogsTable.publishedAt, now))));
}
export function classifyScheduledStatus(publishAtMs: number, now: number = Date.now()): "published" | "scheduled" {
    return publishAtMs <= now ? "published" : "scheduled";
}
