export function contentDisposition(name: string, type: "attachment" | "inline" = "attachment"): string {
    const clean = String(name ?? "")
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .replace(/[\/\\]/g, "_")
        .trim()
        .slice(0, 200) || "file";
    const ascii = asciiFallback(clean);
    const star = encodeURIComponent(clean).replace(/['()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase());
    return `${type}; filename="${ascii}"; filename*=UTF-8''${star}`;
}
function asciiFallback(name: string): string {
    const m = name.match(/(\.[A-Za-z0-9]{1,8})$/);
    const ext = m ? m[1] : "";
    const base = (ext ? name.slice(0, -ext.length) : name).replace(/[^\x20-\x7e]/g, "_").replace(/["%;\\]/g, "_");
    const b = base.replace(/_+/g, "_").replace(/^[_\s]+|[_\s]+$/g, "");
    return (b || "file") + ext;
}
