// Module hooks (node:module register) so the wrangler-built worker runs in Node unchanged:
//   "cloudflare:workers" / "cloudflare:sockets" → the shims next to this file
//   .sql / .txt / .html / .md → a module whose default export is the text (wrangler's "Text" rule)
//   .bin → ArrayBuffer ("Data"), .wasm → WebAssembly.Module ("CompiledWasm")
const SHIM = { "cloudflare:workers": new URL("./cf-workers.mjs", import.meta.url).href, "cloudflare:sockets": new URL("./cf-sockets.mjs", import.meta.url).href };

export async function resolve(specifier, context, next) {
  if (SHIM[specifier]) return { url: SHIM[specifier], shortCircuit: true };
  return next(specifier, context);
}

export async function load(url, context, next) {
  const m = /\.(sql|txt|html|md|bin|wasm)$/i.exec(url.split("?")[0]);
  if (!m || !url.startsWith("file:")) return next(url, context);
  const { readFile } = await import("node:fs/promises");
  const buf = await readFile(new URL(url));
  const ext = m[1].toLowerCase();
  let source;
  if (ext === "bin") source = `const b = Buffer.from(${JSON.stringify(buf.toString("base64"))}, "base64"); export default b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);`;
  else if (ext === "wasm") source = `export default new WebAssembly.Module(Buffer.from(${JSON.stringify(buf.toString("base64"))}, "base64"));`;
  else source = `export default ${JSON.stringify(buf.toString("utf8"))};`;
  return { format: "module", source, shortCircuit: true };
}
