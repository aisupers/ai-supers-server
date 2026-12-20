import { DurableObject } from "cloudflare:workers";
import { WsSqlCore, type Stmt } from "../server/boardWsSql";
import type { UsageCaps, UsageOp } from "../server/boardWsUsage";
export class BoardWorkspaceDO extends DurableObject {
    private core: WsSqlCore;
    constructor(ctx: DurableObjectState, env: any) {
        super(ctx, env);
        this.core = new WsSqlCore(ctx.storage.sql as any, (fn) => ctx.storage.transactionSync(fn));
        ctx.blockConcurrencyWhile(async () => { this.core.migrate(); });
    }
    async query(s: Stmt) { return this.core.query(s); }
    async raw(s: Stmt, columnNames: boolean) { return this.core.raw(s, columnNames); }
    async batch(list: Stmt[]) { return this.core.batch(list); }
    async execScript(script: string) { return this.core.execScript(script); }
    async wipe() { await this.ctx.storage.deleteAll(); }
    async size() { return this.ctx.storage.sql.databaseSize; }
    async tick(op: UsageOp, caps: UsageCaps) { return this.core.tick(op, caps); }
    async credit(rows: number) { this.core.credit(rows); }
    async usageDays(n: number) { return this.core.usageDays(n); }
}
