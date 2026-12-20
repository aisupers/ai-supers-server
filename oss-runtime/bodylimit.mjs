// How much request body the self-hosted server reads, decided before reading any of it (security review P1-2):
// main.mjs used to buffer the whole body (up to the upload limit, ~200 MB) before the app ever saw who was asking, so a few anonymous
// big POSTs could fill the memory. Now:
//   declared length > max            → 413 straight away, nothing read
//   declared length ≤ anon (1 MB)     → read, capped at anon (logins, activation, forms, JSON calls that carry their key in the body)
//   bigger, or chunked with no length → the full limit only for a caller whose credential header checks out (check() asks the app);
//                                        otherwise a declared big body is 413, a chunked one is cut off at anon
export async function bodyLimit(headers, check, { max, anon }) {
  const cl = headers["content-length"], len = cl === undefined ? NaN : Number(cl);
  if (Number.isFinite(len) && len > max) return { deny: 413 };
  if (Number.isFinite(len) && len <= anon) return { max: anon };
  if (await check()) return { max };
  return Number.isFinite(len) ? { deny: 413 } : { max: anon };
}
