export type ReviewDeleter = {
    kind: string;
    memberId: number | null | undefined;
};
export type ReviewRowForDelete = {
    submitted_by: number | string | null | undefined;
    status: string | null | undefined;
};
export function reviewDeleteDenied(who: ReviewDeleter, rows: ReviewRowForDelete[], all: boolean): string | null {
    if (who.kind === "boss")
        return null;
    const mine = (r: ReviewRowForDelete) => who.memberId != null && r.submitted_by != null && Number(r.submitted_by) === Number(who.memberId);
    if (rows.some((r) => !mine(r)))
        return "只能删自己交的审片" + (all ? "（这条片子有别人交的版本，改成只删这一版）" : "");
    if (rows.some((r) => String(r.status) === "approved"))
        return "已经通过的审片只有老板能删" + (all ? "（这条片子有已通过的版本，改成只删没通过的那一版）" : "");
    return null;
}
export function reviewFileDeletable(who: ReviewDeleter & {
    name?: string | null;
}, meta: Record<string, string> | undefined | null): boolean {
    if (who.kind === "boss")
        return true;
    const up = String(meta?.uploader || "");
    if (up)
        return who.memberId != null && up === `m:${who.memberId}`;
    return !!who.name && String(meta?.by || "") === String(who.name);
}
