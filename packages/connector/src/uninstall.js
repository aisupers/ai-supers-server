import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
export const CONNECTOR_FILES = ["device.key", "config.json", "state.json", "held.json", "tools-compat.json", "tools-compat.json.sig", "logs", "runs.json", "ui.json", "update.json", "run-loop.cmd", "self-bin"];
export const PROGRAM_DIR = "app";
const SEMVER_DIR = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
export function ourProgramDir(dir, { lstat = lstatSync, readdir = readdirSync, real = realpathSync } = {}) {
    const app = join(dir, PROGRAM_DIR), cur = join(app, "current");
    try {
        if (!lstat(cur).isSymbolicLink())
            return false;
        if (!SEMVER_DIR.test(basename(real(cur))) || dirname(real(cur)) !== real(app))
            return false;
        return readdir(app).every((n) => n === "current" || SEMVER_DIR.test(n) || /^\.(current|staging)-/.test(n));
    }
    catch {
        return false;
    }
}
export function ourLaunchers(dir, candidates, { read = (f) => readFileSync(f, "utf8"), exists = existsSync } = {}) {
    const app = join(dir, PROGRAM_DIR);
    return candidates.filter((f) => { try {
        return exists(f) && read(f).includes(app);
    }
    catch {
        return false;
    } });
}
export function belongsHere(plan, dir, { read = (f) => readFileSync(f, "utf8"), exists = existsSync, isDefaultDir = false } = {}) {
    const f = plan.files?.[0]?.path;
    if (f) {
        try {
            return exists(f) && read(f).includes(dir);
        }
        catch {
            return false;
        }
    }
    return isDefaultDir;
}
export function runUninstall({ dir, plans = [], deleteAiFolders = false, disable, status, rm = (p) => rmSync(p, { recursive: true, force: true }), belongs = (p) => belongsHere(p, dir), launchers = [], isOurs = (d) => ourProgramDir(d) }) {
    const removedAutostart = [];
    const skippedAutostart = [];
    for (const p of plans) {
        let st;
        try {
            st = status(p);
        }
        catch {
            st = { enabled: false };
        }
        if (!st?.enabled)
            continue;
        if (!belongs(p)) {
            skippedAutostart.push(p.kind);
            continue;
        }
        disable(p);
        removedAutostart.push(p.kind);
    }
    const removedFiles = [];
    for (const f of CONNECTOR_FILES) {
        const p = join(dir, f);
        if (existsSync(p)) {
            rm(p);
            removedFiles.push(f);
        }
    }
    const removedProgram = [];
    const ours = ourLaunchers(dir, launchers);
    let skippedProgram = null;
    if (existsSync(join(dir, PROGRAM_DIR))) {
        if (isOurs(dir)) {
            rm(join(dir, PROGRAM_DIR));
            removedProgram.push(join(dir, PROGRAM_DIR));
        }
        else
            skippedProgram = join(dir, PROGRAM_DIR);
    }
    for (const f of ours) {
        rm(f);
        removedProgram.push(f);
    }
    const aiDir = join(dir, "ai");
    let keptAi = false;
    if (existsSync(aiDir)) {
        if (deleteAiFolders) {
            rm(aiDir);
            removedFiles.push("ai/");
        }
        else
            keptAi = readdirSync(aiDir).length > 0;
    }
    const wsRoot = join(dir, "ws");
    if (existsSync(wsRoot)) {
        for (const id of readdirSync(wsRoot)) {
            const wd = join(wsRoot, id);
            let entries = [];
            try {
                entries = readdirSync(wd);
            }
            catch {
                continue;
            }
            for (const n of entries) {
                if (n === "ai" && !deleteAiFolders) {
                    const real = isLinkPath(join(wd, "ai")) ? null : join(wd, "ai");
                    if (real && readdirSync(real).length)
                        keptAi = true;
                    else if (!real)
                        rm(join(wd, "ai"));
                    continue;
                }
                rm(join(wd, n));
            }
            if (!existsSync(join(wd, "ai")))
                rm(wd);
        }
        if (!readdirSync(wsRoot).length)
            rm(wsRoot);
        removedFiles.push("ws/");
    }
    if (!keptAi && existsSync(dir) && readdirSync(dir).filter((n) => n !== "ai" && n !== "ws").length === 0) {
        rm(dir);
        removedFiles.push("(data folder)");
    }
    return { removedAutostart, removedFiles, keptAi, skippedAutostart, removedProgram, skippedProgram };
}
const isLinkPath = (p) => { try {
    return lstatSync(p).isSymbolicLink();
}
catch {
    return false;
} };
