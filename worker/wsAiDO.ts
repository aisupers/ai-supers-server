import { DurableObject } from "cloudflare:workers";
export class WsAiRunnerDO extends DurableObject {
    async kick(ws: number) {
        if (!(Number(ws) > 0))
            return;
        await this.ctx.storage.put("ws", Number(ws));
        const at = await this.ctx.storage.getAlarm();
        if (!at || at > Date.now() + 500)
            await this.ctx.storage.setAlarm(Date.now() + 100);
    }
    async alarm() {
        const ws = Number(await this.ctx.storage.get("ws")) || 0;
        if (!ws)
            return;
        const { runDue } = await import("../server/wsAiRunner");
        const next = await runDue(this.env, ws);
        if (next)
            await this.ctx.storage.setAlarm(next);
    }
}
