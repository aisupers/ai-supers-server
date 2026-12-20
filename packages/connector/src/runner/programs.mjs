import { readdir, open } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
export async function codexContextFromRollout(threadId, { codexHome = process.env.CODEX_HOME || join(homedir(), ".codex"), days = 3 } = {}) {
    if (!threadId)
        return null;
    const root = join(codexHome, "sessions"), num = (a) => a.filter((x) => /^\d+$/.test(x)).sort().reverse();
    try {
        const dirs = [];
        for (const y of num(await readdir(root)).slice(0, 2))
            for (const m of num(await readdir(join(root, y))).slice(0, 2))
                for (const d of num(await readdir(join(root, y, m))).slice(0, days))
                    dirs.push(join(root, y, m, d));
        for (const dir of dirs) {
            const f = (await readdir(dir)).find((n) => n.endsWith(`${threadId}.jsonl`));
            if (!f)
                continue;
            const fh = await open(join(dir, f), "r");
            try {
                const { size } = await fh.stat(), len = Math.min(size, 512 * 1024), b = Buffer.alloc(len);
                await fh.read(b, 0, len, size - len);
                const lines = b.toString("utf8").split("\n").reverse();
                for (const l of lines) {
                    if (!l.includes('"token_count"'))
                        continue;
                    try {
                        const info = JSON.parse(l).payload?.info;
                        const t = Number(info?.last_token_usage?.input_tokens);
                        if (t > 0)
                            return { ctxTokens: t, contextWindow: Number(info?.model_context_window) || 0 };
                    }
                    catch { }
                }
            }
            finally {
                await fh.close();
            }
            return null;
        }
    }
    catch { }
    return null;
}
export function codexUserMcpNames({ codexHome = process.env.CODEX_HOME || join(homedir(), ".codex"), read = (f) => readFileSync(f, "utf8") } = {}) {
    let txt = "";
    try {
        txt = read(join(codexHome, "config.toml"));
    }
    catch {
        return [];
    }
    const out = new Set();
    for (const m of txt.matchAll(/^\s*\[\s*mcp_servers\s*\.\s*(?:"([^"]+)"|'([^']+)'|([\w-]+))/gm))
        out.add(m[1] ?? m[2] ?? m[3]);
    for (const m of txt.matchAll(/^\s*mcp_servers\s*\.\s*(?:"([^"]+)"|([\w-]+))\s*\./gm))
        out.add(m[1] ?? m[2]);
    return [...out];
}
const SEND_TOOL_CLAUDE = /^mcp__board__send_message$/;
function claudeParser() {
    let sessionId = null, ctxTokens = 0, contextWindow = 0, done = false, ok = false, error = null, text = "";
    let sent = false;
    return {
        onLine(line) {
            let j;
            try {
                j = JSON.parse(line);
            }
            catch {
                return;
            }
            if (j.session_id)
                sessionId = String(j.session_id);
            if (j.type === "assistant" && Array.isArray(j.message?.content) && j.message.content.some((c) => c?.type === "tool_use" && SEND_TOOL_CLAUDE.test(String(c.name || ""))))
                sent = true;
            const u = j.type === "assistant" ? j.message?.usage : null;
            if (u)
                ctxTokens = (Number(u.input_tokens) || 0) + (Number(u.cache_read_input_tokens) || 0) + (Number(u.cache_creation_input_tokens) || 0);
            if (j.type === "result") {
                done = true;
                ok = j.is_error !== true && j.subtype === "success";
                if (!ok)
                    error = String([j.result, ...(Array.isArray(j.errors) ? j.errors : [])].filter(Boolean).join(" · ") || j.subtype || "error").slice(0, 300);
                text = String(j.result || "");
                for (const m of Object.values(j.modelUsage || {}))
                    contextWindow = Math.max(contextWindow, Number(m?.contextWindow) || 0);
            }
        },
        result() { return { sessionId, ctxTokens, contextWindow, done, ok: done && ok, error: done ? error : error || "no_result", text, sent }; },
    };
}
function codexParser() {
    let sessionId = null, ctxTokens = 0, done = false, ok = false, error = null, text = "";
    let sent = false;
    return {
        onLine(line) {
            let j;
            try {
                j = JSON.parse(line);
            }
            catch {
                return;
            }
            const it = j.item;
            if ((j.type === "item.started" || j.type === "item.completed") && it?.type === "mcp_tool_call" && it.tool === "send_message" && (it.server ?? "board") === "board")
                sent = true;
            if (j.type === "thread.started" && j.thread_id)
                sessionId = String(j.thread_id);
            if (j.type === "item.completed" && j.item?.type === "agent_message")
                text = String(j.item.text || "");
            if (j.type === "turn.completed") {
                done = true;
                ok = true;
                ctxTokens = Number(j.usage?.input_tokens) || 0;
            }
            if (j.type === "turn.failed" || j.type === "error") {
                done = true;
                ok = false;
                error = String(j.error?.message || j.message || j.type).slice(0, 300);
            }
        },
        result() { return { sessionId, ctxTokens, contextWindow: 0, done, ok: done && ok, error: done ? error : error || "no_result", text, sent }; },
    };
}
export const PROGRAMS = {
    claude: {
        label: "Claude Code",
        command({ sessionId, model, args = [], mcpConfig, temp = null } = {}) {
            const a = ["-p", "--output-format", "stream-json", "--verbose"];
            if (temp) {
                a.push("--setting-sources", "local", "--settings", JSON.stringify({ permissions: { allow: ["mcp__board"] } }));
                if (mcpConfig === undefined && temp.mcpFile)
                    a.push("--mcp-config", temp.mcpFile);
            }
            if (mcpConfig !== undefined) {
                a.push("--strict-mcp-config");
                if (mcpConfig)
                    a.push("--mcp-config", mcpConfig);
            }
            if (sessionId)
                a.push("--resume", sessionId);
            if (model)
                a.push("--model", model);
            if (!args.includes("--permission-mode") && !args.includes("--dangerously-skip-permissions"))
                a.push("--permission-mode", "acceptEdits");
            return { cmd: "claude", args: [...a, ...args] };
        },
        parser: claudeParser,
        contextWindow: 200000,
    },
    codex: {
        label: "Codex",
        command({ sessionId, model, args = [], board = null, userMcp, temp = null } = {}) {
            const a = ["exec"];
            if (temp)
                a.push("-c", "project_doc_max_bytes=0");
            if (userMcp !== undefined) {
                a.push("-c", "features.apps=false", "-c", "features.plugins=false");
                for (const n of userMcp)
                    if (n !== "board")
                        a.push("-c", `mcp_servers.${/^[\w-]+$/.test(n) ? n : `"${String(n).replace(/["\\]/g, "")}"`}.enabled=false`);
            }
            if (board?.url && board?.envVar)
                a.push("-c", `mcp_servers.board.url="${String(board.url).replace(/["\\\s]/g, "")}"`, "-c", `mcp_servers.board.bearer_token_env_var="${board.envVar}"`, "-c", 'mcp_servers.board.default_tools_approval_mode="approve"');
            if (sessionId)
                a.push("resume");
            a.push("--json", "--skip-git-repo-check");
            if (model)
                a.push("-c", `model="${String(model).replace(/"/g, "")}"`);
            a.push(...args);
            if (sessionId)
                a.push(sessionId);
            a.push("-");
            return { cmd: "codex", args: a };
        },
        parser: codexParser,
        contextWindow: 0,
        postRun: ({ sessionId }) => codexContextFromRollout(sessionId),
    },
};
const ALIAS = { "claude-code": "claude", claude: "claude", codex: "codex" };
export function programOf(name) {
    const p = PROGRAMS[ALIAS[String(name || "claude")] || String(name)];
    if (!p)
        throw new Error(`unknown_program:${name}`);
    return p;
}
