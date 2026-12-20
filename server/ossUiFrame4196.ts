export const OSS_SHARED_HOSTS = new Set(["workers.dev", "pages.dev", "github.io", "herokuapp.com", "vercel.app", "netlify.app", "onrender.com", "fly.dev", "railway.app", "web.app", "firebaseapp.com", "azurewebsites.net", "cloudfront.net", "trycloudflare.com", "ngrok.io", "ngrok-free.app", "co.uk", "com.cn", "com.au", "co.jp", "com.br", "com.hk", "com.tw", "co.kr"]);
export function ossSiblingFrame(origin: string): string {
    try {
        const h = new URL(origin).hostname.toLowerCase(), parts = h.split(".");
        if (parts.length < 3 || /^\d+$/.test(parts[parts.length - 1]) || h.includes(":"))
            return "";
        const parent = parts.slice(1).join(".");
        if (parent.split(".").length < 2 || [...OSS_SHARED_HOSTS].some((x) => parent === x || parent.endsWith("." + x)))
            return "";
        return " https://*." + parent + " https://" + parent;
    }
    catch {
        return "";
    }
}
