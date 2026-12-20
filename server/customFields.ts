import { getDb } from "./db";
import { msg } from "./messages";
export type CustomFieldType = "text" | "number" | "date" | "select" | "textarea" | "boolean";
export const CUSTOM_FIELD_TYPES: CustomFieldType[] = ["text", "number", "date", "select", "textarea", "boolean"];
export const CUSTOM_FIELD_SLUG_RE = /^[a-z][a-z0-9_]*$/;
export type CustomFieldDef = {
    id: number;
    slug: string;
    label: string;
    type: CustomFieldType;
    options: string[] | null;
    required: boolean;
    sortOrder: number;
    description: string | null;
};
export class CustomFieldError extends Error {
    code: "NOT_FOUND" | "BAD_REQUEST";
    readonly isCustomFieldError = true;
    constructor(code: "NOT_FOUND" | "BAD_REQUEST", message: string) {
        super(message);
        this.code = code;
    }
}
function parseOptions(raw: any): string[] | null {
    if (raw == null || raw === "")
        return null;
    try {
        const a = JSON.parse(String(raw));
        return Array.isArray(a) ? a.map((x) => String(x)) : null;
    }
    catch {
        return null;
    }
}
function toDef(row: any): CustomFieldDef {
    return {
        id: Number(row.id),
        slug: String(row.slug),
        label: String(row.label),
        type: (CUSTOM_FIELD_TYPES.includes(row.type) ? row.type : "text") as CustomFieldType,
        options: parseOptions(row.options),
        required: !!row.required,
        sortOrder: Number(row.sortOrder ?? 0),
        description: row.description ?? null,
    };
}
function db(dbI?: any) {
    const d = dbI || getDb();
    if (!d)
        throw new Error("db unavailable");
    return d;
}
export async function listCustomFieldDefs(dbI?: any): Promise<CustomFieldDef[]> {
    const d = dbI || getDb();
    if (!d)
        return [];
    const { userCustomFieldDefs } = await import("../drizzle/schema");
    const { asc } = await import("drizzle-orm");
    const rows = await d.select().from(userCustomFieldDefs).orderBy(asc(userCustomFieldDefs.sortOrder), asc(userCustomFieldDefs.id));
    return rows.map(toDef);
}
export async function customFieldValuesBySlug(userId: number, dbI?: any): Promise<Record<string, string>> {
    const d = dbI || getDb();
    if (!d || !userId)
        return {};
    const { userCustomFieldDefs, userCustomFieldValues } = await import("../drizzle/schema");
    const { eq } = await import("drizzle-orm");
    const rows = await d
        .select({ slug: userCustomFieldDefs.slug, value: userCustomFieldValues.value })
        .from(userCustomFieldValues)
        .innerJoin(userCustomFieldDefs, eq(userCustomFieldDefs.id, userCustomFieldValues.fieldId))
        .where(eq(userCustomFieldValues.userId, userId));
    const out: Record<string, string> = {};
    for (const r of rows as any[])
        out[String(r.slug)] = r.value == null ? "" : String(r.value);
    return out;
}
export function normalizeCustomFieldValue(def: CustomFieldDef, raw: unknown): string {
    if (raw == null)
        return "";
    const v = typeof raw === "boolean" ? String(raw) : String(raw).trim();
    if (v === "")
        return "";
    switch (def.type) {
        case "number": {
            if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(v) || !Number.isFinite(Number(v))) {
                throw new CustomFieldError("BAD_REQUEST", msg("customField.badNumber", { label: def.label }));
            }
            return v;
        }
        case "date": {
            const m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
            if (!m)
                throw new CustomFieldError("BAD_REQUEST", msg("customField.badDate", { label: def.label }));
            const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])];
            const dt = new Date(Date.UTC(y, mo - 1, da));
            if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== da) {
                throw new CustomFieldError("BAD_REQUEST", msg("customField.badDate", { label: def.label }));
            }
            return `${m[1]}-${String(mo).padStart(2, "0")}-${String(da).padStart(2, "0")}`;
        }
        case "boolean": {
            const s = v.toLowerCase();
            if (["true", "1", "yes", "y", "是", "on"].includes(s))
                return "true";
            if (["false", "0", "no", "n", "否", "off"].includes(s))
                return "false";
            throw new CustomFieldError("BAD_REQUEST", msg("customField.badBoolean", { label: def.label }));
        }
        case "select": {
            const opts = def.options || [];
            if (!opts.includes(v)) {
                throw new CustomFieldError("BAD_REQUEST", msg("customField.badSelect", { label: def.label, options: opts.join(" / ") }));
            }
            return v;
        }
        default:
            return String(raw);
    }
}
export async function findCustomFieldDef(ref: {
    slug?: string;
    fieldId?: number;
}, dbI?: any): Promise<CustomFieldDef> {
    const d = db(dbI);
    const { userCustomFieldDefs } = await import("../drizzle/schema");
    const { eq } = await import("drizzle-orm");
    let row: any;
    if (ref.fieldId != null) {
        [row] = await d.select().from(userCustomFieldDefs).where(eq(userCustomFieldDefs.id, ref.fieldId)).limit(1);
    }
    else if (ref.slug) {
        [row] = await d.select().from(userCustomFieldDefs).where(eq(userCustomFieldDefs.slug, String(ref.slug).trim())).limit(1);
    }
    if (!row)
        throw new CustomFieldError("NOT_FOUND", msg("customField.notFound", { slug: String(ref.slug ?? `#${ref.fieldId ?? ""}`) }));
    return toDef(row);
}
export async function setCustomFieldValue(input: {
    userId: number;
    slug?: string;
    fieldId?: number;
    value: unknown;
}, opts: {
    dbI?: any;
    defs?: CustomFieldDef[];
    dry?: boolean;
} = {}): Promise<{
    def: CustomFieldDef;
    value: string;
}> {
    const d = db(opts.dbI);
    const def = opts.defs
        ? (opts.defs.find((x) => (input.fieldId != null ? x.id === input.fieldId : x.slug === String(input.slug || "").trim())) ??
            (() => { throw new CustomFieldError("NOT_FOUND", msg("customField.notFound", { slug: String(input.slug ?? `#${input.fieldId ?? ""}`) })); })())
        : await findCustomFieldDef({ slug: input.slug, fieldId: input.fieldId }, d);
    const value = normalizeCustomFieldValue(def, input.value);
    if (opts.dry)
        return { def, value };
    const { userCustomFieldValues } = await import("../drizzle/schema");
    const { eq, and } = await import("drizzle-orm");
    const now = new Date();
    const [existing] = await d.select().from(userCustomFieldValues)
        .where(and(eq(userCustomFieldValues.userId, input.userId), eq(userCustomFieldValues.fieldId, def.id)))
        .limit(1);
    if (existing) {
        await d.update(userCustomFieldValues).set({ value, updatedAt: now }).where(eq(userCustomFieldValues.id, existing.id));
    }
    else {
        await d.insert(userCustomFieldValues).values({ userId: input.userId, fieldId: def.id, value, updatedAt: now });
    }
    return { def, value };
}
export type CustomFieldDefInput = {
    id?: number;
    slug: string;
    label: string;
    type: CustomFieldType;
    options?: string[] | null;
    required?: boolean;
    sortOrder?: number;
    description?: string | null;
};
export async function upsertCustomFieldDef(input: CustomFieldDefInput, dbI?: any, opts: {
    dry?: boolean;
} = {}): Promise<{
    id: number;
    created: boolean;
    def: CustomFieldDef | null;
}> {
    const d = db(dbI);
    const slug = String(input.slug || "").trim();
    if (!slug || slug.length > 64 || !CUSTOM_FIELD_SLUG_RE.test(slug))
        throw new CustomFieldError("BAD_REQUEST", msg("customField.badSlug"));
    if (!CUSTOM_FIELD_TYPES.includes(input.type))
        throw new CustomFieldError("BAD_REQUEST", msg("customField.badType"));
    const options = input.options == null ? input.options : input.options.map((o) => String(o).trim()).filter(Boolean);
    if (input.type === "select" && options !== undefined && (!options || options.length === 0)) {
        throw new CustomFieldError("BAD_REQUEST", msg("customField.selectNeedsOptions"));
    }
    const { userCustomFieldDefs } = await import("../drizzle/schema");
    const { eq } = await import("drizzle-orm");
    let target: any = null;
    if (input.id) {
        [target] = await d.select().from(userCustomFieldDefs).where(eq(userCustomFieldDefs.id, input.id)).limit(1);
    }
    else {
        [target] = await d.select().from(userCustomFieldDefs).where(eq(userCustomFieldDefs.slug, slug)).limit(1);
    }
    const values: Record<string, any> = { slug, label: input.label, type: input.type };
    if (options !== undefined)
        values.options = options && options.length ? JSON.stringify(options) : null;
    if (input.required !== undefined)
        values.required = input.required;
    if (input.sortOrder !== undefined)
        values.sortOrder = input.sortOrder;
    if (input.description !== undefined)
        values.description = input.description ?? null;
    if (target) {
        if (input.type === "select" && options === undefined && !parseOptions(target.options)?.length) {
            throw new CustomFieldError("BAD_REQUEST", msg("customField.selectNeedsOptions"));
        }
        if (opts.dry)
            return { id: Number(target.id), created: false, def: null };
        await d.update(userCustomFieldDefs).set(values).where(eq(userCustomFieldDefs.id, target.id));
        const [row] = await d.select().from(userCustomFieldDefs).where(eq(userCustomFieldDefs.id, target.id)).limit(1);
        return { id: Number(target.id), created: false, def: toDef(row) };
    }
    if (input.id)
        throw new CustomFieldError("NOT_FOUND", msg("customField.notFound", { slug }));
    if (input.type === "select" && !options?.length)
        throw new CustomFieldError("BAD_REQUEST", msg("customField.selectNeedsOptions"));
    if (opts.dry)
        return { id: 0, created: true, def: null };
    const inserted: any = await d.insert(userCustomFieldDefs).values({
        slug,
        label: input.label,
        type: input.type,
        options: options && options.length ? JSON.stringify(options) : null,
        required: input.required ?? false,
        sortOrder: input.sortOrder ?? 0,
        description: input.description ?? null,
        createdAt: new Date(),
    }).returning();
    const row = Array.isArray(inserted) ? inserted[0] : inserted;
    return { id: Number(row.id), created: true, def: toDef(row) };
}
