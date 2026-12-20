export const WH_RECOG_MODEL = "@cf/mistralai/mistral-small-3.1-24b-instruct";
export function whRecogParseJson(text: unknown): Record<string, unknown> {
    const t = String(text ?? ""), a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a < 0 || b <= a)
        return {};
    try {
        const o = JSON.parse(t.slice(a, b + 1));
        return o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : {};
    }
    catch {
        return {};
    }
}
export function whRecogText(o: any): string {
    const one = (c: any): string => {
        if (typeof c === "string")
            return c;
        if (Array.isArray(c))
            return c.map((p: any) => (typeof p === "string" ? p : typeof p?.text === "string" ? p.text : "")).join("");
        if (c && typeof c === "object")
            return JSON.stringify(c);
        return "";
    };
    for (const c of [o?.response, o?.choices?.[0]?.message?.content, o?.result?.response]) {
        const t = one(c);
        if (t.trim())
            return t;
    }
    return "";
}
