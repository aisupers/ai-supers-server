// #6933 phase 4: release signing / checking — shared by the publisher (scripts/oss-release.mjs) and the server's updater
// (oss-runtime/updater.mjs). A release = oss-<version>.tar.gz + a manifest signed with the release key (Ed25519) that
// carries the tarball's SHA-256. Anything that doesn't verify is refused: no signature, no install.
// The public key a server trusts is the one in ITS OWN installed package (oss-runtime/release-key.json), never one that
// comes with the download — so a new key only reaches servers inside a package signed by the old one.
import { createHash, createPublicKey, verify as edVerify, sign as edSign, createPrivateKey } from "node:crypto";

const SEMVER = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const B64U = /^[A-Za-z0-9_-]+$/;

/** Stable text that gets signed: the document without `sig`, keys sorted (one level — every value is a plain string / number / boolean). */
export function canonical(doc) {
  const o = {};
  for (const k of Object.keys(doc).filter((k) => k !== "sig").sort()) o[k] = doc[k];
  return JSON.stringify(o);
}
export const sha256Hex = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** raw 32-byte Ed25519 public key (base64url) → KeyObject */
export function publicKeyFromRaw(raw) {
  const b = Buffer.from(String(raw), "base64url");
  if (b.length !== 32) throw new Error("release key: not a 32-byte Ed25519 key");
  // SPKI header for Ed25519 + the raw key
  return createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), b]), format: "der", type: "spki" });
}
/** private key from the environment: PKCS8 DER in base64, or a PEM block. Never logged. */
export function privateKeyFromEnv(value) {
  const v = String(value || "").trim();
  if (!v) throw new Error("no release private key in the environment");
  const key = v.includes("-----BEGIN") ? createPrivateKey(v) : createPrivateKey({ key: Buffer.from(v, "base64"), format: "der", type: "pkcs8" });
  if (key.asymmetricKeyType !== "ed25519") throw new Error("release private key is not Ed25519");
  return key;
}
export function rawPublicOf(privateKey) {
  const der = createPublicKey(privateKey).export({ format: "der", type: "spki" });
  return Buffer.from(der).subarray(-32).toString("base64url");
}
export function signDoc(doc, privateKey) {
  return { ...doc, sig: edSign(null, Buffer.from(canonical(doc)), privateKey).toString("base64url") };
}
export function signBytes(bytes, privateKey) { return edSign(null, bytes, privateKey).toString("base64url"); }

/** Returns the manifest if shape + signature are right, otherwise an error string (shown to the owner, so plain words). */
export function verifyManifest(m, rawPublicKey, { allowHttp = false } = {}) {
  if (!m || typeof m !== "object" || Array.isArray(m)) return "manifest: unknown format";
  if (m.v !== 1 || m.type !== "oss-release") return "manifest: unknown format";
  if (!SEMVER.test(String(m.version))) return "manifest: bad version";
  if (!HEX64.test(String(m.sha256))) return "manifest: bad package hash";
  if (!HEX64.test(String(m.filesSha256 || ""))) return "manifest: bad file-list hash";
  if (!/^oss-\d{1,4}\.\d{1,4}\.\d{1,4}\.tar\.gz$/.test(String(m.tarball))) return "manifest: bad package name";
  if (m.url !== undefined && !(allowHttp ? /^https?:\/\//.test(String(m.url)) : /^https:\/\//.test(String(m.url)))) return "manifest: package address must be https";
  if (typeof m.sig !== "string" || !B64U.test(m.sig) || m.sig.length < 80 || m.sig.length > 100) return "manifest: missing signature";
  for (const [k, x] of Object.entries(m)) if (x !== null && typeof x === "object") return "manifest: unexpected field " + k;   // canonical() is one level deep
  let ok = false;
  try { ok = edVerify(null, Buffer.from(canonical(m)), publicKeyFromRaw(rawPublicKey), Buffer.from(m.sig, "base64url")); } catch { ok = false; }
  return ok ? m : "manifest: signature does not match the publisher key";
}
/** tarball bytes must hash to what the signed manifest says */
export function verifyTarball(bytes, m) {
  return sha256Hex(bytes) === m.sha256 ? null : "package: hash does not match the signed manifest";
}
export const semverParts = (v) => String(v).split(".").map(Number);
export function isNewer(a, b) { const x = semverParts(a), y = semverParts(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; }
/** "big version" = the first or second number goes up, or the publisher marked it (--major). Drives the update e-mail. */
export function isMajor(from, to, flagged = false) { const x = semverParts(from), y = semverParts(to); return !!flagged || y[0] > x[0] || (y[0] === x[0] && y[1] > x[1]); }
