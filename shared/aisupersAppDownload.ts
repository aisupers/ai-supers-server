export const IOS_APP_STORE_LIVE: boolean = false;
export const IOS_APP_STORE_URL = "https://apps.apple.com/app/id6824736567";
export const IOS_TESTFLIGHT_URL = "https://testflight.apple.com/join/DNdU83Cr";
export function iosDownloadUrl(live: boolean = IOS_APP_STORE_LIVE): string {
    return live ? IOS_APP_STORE_URL : IOS_TESTFLIGHT_URL;
}
export const AISUPERS_APP_DOWNLOAD = {
    macUrl: "https://ai.aisupers.app/board/download/latest/mac",
    macLegacyUrl: "https://ai.aisupers.app/board/download/latest/mac-legacy",
    winUrl: "https://ai.aisupers.app/board/download/latest/win",
    androidUrl: "https://aisupers.app/download/android",
    androidTestUrl: "https://aisupers.app/download/android-test",
    linuxUrl: "https://ai.aisupers.app/board/download#linux",
    latestJsonUrl: "https://ai.aisupers.app/board/download/latest.json",
    appUrl: "https://ai.aisupers.app/",
    iosUrl: iosDownloadUrl(),
    iosTestUrl: "https://testflight.apple.com/join/GvvHsVCB",
    ipad: true,
    cnMirrorUrl: "https://pan.baidu.com/s/1WH2jn3PUwAmTWh0OmQt9AA?pwd=aisp",
    cnMirrorCode: "aisp",
    sizeMb: { mac: 218, macLegacy: 213, win: 106 } as Record<"mac" | "macLegacy" | "win", number>,
} as const;
export function inNativeApp(): boolean {
    try {
        const w: any = typeof window === "undefined" ? null : window;
        if (!w)
            return false;
        if (w.dlxai && w.dlxai.ios)
            return true;
        if (String(w.document?.referrer || "").indexOf("android-app://ai.dlxai.board") === 0)
            return true;
        if (new URLSearchParams(w.location?.search || "").get("src") === "twa-android")
            return true;
        return w.sessionStorage?.getItem("board_inapp") === "1";
    }
    catch {
        return false;
    }
}
export function withSize(note: string, mb: number | undefined): string {
    const base = String(note || "").replace(/\s*·\s*[\d.,]+\s*(MB|M|Mo|МБ)\s*$/i, "").trim();
    if (!mb)
        return base;
    return base ? `${base} · ${mb} MB` : `${mb} MB`;
}
