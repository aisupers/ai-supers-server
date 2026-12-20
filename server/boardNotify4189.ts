export type NotifyPrefs = {
    quiet?: any;
    chlv?: Record<string, string>;
    ndev?: string;
    dnd?: string[];
} | null | undefined;
export type NotifyMsg = {
    channel: string;
    mentionsMe?: boolean;
    replyToMe?: boolean;
    dm?: boolean;
};
export function notifyDecision4189(prefs: NotifyPrefs, msg: NotifyMsg, now: number, device: "phone" | "pc" | "pda"): "alert" | "badge" {
    const p: any = prefs && typeof prefs === "object" ? prefs : {};
    const nd = p.ndev === "phone" || p.ndev === "pc" ? p.ndev : "both";
    const dev = device === "pc" ? "pc" : "phone";
    if (nd !== "both" && nd !== dev)
        return "badge";
    const direct = !!(msg.mentionsMe || msg.replyToMe || msg.dm);
    const lv0 = p.chlv && typeof p.chlv === "object" ? p.chlv[msg.channel] : undefined;
    const lv = lv0 === "mute" || lv0 === "mention" || lv0 === "all" ? lv0 : (Array.isArray(p.dnd) && p.dnd.includes(msg.channel) ? "mute" : "all");
    if (lv === "mute")
        return "badge";
    if (lv === "mention" && !msg.mentionsMe && !msg.replyToMe)
        return "badge";
    const q = p.quiet && typeof p.quiet === "object" ? p.quiet : p.quiet === undefined ? { on: true, from: "20:00", to: "08:30", tz: "America/Chicago" } : null;
    if (q && q.on) {
        const mf = /^(\d{1,2}):(\d{2})$/.exec(String(q.from || "")), mt = /^(\d{1,2}):(\d{2})$/.exec(String(q.to || ""));
        const from = mf && +mf[1] < 24 && +mf[2] < 60 ? +mf[1] * 60 + +mf[2] : -1, to = mt && +mt[1] < 24 && +mt[2] < 60 ? +mt[1] * 60 + +mt[2] : -1;
        if (from >= 0 && to >= 0 && from !== to) {
            let parts: any[] = [];
            try {
                parts = new Intl.DateTimeFormat("en-US", { timeZone: String(q.tz || "UTC"), hour: "numeric", minute: "numeric", weekday: "short", hourCycle: "h23" }).formatToParts(new Date(now));
            }
            catch {
                parts = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "numeric", weekday: "short", hourCycle: "h23" }).formatToParts(new Date(now));
            }
            let hh = 0, mm = 0, wd = "";
            for (const x of parts) {
                if (x.type === "hour")
                    hh = Number(x.value);
                else if (x.type === "minute")
                    mm = Number(x.value);
                else if (x.type === "weekday")
                    wd = String(x.value);
            }
            const cur = hh * 60 + mm;
            const inRange = from < to ? cur >= from && cur < to : cur >= from || cur < to;
            let startDay = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd);
            if (from > to && cur < to)
                startDay = (startDay + 6) % 7;
            const dayOk = !q.workdays || (startDay >= 1 && startDay <= 5);
            if (inRange && dayOk)
                return q.except && direct ? "alert" : "badge";
        }
    }
    return "alert";
}
