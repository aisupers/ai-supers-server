#!/usr/bin/env node
// Full self-check on the server itself (the public /__selfcheck only says ok / not ok):
//   docker exec ai-supers node oss-runtime/selfcheck-cli.mjs        (add --en for English)
const en = process.argv.includes("--en");
const port = Number(process.env.PORT || 8080);
try {
  const r = await (await fetch(`http://127.0.0.1:${port}/__selfcheck`)).json();
  const L = (x) => (x ? (en ? x.en : x.zh) : "");
  console.log(`${r.ok ? (en ? "OK" : "正常") : (en ? "NOT OK" : "有问题")} · ${en ? "version" : "版本"} ${r.version}`);
  for (const x of r.items || []) {
    console.log(`${{ ok: "✓", warn: "!", fail: "✕" }[x.status] || "?"} ${L(x.title)}: ${L(x.detail)}`);
    if (x.fix && x.status !== "ok") console.log(`    ${en ? "how to fix" : "怎么修"}: ${L(x.fix)}`);
  }
  process.exit(r.ok ? 0 : 1);
} catch (e) { console.error((en ? "The app does not answer on port " : "程序没在端口上回应：") + port, e?.message || ""); process.exit(2); }
