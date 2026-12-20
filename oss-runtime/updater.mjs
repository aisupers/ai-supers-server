// #6933 phase 4: automatic updates for a self-hosted server. Driven by oss-runtime/supervisor.mjs, which owns the app process.
//   1. read <releasesBase>/latest/manifest.json, check its Ed25519 signature with the key of the RUNNING package — wrong / missing = refused
//   2. download the tarball (+ files.json), check both hashes against the signed manifest
//   3. unpack into a staging folder; every file must be in files.json with the right hash, nothing extra, no links
//   4. stop the app → copy every database file in the data folder (restore point) → start the new version (it adds its own tables)
//   5. self-check: GET /__selfcheck must answer 200 { ok: true, version: <new> }
//   6. pass → it stays; fail → stop it, put the databases back, start the old version again, remember not to retry that version
// Changing the release key: ship it in a new IMAGE (docker pull). An installed release is always re-checked with the image's key,
// so a release signed by a key the image doesn't know installs once but is dropped at the next restart.
// Nothing here deletes data: old releases / restore points are pruned to the newest few, the uploaded-file storage is never touched.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { verifyManifest, verifyTarball, isNewer, isMajor } from "./verify.mjs";

const sha = (b) => createHash("sha256").update(b).digest("hex");
const readJson = (f, d = null) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } };
const writeJson = (f, v) => { const t = f + ".tmp"; writeFileSync(t, JSON.stringify(v, null, 2) + "\n"); renameSync(t, f); };
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
const MAX_DOWNLOAD = 512 << 20;   // a release is ~20 MB; anything this big isn't one
const DB_FILE = /\.(db|sqlite|sqlite3)(-wal|-shm|-journal)?$/;
// folders inside the data folder that are not app databases (uploaded files can be large and are never rewritten by an update)
const NOT_DB = new Set(["releases", "backups", "update", "storage", "runtime"]);

/** the version + trust settings of an unpacked package folder */
export function packageInfo(dir) {
  const v = readJson(join(dir, "oss-version.json"));
  const k = readJson(join(dir, "oss-runtime", "release-key.json"));
  return { version: v?.version || "0.0.0", publicKey: k?.publicKey || "", releasesBase: String(k?.releasesBase || "").replace(/\/+$/, "") };
}

/** every file under dir (relative path → sha256); refuses links and anything that isn't a plain file / folder */
export function hashTree(dir) {
  const out = {};
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const f = join(d, n), st = lstatSync(f);
      if (st.isSymbolicLink()) throw new Error("package contains a link: " + relative(dir, f));
      if (st.isDirectory()) walk(f);
      else if (st.isFile()) out[relative(dir, f).split(sep).join("/")] = sha(readFileSync(f));
      else throw new Error("package contains a special file: " + relative(dir, f));
    }
  };
  walk(dir);
  return out;
}
/** the unpacked tree must be exactly the signed file list */
export function checkTree(dir, files) {
  const got = hashTree(dir);
  for (const [p, h] of Object.entries(files)) if (got[p] !== h) return `package file ${p} ${got[p] ? "changed" : "missing"}`;
  for (const p of Object.keys(got)) if (!(p in files)) return `package has an extra file ${p}`;
  return null;
}

/** database files in the data folder (relative paths), app stopped → a plain copy is consistent */
export function dbFiles(dataDir) {
  const out = [];
  const walk = (d) => { if (!existsSync(d)) return; for (const n of readdirSync(d)) { const f = join(d, n), rel = relative(dataDir, f), st = lstatSync(f); if (st.isSymbolicLink()) continue; if (st.isDirectory()) { if (!(d === dataDir && NOT_DB.has(n))) walk(f); } else if (DB_FILE.test(n)) out.push(rel); } };
  walk(dataDir);
  return out.sort();
}
export function backupDbs(dataDir, label) {
  const dir = join(dataDir, "backups", `update-${stamp()}-${label}`);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const files = dbFiles(dataDir);
  for (const rel of files) { mkdirSync(join(dir, rel, ".."), { recursive: true }); cpSync(join(dataDir, rel), join(dir, rel)); }
  writeJson(join(dir, "files.json"), files);
  return dir;
}
/** put a restore point back: the saved files are copied back first, only then database files that appeared since are removed.
 *  A restore point whose list can't be read throws before anything is touched (the caller reports DATABASES NOT RESTORED) —
 *  an empty list would otherwise mean "delete every database". */
export function restoreDbs(dataDir, backupDir) {
  const saved = readJson(join(backupDir, "files.json"), null);
  if (!Array.isArray(saved) || saved.some((x) => typeof x !== "string")) throw new Error("restore point list unreadable: " + join(backupDir, "files.json"));
  for (const rel of saved) { mkdirSync(join(dataDir, rel, ".."), { recursive: true }); cpSync(join(backupDir, rel), join(dataDir, rel)); }
  for (const rel of dbFiles(dataDir)) if (!saved.includes(rel)) rmSync(join(dataDir, rel), { force: true });
}
/** before anything is unpacked: absolute paths, "..", links and anything but plain files / folders → refused (checkTree checks again after) */
export function unsafeTarEntry(tarFile) {
  let list;
  try { list = execFileSync("tar", ["-tvzf", tarFile], { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"] }); } catch { return "package does not list"; }
  const names = execFileSync("tar", ["-tzf", tarFile], { encoding: "utf8", maxBuffer: 64 << 20 }).split("\n").filter(Boolean);
  // a tar that prints a hard link as an ordinary "-" line (BusyBox) still says "link to" / "->": refuse those too (security2 re-review P2-②)
  for (const line of list.split("\n").filter(Boolean)) if (!/^[-d]/.test(line) || / link to |\s->\s/.test(line)) return "package contains a link or special entry: " + line.slice(0, 120);
  for (const n of names) if (n.startsWith("/") || n.split("/").includes("..")) return "package contains an unsafe path: " + n.slice(0, 120);
  return null;
}
// restore points are named update-<yyyymmdd-hhmmss>-… so text order = time order
const prune = (dir, prefix, keep) => { if (!existsSync(dir)) return; for (const n of readdirSync(dir).filter((x) => x.startsWith(prefix)).sort().reverse().slice(Math.max(1, keep))) rmSync(join(dir, n), { recursive: true, force: true }); };

/**
 * opts = {
 *   imageDir,                         the package baked into the image (never written)
 *   dataDir,                          /data
 *   app: { start(dir), stop(), selfCheck(version, before) → null | "why", baseline() → red check keys | null },   supervisor's handle on the app process
 *   fetch = globalThis.fetch, env = process.env, log = console.log,
 * }
 */
export function makeUpdater(opts) {
  const { imageDir, dataDir, app } = opts;
  const env = opts.env || process.env, log = opts.log || console.log, fetchFn = opts.fetch || globalThis.fetch, maxDownload = opts.maxDownload || MAX_DOWNLOAD;
  const relDir = join(dataDir, "releases"), metaDir = join(relDir, ".meta"), updDir = join(dataDir, "update");
  mkdirSync(metaDir, { recursive: true }); mkdirSync(updDir, { recursive: true });
  const stateFile = join(updDir, "state.json");
  const state = () => ({ auto: true, skip: [], ...readJson(stateFile, {}) });
  const save = (patch) => { const s = { ...state(), ...patch }; writeJson(stateFile, s); return s; };
  const result = (r) => { save({ last: { ...r, at: Date.now() } }); log(`[update] ${r.status}${r.to ? " " + (r.from || "") + " -> " + r.to : ""}${r.detail ? ": " + r.detail : ""}`); return r; };
  let running = false;
  // keep the running release + the one before it (rollback by hand) + one more; versions compared as numbers, not text
  const pruneReleases = (...keepAlso) => {
    const vs = readdirSync(relDir).filter((n) => /^v\d+\.\d+\.\d+$/.test(n)).map((n) => n.slice(1)).sort((a, b) => (isNewer(a, b) ? -1 : isNewer(b, a) ? 1 : 0));
    const keep = new Set([...vs.slice(0, 3), ...keepAlso]);
    for (const v of vs) if (!keep.has(v)) { rmSync(join(relDir, "v" + v), { recursive: true, force: true }); rmSync(join(metaDir, `v${v}.manifest.json`), { force: true }); rmSync(join(metaDir, `v${v}.files.json`), { force: true }); }
  };

  /** which package to run: the newer of the image and the last installed release (checked again file by file) */
  function active() {
    const img = { dir: imageDir, ...packageInfo(imageDir) };
    const cur = readJson(join(relDir, "current.json"));
    if (!cur?.version) return img;
    if (!isNewer(cur.version, img.version)) return img;   // a newer image (docker pull) wins
    const dir = join(relDir, "v" + cur.version);
    // checked again on every start, file by file, against the manifest signed with the IMAGE's key (a release can't vouch for itself)
    let why = null;
    try {
      const m = readJson(join(metaDir, `v${cur.version}.manifest.json`)), raw = readFileSync(join(metaDir, `v${cur.version}.files.json`));
      const v = verifyManifest(m, trust({ publicKey: img.publicKey, releasesBase: "" }).publicKey, { allowHttp: env.ALLOW_TEST_KEYS === "1" });
      if (typeof v === "string") why = v;
      else if (v.version !== cur.version || sha(raw) !== v.filesSha256) why = "file list does not match its manifest";
      else why = checkTree(dir, JSON.parse(raw.toString("utf8")).files || {});
    } catch (e) { why = e.message; }
    if (why) { log(`[update] installed release v${cur.version} does not verify (${why}) — running the image's version ${img.version}`); return img; }
    return { dir, ...packageInfo(dir) };
  }

  function trust(pkg) {
    // test servers may use their own key + http, only with ALLOW_TEST_KEYS=1 (a real install can't be pointed elsewhere by one variable)
    const testing = env.ALLOW_TEST_KEYS === "1";
    return {
      publicKey: testing && env.RELEASE_PUBLIC_KEY_OVERRIDE ? env.RELEASE_PUBLIC_KEY_OVERRIDE : pkg.publicKey,
      base: (testing && env.UPDATE_RELEASES_BASE ? env.UPDATE_RELEASES_BASE : pkg.releasesBase).replace(/\/+$/, ""),
      allowHttp: testing,
    };
  }

  async function getBytes(url) {
    const r = await fetchFn(url, { redirect: "follow" }).catch(() => null);
    if (!r || !r.ok) return null;
    if (Number(r.headers.get("content-length") || 0) > maxDownload) return null;
    // counted while it streams in (a server that sends no length can't make us hold more than the cap); leaving the loop cancels the stream
    const parts = []; let n = 0;
    try {
      for await (const chunk of r.body || []) { n += chunk.length; if (n > maxDownload) return null; parts.push(Buffer.from(chunk)); }
    } catch { return null; }
    return Buffer.concat(parts);
  }

  /** read + verify the latest manifest. → { m } | { status, detail } */
  async function latest(pkg) {
    const t = trust(pkg);
    if (!t.base) return { status: "skipped", detail: "no release address in this package yet" };
    if (!t.publicKey) return { status: "skipped", detail: "no release key in this package" };
    const raw = await getBytes(t.base + "/latest/manifest.json");
    if (!raw) return { status: "skipped", detail: "could not read the release list" };
    let doc; try { doc = JSON.parse(raw.toString("utf8")); } catch { return { status: "refused", detail: "release list is not valid JSON" }; }
    const m = verifyManifest(doc, t.publicKey, { allowHttp: t.allowHttp });
    if (typeof m === "string") return { status: "refused", detail: m };
    return { m, t };
  }

  /** check only (Settings → Updates «check now») */
  async function check() {
    const pkg = active(), l = await latest(pkg);
    if (!l.m) return { ...l, current: pkg.version };
    return { status: isNewer(l.m.version, pkg.version) ? "available" : "up-to-date", current: pkg.version, latest: l.m.version, major: isMajor(pkg.version, l.m.version, l.m.major), notesUrl: l.m.notesUrl || "" };
  }

  /** the whole update. manual = «update now» (runs even with auto off, and retries a version that failed before) */
  async function run({ manual = false } = {}) {
    if (!manual && !state().auto) return { status: "skipped", detail: "automatic updates are off" };
    if (running) return { status: "skipped", detail: "an update is already running" };
    running = true;
    try {
      const pkg = active(), from = pkg.version;
      const l = await latest(pkg);
      if (!l.m) return l.status === "refused" ? result({ ...l, from }) : l;
      const { m, t } = l;
      if (!isNewer(m.version, from)) return { status: "up-to-date", current: from };
      if (!manual && state().skip.includes(m.version)) return { status: "skipped", detail: `v${m.version} failed its self-check before — use «update now» to try again` };
      const url = m.url || `${t.base}/v${m.version}/${m.tarball}`;
      if (!url.startsWith(t.base + "/v" + m.version + "/")) return result({ status: "refused", from, to: m.version, detail: "the package is not at the release address" });

      // 2. download + hashes
      const tar = await getBytes(url);
      if (!tar) return { status: "skipped", detail: "could not download the package" };
      const bad = verifyTarball(tar, m);
      if (bad) return result({ status: "refused", from, to: m.version, detail: bad });
      const filesRaw = await getBytes(`${t.base}/v${m.version}/files.json`);
      if (!filesRaw || sha(filesRaw) !== m.filesSha256) return result({ status: "refused", from, to: m.version, detail: "file list does not match the signed manifest" });
      const files = JSON.parse(filesRaw.toString("utf8")).files || {};

      // 3. unpack into staging, compare with the signed list
      const staging = join(relDir, ".staging-v" + m.version), final = join(relDir, "v" + m.version);
      rmSync(staging, { recursive: true, force: true }); mkdirSync(staging, { recursive: true });
      const tarFile = join(updDir, m.tarball);
      writeFileSync(tarFile, tar);
      const unsafe = unsafeTarEntry(tarFile);
      if (unsafe) { rmSync(tarFile, { force: true }); rmSync(staging, { recursive: true, force: true }); return result({ status: "refused", from, to: m.version, detail: unsafe }); }
      try { execFileSync("tar", ["-xzf", tarFile, "-C", staging, "--no-same-owner"], { stdio: ["ignore", "ignore", "pipe"] }); }
      catch (e) { rmSync(staging, { recursive: true, force: true }); return result({ status: "refused", from, to: m.version, detail: "package does not unpack: " + String(e.stderr || e.message).slice(0, 200) }); }
      finally { rmSync(tarFile, { force: true }); }
      let treeBad; try { treeBad = checkTree(staging, files); } catch (e) { treeBad = e.message; }
      if (treeBad) { rmSync(staging, { recursive: true, force: true }); return result({ status: "refused", from, to: m.version, detail: treeBad }); }
      if (packageInfo(staging).version !== m.version) { rmSync(staging, { recursive: true, force: true }); return result({ status: "refused", from, to: m.version, detail: "package says a different version than the manifest" }); }
      writeJson(join(metaDir, `v${m.version}.manifest.json`), m); writeFileSync(join(metaDir, `v${m.version}.files.json`), filesRaw);
      rmSync(final, { recursive: true, force: true }); renameSync(staging, final);

      // 4. stop → restore point → start the new version (what's already red on the old version doesn't count against the new one)
      const before = app.baseline ? await app.baseline().catch(() => null) : null;
      await app.stop();
      // restore point: if it can't be written (disk full / permissions) nothing is changed — the old version starts again
      let saved;
      try { saved = backupDbs(dataDir, `before-v${m.version}`); }
      catch (e) {
        rmSync(final, { recursive: true, force: true });
        await app.start(pkg.dir);
        return result({ status: "refused", from, to: m.version, detail: "backup failed, nothing changed: " + String(e?.message || e).slice(0, 200) });
      }
      let why = null;
      try { await app.start(final); why = await app.selfCheck(m.version, before); } catch (e) { why = String(e?.message || e).slice(0, 300); }
      if (!why) {
        writeJson(join(relDir, "current.json"), { version: m.version, from, at: Date.now() });
        save({ skip: state().skip.filter((v) => v !== m.version) });
        pruneReleases(m.version, from); prune(join(dataDir, "backups"), "update-", Number(env.UPDATE_BACKUP_KEEP || 5));
        return result({ status: "updated", from, to: m.version, detail: m.notesUrl || "", backup: relative(dataDir, saved) });
      }
      // 6. roll back
      try { await app.stop(); } catch {}
      // the old version must come back even if putting the databases back fails — say so, the restore point stays for a manual restore
      let restoreErr = "";
      try { restoreDbs(dataDir, saved); } catch (e) { restoreErr = ` — DATABASES NOT RESTORED (${String(e?.message || e).slice(0, 150)}), restore point kept at ${relative(dataDir, saved)}`; }
      await app.start(pkg.dir);
      const back = await app.selfCheck(from, before);
      save({ skip: [...new Set([...state().skip, m.version])] });
      rmSync(final, { recursive: true, force: true });
      // note: anything written to the new version during its self-check (at most SELFCHECK_WAIT_MS) is in the restore point's past and is gone after the rollback
      return result({ status: "rolled-back", from, to: m.version, detail: why + restoreErr + (back ? ` (and the old version's check says: ${back})` : ""), backup: relative(dataDir, saved) });
    } finally {
      running = false;
    }
  }

  return { active, check, run, state, setAuto: (on) => save({ auto: !!on }), get running() { return running; } };
}
