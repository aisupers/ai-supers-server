export function fmtFileSize(n: unknown): string {
    const b = Math.max(0, Math.floor(Number(n) || 0));
    if (b < 1024)
        return b + " B";
    const kb = Math.round(b / 1024);
    if (kb < 1024)
        return kb + " KB";
    const mb = b / 1048576;
    if (mb < 1023.95)
        return mb.toFixed(1) + " MB";
    return (b / 1073741824).toFixed(1) + " GB";
}
