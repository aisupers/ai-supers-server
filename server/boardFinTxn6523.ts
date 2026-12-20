import { FIN_CATEGORIES } from "./boardFinance";
export const TXN_EXTRA: {
    k: string;
    zh: string;
    en: string;
    income?: boolean;
}[] = [
    { k: "rent", zh: "房租", en: "Rent" },
    { k: "vehicle", zh: "车辆/车险", en: "Vehicle & insurance" },
    { k: "bank_fee", zh: "利息/银行费用", en: "Interest & bank fees" },
    { k: "transfer", zh: "内部转账", en: "Internal transfer" },
    { k: "groceries", zh: "买菜/日用", en: "Groceries & household" },
    { k: "shopping", zh: "购物", en: "Shopping" },
    { k: "utilities", zh: "水电网话费", en: "Utilities & phone" },
    { k: "health", zh: "医疗健康", en: "Health & medical" },
    { k: "insurance", zh: "保险（非车）", en: "Insurance (non-auto)" },
    { k: "entertain", zh: "娱乐/会员", en: "Entertainment & memberships" },
    { k: "education", zh: "教育/孩子", en: "Education & kids" },
    { k: "home", zh: "家居/维修", en: "Home & repairs" },
    { k: "tax", zh: "税费/政府", en: "Taxes & government" },
    { k: "cash", zh: "取现", en: "Cash withdrawal" },
    { k: "loan", zh: "贷款还款", en: "Loan payments" },
    { k: "personal_care", zh: "理发/个人护理", en: "Haircut & personal care" },
    { k: "professional", zh: "会计/律师/专业服务", en: "Accounting, legal & professional" },
    { k: "lend", zh: "借款往来", en: "Personal loans (in / out)" },
    { k: "donation", zh: "捐款", en: "Donations" },
    { k: "inc_airbnb", zh: "Airbnb 收入", en: "Airbnb income", income: true },
    { k: "inc_warehouse", zh: "仓库收入", en: "Warehouse income", income: true },
    { k: "inc_other", zh: "其他收入", en: "Other income", income: true },
    { k: "uncat", zh: "待分类", en: "Uncategorized" },
];
export const TXN_CATEGORIES = [...FIN_CATEGORIES.filter((c) => c.k !== "other"), ...TXN_EXTRA.filter((c) => c.k !== "uncat"), FIN_CATEGORIES.find((c) => c.k === "other")!, TXN_EXTRA.find((c) => c.k === "uncat")!];
export const TXN_CAT_KEYS = TXN_CATEGORIES.map((c) => c.k);
export const txnCatZh = (k: string) => TXN_CATEGORIES.find((c) => c.k === k)?.zh || "待分类";
const ALIAS: Record<string, string> = { 车辆: "vehicle", 车险: "vehicle", 房租: "rent", 租金: "rent", 银行: "bank_fee", 手续费: "bank_fee", 转账: "transfer", 服务器: "cloud", 云: "cloud", 软件: "software", 域名: "domain", 餐饮: "meals", 办公: "office", 加油: "fuel", 交通: "fuel", 维修: "repair", 仓库: "warehouse", 垫付: "advance", Airbnb: "inc_airbnb", 仓库收入: "inc_warehouse", 收入: "inc_other" };
export function txnCatOf(v: unknown): string {
    const s = String(v ?? "").trim();
    if (!s)
        return "";
    if (TXN_CAT_KEYS.includes(s))
        return s;
    const hit = TXN_CATEGORIES.find((c) => c.zh === s || c.en.toLowerCase() === s.toLowerCase());
    if (hit)
        return hit.k;
    for (const [k, v2] of Object.entries(ALIAS))
        if (s.includes(k))
            return v2;
    return "";
}
export function partyKey(desc: string): string {
    return String(desc || "").toLowerCase().replace(/[#*]\s*\w+/g, " ").replace(/\b\d[\d\-\/.:]*\b/g, " ").replace(/\b(pos|ach|debit|credit|purchase|payment|online|recurring|card|visa|mc|ppd|web|id|co|inc|llc)\b/g, " ")
        .replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}
const RULES: [
    RegExp,
    string,
    "in" | "out" | "any"
][] = [
    [/payment from (chk|sav)|(mobile|online) banking (payment|transfer) to (crd|chk|sav)|payment to crd|credit card (bill )?payment|card ?member ?serv|autopay|payment - thank you|thank you for your payment|transfer (to|from) (chk|sav)/i, "transfer", "any"],
    [/airbnb/i, "inc_airbnb", "in"],
    [/state ?farm|geico|progressive|allstate|dmv|toll ?way|ez ?tag|hctra/i, "vehicle", "out"],
    [/\brent\b|lease|apartment|property mgmt|realty|房租/i, "rent", "out"],
    [/cloudflare|contabo|ovh|hetzner|digitalocean|linode|vultr|aws|amazon web services|google \*?cloud|gcp|azure|vercel|netlify/i, "cloud", "out"],
    [/anthropic|claude\.ai|openai|chatgpt|github|notion|figma|slack|zoom|google \*?(workspace|gsuite)|microsoft|adobe|dropbox|1password|heygen|minimax/i, "software", "out"],
    [/namecheap|godaddy|porkbun|name\.com|dynadot|domain/i, "domain", "out"],
    [/\b(fee|service charge|overdraft|wire fee|monthly maintenance|interest)\b/i, "bank_fee", "out"],
    [/shell|exxon|chevron|valero|texaco|buc-?ee|uber|lyft|parking|airlines?|marriott|hilton/i, "fuel", "out"],
    [/home ?depot|lowe'?s|uline|harbor freight|grainger/i, "warehouse", "out"],
    [/salon|barber|hair ?cut|nail spa|\bspa\b/i, "personal_care", "out"],
    [/accounting|\bcpa\b|tax (prep|service)|law (firm|office)|attorney|legal(zoom)?\b|notary|corporate filings|registered agent/i, "professional", "out"],
    [/transfer|zelle to|online banking transfer|xfer/i, "transfer", "any"],
];
const PLAID_MAP: [
    RegExp,
    string
][] = [
    [/^RENT_AND_UTILITIES_RENT/, "rent"], [/^TRANSFER_/, "transfer"], [/^BANK_FEES/, "bank_fee"], [/^LOAN_PAYMENTS_CAR/, "vehicle"],
    [/^TRANSPORTATION_GAS|^TRANSPORTATION_PARKING|^TRAVEL/, "fuel"], [/^FOOD_AND_DRINK/, "meals"], [/^INCOME/, "inc_other"],
    [/^GENERAL_SERVICES_INSURANCE/, "vehicle"], [/^GENERAL_MERCHANDISE_OFFICE/, "office"],
];
export function txnAutoCat(desc: string, cents: number, plaidCat: string, learned: Map<string, string>): {
    cat: string;
    src: "learned" | "rule" | "plaid" | "none";
} {
    const k = partyKey(desc);
    const l = k ? learned.get(k) : undefined;
    if (l && TXN_CAT_KEYS.includes(l))
        return { cat: l, src: "learned" };
    const dir = cents > 0 ? "in" : "out";
    for (const [re, cat, d] of RULES)
        if ((d === "any" || d === dir) && re.test(desc))
            return { cat, src: "rule" };
    if (dir === "in" && /^LOAN_PAYMENTS/.test(plaidCat || ""))
        return { cat: "transfer", src: "plaid" };
    for (const [re, cat] of PLAID_MAP)
        if (re.test(plaidCat || "")) {
            if (cat === "inc_other" && dir === "out")
                break;
            return { cat, src: "plaid" };
        }
    if (dir === "in")
        return { cat: "inc_other", src: "none" };
    return { cat: "uncat", src: "none" };
}
export type LearnedRule = {
    cat: string;
    merchant: string;
    sub: string;
    owner: string;
    conf: number;
    src: string;
    splitCap?: number;
    splitRest?: string;
    tags?: string;
};
export function txnAutoCatFull(desc: string, cents: number, plaidCat: string, rules: Map<string, LearnedRule>): {
    cat: string;
    src: "learned" | "rule" | "plaid" | "none";
    merchant: string;
    sub: string;
    owner: string;
    conf: number;
    by: string;
    splits: string;
    tags: string;
} {
    const k = partyKey(desc), r = k ? rules.get(k) : undefined;
    const under = !!(r && (r.splitCap || 0) > 0 && r.splitRest && TXN_CAT_KEYS.includes(r.splitRest) && Math.abs(cents) < (r.splitCap || 0));
    if (r && TXN_CAT_KEYS.includes(r.cat))
        return { cat: under ? r.splitRest! : r.cat, src: "learned", merchant: r.merchant, sub: r.sub, owner: r.owner, conf: r.conf, by: "rule:" + (r.src || "user"), splits: under ? "" : txnSplit(cents, r.cat, r.splitCap || 0, r.splitRest || ""), tags: r.tags || "" };
    const c = txnAutoCat(desc, cents, plaidCat, new Map());
    return { ...c, merchant: "", sub: "", owner: "", conf: c.src === "rule" ? 0.9 : c.src === "plaid" ? 0.7 : 0, by: c.src === "rule" ? "builtin" : c.src === "plaid" ? "plaid" : "", splits: "", tags: "" };
}
export function txnSplit(cents: number, cat: string, cap: number, rest: string): string {
    if (!(cap > 0) || !rest || !TXN_CAT_KEYS.includes(rest) || Math.abs(cents) <= cap)
        return "";
    const sg = Math.sign(cents);
    return JSON.stringify([{ cat, cents: sg * cap }, { cat: rest, cents: cents - sg * cap }]);
}
export function txnParts(t: {
    amount_cents: unknown;
    category: unknown;
    splits?: unknown;
}): {
    cat: string;
    cents: number;
}[] {
    const whole = [{ cat: String(t.category || "uncat"), cents: Number(t.amount_cents) }];
    if (!t.splits)
        return whole;
    try {
        const ps = (JSON.parse(String(t.splits)) as any[]).map((p) => ({ cat: String(p.cat), cents: Math.round(Number(p.cents)) }));
        return ps.length && ps.every((p) => TXN_CAT_KEYS.includes(p.cat) && Number.isFinite(p.cents)) && ps.reduce((a, p) => a + p.cents, 0) === whole[0].cents ? ps : whole;
    }
    catch {
        return whole;
    }
}
export const FIN_TAGS: Record<string, string> = { airbnb: "爱彼迎相关" };
export async function learnedRulesOf(db: D1Database, person: number): Promise<Map<string, LearnedRule>> {
    const rs = (((await db.prepare("SELECT party_key, category, merchant, sub, owner_kind, confidence, rule_src, split_cap, split_rest, tags FROM ws_fin_txn_rules WHERE owner_member = ? LIMIT 5000").bind(person).all()) as any).results || []) as any[];
    return new Map(rs.map((r) => [String(r.party_key), { cat: String(r.category), merchant: String(r.merchant || ""), sub: String(r.sub || ""), owner: String(r.owner_kind || ""), conf: r.confidence == null ? 1 : Number(r.confidence), src: String(r.rule_src || "user"), splitCap: Number(r.split_cap || 0), splitRest: String(r.split_rest || ""), tags: String(r.tags || "") }]));
}
export async function learnedOf(db: D1Database, person: number): Promise<Map<string, string>> {
    const rs = (((await db.prepare("SELECT party_key, category FROM ws_fin_txn_rules WHERE owner_member = ? LIMIT 2000").bind(person).all()) as any).results || []) as any[];
    return new Map(rs.map((r) => [String(r.party_key), String(r.category)]));
}
export type InTxn = {
    ext: string;
    day: string;
    description: string;
    cents: number;
    currency: string;
    account: string;
    plaidCat?: string;
    src: "plaid" | "manual" | "import" | "mercury";
    category?: string;
    note?: string;
    tags?: string;
};
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
const dayDiff = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
export async function txnIngest(db: D1Database, person: number, txns: InTxn[], company: string, now: number): Promise<{
    added: number;
    dup: number;
    matched: number;
    ids: string[];
}> {
    const learned = await learnedRulesOf(db, person);
    let added = 0, dup = 0;
    const fresh: {
        id: string;
        t: InTxn;
    }[] = [];
    for (let i = 0; i < txns.length; i += 100) {
        const part = txns.slice(i, i + 100).map((t) => ({ id: rid(), t }));
        const rs: any[] = await db.batch(part.map(({ id, t }) => {
            const c = t.category ? { cat: t.category, src: "manual", merchant: "", sub: "", owner: "", conf: 1, by: "user", splits: "", tags: t.tags || "" } : txnAutoCatFull(t.description, t.cents, t.plaidCat || "", learned);
            return db.prepare("INSERT OR IGNORE INTO ws_fin_txns (id, owner_member, ext_id, day, description, amount_cents, currency, account, company, imported_at, category, cat_src, src, note, merchant, sub, owner_kind, confidence, confirmed_by, splits, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
                .bind(id, person, t.ext, t.day, t.description, t.cents, t.currency, t.account, company, now, c.cat, c.src, t.src, t.note || "", c.merchant, c.sub, c.owner, c.conf, c.by, c.splits, c.tags);
        }));
        part.forEach((p, j) => { if (Number(rs[j]?.meta?.changes)) {
            added++;
            fresh.push(p);
        }
        else
            dup++; });
    }
    const cands = ((((await db.prepare("SELECT id, day, amount_cents, currency, category FROM ws_fin_receipts WHERE owner_member = ? AND deleted_at IS NULL AND txn_id IS NULL AND amount_cents IS NOT NULL AND day IS NOT NULL LIMIT 5000").bind(person).all()) as any).results || []) as any[]);
    const links: [
        string,
        string,
        string
    ][] = [];
    for (const { id, t } of fresh.filter((f) => f.t.cents < 0)) {
        const hit = cands.filter((r) => Number(r.amount_cents) === -t.cents && r.currency === t.currency && dayDiff(r.day, t.day) <= 4).sort((p, q) => dayDiff(p.day, t.day) - dayDiff(q.day, t.day))[0];
        if (!hit)
            continue;
        cands.splice(cands.indexOf(hit), 1);
        links.push([id, hit.id, String(hit.category || "")]);
    }
    for (let i = 0; i < links.length; i += 50)
        await db.batch(links.slice(i, i + 50).flatMap(([tid, rid2, cat]) => [
            db.prepare("UPDATE ws_fin_txns SET receipt_id = ?, category = CASE WHEN cat_src = 'manual' OR ? = '' THEN category ELSE ? END, cat_src = CASE WHEN cat_src = 'manual' OR ? = '' THEN cat_src ELSE 'receipt' END WHERE id = ? AND owner_member = ? AND receipt_id IS NULL").bind(rid2, cat, cat, cat, tid, person),
            db.prepare("UPDATE ws_fin_receipts SET txn_id = ? WHERE id = ? AND owner_member = ? AND txn_id IS NULL").bind(tid, rid2, person),
        ]));
    if (added)
        await txnAutoLink(db, person, now).catch((e) => console.error("[fin autolink]", String(e?.message || e).slice(0, 120)));
    return { added, dup, matched: links.length, ids: fresh.map((f) => f.id) };
}
export function txnPerson(desc: string): string {
    const m = String(desc || "").match(/\b(?:zelle|venmo|cash ?app|paypal)\b[^a-z]*(?:payment|transfer)?\s*(?:to|from)\s+(.+?)(?:\s+for\s+"|;|\s+conf\b|\s+conf#|\s+id[:#]|$)/i);
    return m ? m[1].toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60) : "";
}
type LinkRow = {
    id: string;
    day: string;
    cents: number;
    account: string;
    desc: string;
    cat: string;
};
const dd = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
export function txnLinkPlan(rows: LinkRow[]): {
    transfer: string[];
    lend: string[];
    open: [
        string,
        number
    ][];
} {
    const transfer = new Set<string>();
    const free = rows.filter((r) => r.cat !== "transfer");
    for (const a of free) {
        if (transfer.has(a.id) || a.cents >= 0)
            continue;
        const b = free.find((x) => !transfer.has(x.id) && x.cents === -a.cents && x.account !== a.account && !!x.account && !!a.account && dd(x.day, a.day) <= 3);
        if (b) {
            transfer.add(a.id);
            transfer.add(b.id);
        }
    }
    const lend = new Set<string>(), open: [
        string,
        number
    ][] = [];
    const byP = new Map<string, LinkRow[]>();
    for (const r of rows) {
        if (transfer.has(r.id))
            continue;
        const p = txnPerson(r.desc);
        if (p)
            byP.set(p, [...(byP.get(p) || []), r]);
    }
    for (const list of byP.values()) {
        const ins = list.filter((r) => r.cents > 0), outs = list.filter((r) => r.cents < 0);
        if (!ins.length || !outs.length)
            continue;
        list.forEach((r) => lend.add(r.id));
        const tin = ins.reduce((a, r) => a + r.cents, 0), tout = -outs.reduce((a, r) => a + r.cents, 0);
        if (tin !== tout) {
            const last = [...list].sort((p, q) => p.day.localeCompare(q.day)).pop()!;
            open.push([last.id, tin - tout]);
        }
    }
    return { transfer: [...transfer], lend: [...lend], open };
}
export async function txnAutoLink(db: D1Database, person: number, now = Date.now()): Promise<{
    transfer: number;
    lend: number;
}> {
    const since = new Date(now - 400 * 86400000).toISOString().slice(0, 10);
    const rs = (((await db.prepare("SELECT id, day, amount_cents, account, description, category FROM ws_fin_txns WHERE owner_member = ? AND deleted_at IS NULL AND day >= ? AND confirmed_by NOT IN ('user', 'rule:user') AND currency = 'USD' LIMIT 5000").bind(person, since).all()) as any).results || []) as any[];
    const plan = txnLinkPlan(rs.map((r) => ({ id: String(r.id), day: String(r.day), cents: Number(r.amount_cents), account: String(r.account || ""), desc: String(r.description || ""), cat: String(r.category || "") })));
    const st: D1PreparedStatement[] = [];
    for (const id of plan.transfer)
        st.push(db.prepare("UPDATE ws_fin_txns SET category = 'transfer', cat_src = 'pair', confidence = 0.9, confirmed_by = 'pair' WHERE id = ? AND owner_member = ? AND confirmed_by NOT IN ('user', 'rule:user')").bind(id, person));
    const openOf = new Map(plan.open);
    for (const id of plan.lend)
        st.push(db.prepare("UPDATE ws_fin_txns SET category = 'lend', cat_src = 'pair', confidence = 0.8, confirmed_by = 'pair', lend_open = ? WHERE id = ? AND owner_member = ? AND confirmed_by NOT IN ('user', 'rule:user')").bind(openOf.has(id) ? openOf.get(id)! : null, id, person));
    for (let i = 0; i < st.length; i += 100)
        await db.batch(st.slice(i, i + 100));
    return { transfer: plan.transfer.length, lend: plan.lend.length };
}
export async function txnUncatList(db: D1Database, person: number, limit = 50, since = ""): Promise<{
    id: string;
    short: string;
    day: string;
    party: string;
    amount: number;
    currency: string;
    guess: string;
    guessName: string;
}[]> {
    const rs = (((await db.prepare("SELECT id, day, description, merchant, amount_cents, currency FROM ws_fin_txns WHERE owner_member = ? AND deleted_at IS NULL AND category = 'uncat' AND day >= ? ORDER BY day DESC LIMIT ?").bind(person, since, Math.max(1, Math.min(200, limit))).all()) as any).results || []) as any[];
    return rs.map((r) => {
        const desc = String(r.description || ""), g = txnGuess(desc, Number(r.amount_cents));
        return { id: String(r.id), short: String(r.id).slice(0, 6), day: String(r.day), party: String(r.merchant || "") || txnPerson(desc) || desc.slice(0, 40), amount: Number(r.amount_cents) / 100, currency: String(r.currency || "USD"), guess: g, guessName: g ? txnCatZh(g) : "" };
    });
}
export function txnGuess(desc: string, cents: number): string {
    const d = desc.toLowerCase();
    if (cents > 0)
        return /refund|return/.test(d) ? "inc_other" : "";
    const G: [
        RegExp,
        string
    ][] = [[/restaurant|cafe|coffee|starbucks|mcdonald|pizza|grill|kitchen|sushi|bbq|bakery|doordash|ubereats|grubhub/, "meals"], [/walmart|target|costco|h-?e-?b|kroger|99 ranch|aldi|whole foods|trader joe/, "groceries"], [/amazon|amzn|ebay|temu|shein/, "shopping"], [/cvs|walgreens|pharmacy|clinic|dental|medical|hospital/, "health"], [/netflix|spotify|youtube|disney|hulu|apple\.com/, "entertain"], [/at&t|verizon|t-?mobile|comcast|xfinity|electric|energy|water|gas co|centerpoint|reliant/, "utilities"], [/irs|tax|dmv|county|state of/, "tax"], [/atm|withdraw/, "cash"]];
    for (const [re, k] of G)
        if (re.test(d) && TXN_CAT_KEYS.includes(k))
            return k;
    return "";
}
export async function txnModify(db: D1Database, person: number, txns: InTxn[]): Promise<number> {
    let n = 0;
    for (let i = 0; i < txns.length; i += 100) {
        const rs: any[] = await db.batch(txns.slice(i, i + 100).map((t) => db.prepare("UPDATE ws_fin_txns SET day = ?, description = ?, amount_cents = ?, currency = ?, account = ? WHERE owner_member = ? AND ext_id = ? AND deleted_at IS NULL").bind(t.day, t.description, t.cents, t.currency, t.account, person, t.ext)));
        n += rs.reduce((a, r) => a + Number(r?.meta?.changes || 0), 0);
    }
    return n;
}
export async function txnRemoveExt(db: D1Database, person: number, exts: string[], now: number): Promise<number> {
    let n = 0;
    for (let i = 0; i < exts.length; i += 100) {
        const rs: any[] = await db.batch(exts.slice(i, i + 100).map((e) => db.prepare("UPDATE ws_fin_txns SET deleted_at = ? WHERE owner_member = ? AND ext_id = ? AND deleted_at IS NULL").bind(now, person, e)));
        n += rs.reduce((a, r) => a + Number(r?.meta?.changes || 0), 0);
    }
    return n;
}
export async function txnSetCat(db: D1Database, person: number, id: string, cat: string, learn: boolean, now: number): Promise<{
    changed: number;
}> {
    const t: any = await db.prepare("SELECT id, description FROM ws_fin_txns WHERE id = ? AND owner_member = ? AND deleted_at IS NULL").bind(id, person).first();
    if (!t)
        return { changed: 0 };
    await db.prepare("UPDATE ws_fin_txns SET category = ?, cat_src = 'manual', confidence = 1, confirmed_by = 'user', splits = '' WHERE id = ? AND owner_member = ?").bind(cat, id, person).run();
    let changed = 1;
    const k = partyKey(String(t.description || ""));
    if (learn && k) {
        await db.prepare("INSERT INTO ws_fin_txn_rules (owner_member, party_key, category, updated_at, confidence, rule_src) VALUES (?, ?, ?, ?, 1, 'user') ON CONFLICT(owner_member, party_key) DO UPDATE SET category = excluded.category, updated_at = excluded.updated_at, confidence = 1, rule_src = 'user'").bind(person, k, cat, now).run();
        const others = (((await db.prepare("SELECT id, description FROM ws_fin_txns WHERE owner_member = ? AND deleted_at IS NULL AND cat_src != 'manual' AND id != ? LIMIT 5000").bind(person, id).all()) as any).results || []) as any[];
        const same = others.filter((o) => partyKey(String(o.description || "")) === k).map((o) => String(o.id));
        for (let i = 0; i < same.length; i += 100)
            await db.batch(same.slice(i, i + 100).map((oid) => db.prepare("UPDATE ws_fin_txns SET category = ?, cat_src = 'learned', confidence = 1, confirmed_by = 'rule:user' WHERE id = ? AND owner_member = ? AND cat_src != 'manual'").bind(cat, oid, person)));
        changed += same.length;
    }
    return { changed };
}
export async function parseLedgerCsv(rows: string[][]): Promise<{
    kind: "expense" | "income";
    txns: InTxn[];
    skipped: number;
}> {
    if (rows.length < 1)
        throw new Error("CSV 是空的");
    const h = rows[0].map((c) => c.trim());
    const col = (...ns: string[]) => h.findIndex((c) => ns.some((n) => c.startsWith(n)));
    const income = col("来源") >= 0 && col("类别") < 0;
    const iDay = col("日期"), iCat = income ? col("来源") : col("类别"), iItem = col("项目"), iAmt = col("金额"), iAcct = income ? col("到账账户") : col("付款方式"), iRef = col("凭证"), iNote = col("备注");
    if (iDay < 0 || iAmt < 0 || iItem < 0)
        throw new Error("看不出是老台账（要有 日期 / 项目 / 金额USD 三列）");
    const txns: InTxn[] = [];
    let skipped = 0;
    for (const r of rows.slice(1, 5001)) {
        const g = (i: number) => (i >= 0 ? String(r[i] ?? "").trim() : "");
        const day = /^\d{4}-\d{2}-\d{2}$/.test(g(iDay)) ? g(iDay) : "";
        const n = Number(g(iAmt).replace(/[$,\s]/g, ""));
        if (!day || !Number.isFinite(n) || n === 0) {
            skipped++;
            continue;
        }
        const cents = Math.round(Math.abs(n) * 100) * (income ? 1 : -1), desc = g(iItem).slice(0, 200);
        const raw = ["ledger", income ? "in" : "out", day, cents, desc, g(iRef)].join("|");
        const ext = "ledger:" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw))), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
        const cat = txnCatOf(g(iCat)) || (income ? txnCatOf(desc) || "inc_other" : "");
        txns.push({ ext, day, description: desc, cents, currency: "USD", account: g(iAcct).slice(0, 60), src: "import", category: cat || undefined, note: [g(iRef), g(iNote)].filter(Boolean).join(" · ").slice(0, 300) });
    }
    return { kind: income ? "income" : "expense", txns, skipped };
}
export async function txnReport(db: D1Database, person: number, year: string, company?: string): Promise<{
    year: string;
    months: {
        month: string;
        income: number;
        expense: number;
        net: number;
    }[];
    byCategory: {
        category: string;
        name: string;
        income: boolean;
        total: number;
        count: number;
        months: Record<string, number>;
    }[];
    income: number;
    expense: number;
    net: number;
    uncat: number;
    otherCurrency: number;
}> {
    const conds = ["owner_member = ?", "deleted_at IS NULL", "day >= ?", "day <= ?"], binds: unknown[] = [person, `${year}-01-01`, `${year}-12-31`];
    if (company) {
        conds.push("company = ?");
        binds.push(company);
    }
    const rs = (((await db.prepare(`SELECT day, amount_cents, currency, category, splits FROM ws_fin_txns WHERE ${conds.join(" AND ")} LIMIT 20000`).bind(...binds).all()) as any).results || []) as any[];
    const months = new Map<string, {
        income: number;
        expense: number;
    }>(), cats = new Map<string, {
        total: number;
        count: number;
        months: Record<string, number>;
    }>();
    let otherCurrency = 0, uncat = 0;
    for (const r of rs) {
        if (String(r.currency) !== "USD") {
            otherCurrency++;
            continue;
        }
        const m = String(r.day).slice(0, 7);
        if (String(r.category || "uncat") === "uncat")
            uncat++;
        for (const { cat: k, cents: c } of txnParts(r)) {
            if (k === "transfer" || k === "lend")
                continue;
            const mm = months.get(m) || { income: 0, expense: 0 };
            if (c > 0)
                mm.income += c;
            else
                mm.expense += -c;
            months.set(m, mm);
            const cc = cats.get(k) || { total: 0, count: 0, months: {} };
            cc.total += c;
            cc.count++;
            cc.months[m] = (cc.months[m] || 0) + c;
            cats.set(k, cc);
        }
    }
    const ms = [...months.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([month, v]) => ({ month, income: v.income / 100, expense: v.expense / 100, net: (v.income - v.expense) / 100 }));
    const inc = ms.reduce((a, m) => a + m.income, 0), exp = ms.reduce((a, m) => a + m.expense, 0);
    const byCategory = [...cats.entries()].map(([k, v]) => ({ category: k, name: txnCatZh(k), income: !!TXN_EXTRA.find((x) => x.k === k)?.income, total: v.total / 100, count: v.count, months: Object.fromEntries(Object.entries(v.months).map(([m, n]) => [m, n / 100])) }))
        .sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
    return { year, months: ms, byCategory, income: Math.round(inc * 100) / 100, expense: Math.round(exp * 100) / 100, net: Math.round((inc - exp) * 100) / 100, uncat, otherCurrency };
}
export const TXN_EXPORT_HEAD = ["日期 Date", "描述 Description", "金额 Amount", "币种 Currency", "类别 Category", "账户 Account", "公司 Company", "来源 Source", "有票据 Receipt", "备注 Note"];
export async function txnExportRows(db: D1Database, person: number, from: string, to: string, company?: string): Promise<(string | number)[][]> {
    const conds = ["owner_member = ?", "deleted_at IS NULL", "day >= ?", "day <= ?"], binds: unknown[] = [person, from, to];
    if (company) {
        conds.push("company = ?");
        binds.push(company);
    }
    const rs = (((await db.prepare(`SELECT * FROM ws_fin_txns WHERE ${conds.join(" AND ")} ORDER BY day, imported_at LIMIT 20000`).bind(...binds).all()) as any).results || []) as any[];
    const SRC: Record<string, string> = { plaid: "银行自动", manual: "手动", import: "老台账", mercury: "Mercury CSV" };
    return rs.map((r) => [String(r.day), String(r.description), Number(r.amount_cents) / 100, String(r.currency), txnParts(r).map((p, _, ps) => ps.length > 1 ? `${txnCatZh(p.cat)} ${Math.abs(p.cents) / 100}` : txnCatZh(p.cat)).join(" / "), String(r.account || ""), String(r.company || ""), SRC[String(r.src || "mercury")] || String(r.src || ""), r.receipt_id ? "是" : "", String(r.note || "")]);
}
export const FIN_LANGS = ["zh", "zh-hant", "en", "ja", "ko", "es", "vi", "de", "fr", "it", "pt", "uk"] as const;
export type FinLang = (typeof FIN_LANGS)[number];
export function finLangOf(v: unknown): FinLang {
    const t = String(v ?? "").toLowerCase().replace("_", "-");
    if (t.startsWith("zh"))
        return /hant|tw|hk|mo/.test(t) ? "zh-hant" : "zh";
    const b = t.slice(0, 2) as FinLang;
    return (FIN_LANGS as readonly string[]).includes(b) ? b : "en";
}
const CAT_NAMES: Record<string, string[]> = {
    fuel: ["加油/交通", "加油/交通", "Fuel & transport", "燃料・交通", "주유·교통", "Combustible y transporte", "Nhiên liệu & đi lại", "Kraftstoff & Fahrten", "Carburant et transport", "Carburante e trasporti", "Combustível e transporte", "Пальне та транспорт"],
    meals: ["餐饮", "餐飲", "Meals", "飲食", "식비", "Comidas", "Ăn uống", "Verpflegung", "Repas", "Pasti", "Refeições", "Харчування"],
    warehouse: ["仓库物资", "倉庫物資", "Warehouse supplies", "倉庫用品", "창고 용품", "Suministros de almacén", "Vật tư kho", "Lagerbedarf", "Fournitures d'entrepôt", "Forniture di magazzino", "Suprimentos de armazém", "Складські матеріали"],
    office: ["办公用品", "辦公用品", "Office supplies", "事務用品", "사무용품", "Material de oficina", "Văn phòng phẩm", "Bürobedarf", "Fournitures de bureau", "Cancelleria", "Material de escritório", "Канцтовари"],
    cloud: ["服务器与云", "伺服器與雲", "Servers & cloud", "サーバー・クラウド", "서버·클라우드", "Servidores y nube", "Máy chủ & đám mây", "Server & Cloud", "Serveurs et cloud", "Server e cloud", "Servidores e nuvem", "Сервери та хмара"],
    software: ["软件订阅", "軟體訂閱", "Software subscriptions", "ソフトウェア購読", "소프트웨어 구독", "Suscripciones de software", "Thuê bao phần mềm", "Software-Abos", "Abonnements logiciels", "Abbonamenti software", "Assinaturas de software", "Підписки на ПЗ"],
    domain: ["域名", "網域", "Domains", "ドメイン", "도메인", "Dominios", "Tên miền", "Domains", "Noms de domaine", "Domini", "Domínios", "Домени"],
    repair: ["维修", "維修", "Repairs", "修理", "수리", "Reparaciones", "Sửa chữa", "Reparaturen", "Réparations", "Riparazioni", "Reparos", "Ремонт"],
    advance: ["替客户垫付", "替客戶墊付", "Paid on behalf of a client", "顧客の立替", "고객 대납", "Pagado por cuenta de un cliente", "Trả hộ khách hàng", "Für Kunden ausgelegt", "Avancé pour un client", "Anticipato per un cliente", "Pago em nome de cliente", "Сплачено за клієнта"],
    rent: ["房租", "房租", "Rent", "家賃", "임대료", "Alquiler", "Tiền thuê", "Miete", "Loyer", "Affitto", "Aluguel", "Оренда"],
    vehicle: ["车辆/车险", "車輛/車險", "Vehicle & insurance", "車両・保険", "차량·보험", "Vehículo y seguro", "Xe & bảo hiểm", "Fahrzeug & Versicherung", "Véhicule et assurance", "Veicolo e assicurazione", "Veículo e seguro", "Авто та страхування"],
    bank_fee: ["利息/银行费用", "利息/銀行費用", "Interest & bank fees", "銀行手数料", "은행 수수료", "Comisiones bancarias", "Phí ngân hàng", "Bankgebühren", "Frais bancaires", "Commissioni bancarie", "Tarifas bancárias", "Банківські комісії"],
    personal_care: ["理发/个人护理", "理髮/個人護理", "Haircut & personal care", "理容・パーソナルケア", "미용·개인 관리", "Peluquería y cuidado personal", "Cắt tóc & chăm sóc cá nhân", "Friseur & Körperpflege", "Coiffure et soins personnels", "Parrucchiere e cura personale", "Cabeleireiro e cuidados pessoais", "Перукарня та догляд"],
    professional: ["会计/律师/专业服务", "會計/律師/專業服務", "Accounting, legal & professional", "会計・弁護士・専門サービス", "회계·법률·전문 서비스", "Contabilidad, legal y profesionales", "Kế toán, luật & dịch vụ chuyên môn", "Buchhaltung, Recht & Fachdienste", "Comptabilité, juridique et services pros", "Contabilità, legale e servizi professionali", "Contabilidade, jurídico e serviços profissionais", "Бухгалтерія, юристи та фахові послуги"],
    lend: ["借款往来", "借款往來", "Personal loans", "個人間の貸し借り", "개인 간 대여", "Préstamos personales", "Vay mượn cá nhân", "Private Darlehen", "Prêts personnels", "Prestiti personali", "Empréstimos pessoais", "Особисті позики"],
    transfer: ["内部转账", "內部轉帳", "Internal transfer", "内部振替", "내부 이체", "Transferencia interna", "Chuyển khoản nội bộ", "Interne Überweisung", "Virement interne", "Trasferimento interno", "Transferência interna", "Внутрішній переказ"],
    inc_airbnb: ["Airbnb 收入", "Airbnb 收入", "Airbnb income", "Airbnb 収入", "Airbnb 수입", "Ingresos de Airbnb", "Thu nhập Airbnb", "Airbnb-Einnahmen", "Revenus Airbnb", "Entrate Airbnb", "Receita Airbnb", "Дохід Airbnb"],
    inc_warehouse: ["仓库收入", "倉庫收入", "Warehouse income", "倉庫収入", "창고 수입", "Ingresos de almacén", "Thu nhập kho", "Lagereinnahmen", "Revenus d'entrepôt", "Entrate di magazzino", "Receita de armazém", "Дохід складу"],
    inc_other: ["其他收入", "其他收入", "Other income", "その他の収入", "기타 수입", "Otros ingresos", "Thu nhập khác", "Sonstige Einnahmen", "Autres revenus", "Altre entrate", "Outras receitas", "Інші доходи"],
    other: ["其他", "其他", "Other", "その他", "기타", "Otros", "Khác", "Sonstiges", "Autre", "Altro", "Outros", "Інше"],
    uncat: ["待分类", "待分類", "Uncategorized", "未分類", "미분류", "Sin categoría", "Chưa phân loại", "Nicht zugeordnet", "Non classé", "Non classificato", "Sem categoria", "Без категорії"],
};
export function catNameIn(k: string, lang: unknown): string {
    const row = CAT_NAMES[k] || CAT_NAMES.uncat;
    return row[FIN_LANGS.indexOf(finLangOf(lang))] || row[2];
}
export function txnCategoriesIn(lang: unknown) { return TXN_CATEGORIES.map((c) => ({ ...c, name: catNameIn(c.k, lang) })); }
const MONTHS: Record<FinLang, (m: number) => string> = {
    zh: (m) => `${m} 月`, "zh-hant": (m) => `${m} 月`, ja: (m) => `${m}月`, ko: (m) => `${m}월`,
    en: (m) => ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1],
    es: (m) => ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"][m - 1],
    vi: (m) => `Tháng ${m}`,
    de: (m) => ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"][m - 1],
    fr: (m) => ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][m - 1],
    it: (m) => ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"][m - 1],
    pt: (m) => ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][m - 1],
    uk: (m) => ["січень", "лютий", "березень", "квітень", "травень", "червень", "липень", "серпень", "вересень", "жовтень", "листопад", "грудень"][m - 1],
};
export function monthLine(lang: unknown, month: string, income: number, expense: number, net: number, top: {
    k: string;
    total: number;
} | null, unc: number): string {
    const L = finLangOf(lang), M = MONTHS[L](Number(month.slice(5))), $ = (n: number) => "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const tn = top ? catNameIn(top.k, L) : "";
    const T: Record<FinLang, () => string> = {
        zh: () => `${M}收入 ${$(income)}、支出 ${$(expense)}，${net >= 0 ? "结余" : "超支"} ${$(net)}` + (top ? `；花得最多的是「${tn}」${$(top.total)}` : "") + (unc ? `；还有 ${unc} 笔待分类` : "") + "。",
        "zh-hant": () => `${M}收入 ${$(income)}、支出 ${$(expense)}，${net >= 0 ? "結餘" : "超支"} ${$(net)}` + (top ? `；花得最多的是「${tn}」${$(top.total)}` : "") + (unc ? `；還有 ${unc} 筆待分類` : "") + "。",
        en: () => `${M}: income ${$(income)}, spending ${$(expense)}, ${net >= 0 ? "net" : "short by"} ${$(net)}` + (top ? `; biggest spend: ${tn} ${$(top.total)}` : "") + (unc ? `; ${unc} still uncategorized` : "") + ".",
        ja: () => `${M}：収入 ${$(income)}、支出 ${$(expense)}、${net >= 0 ? "黒字" : "赤字"} ${$(net)}` + (top ? `。最大の支出は「${tn}」${$(top.total)}` : "") + (unc ? `。未分類が ${unc} 件` : "") + "。",
        ko: () => `${M}: 수입 ${$(income)}, 지출 ${$(expense)}, ${net >= 0 ? "흑자" : "적자"} ${$(net)}` + (top ? `. 가장 큰 지출은 「${tn}」 ${$(top.total)}` : "") + (unc ? `. 미분류 ${unc}건` : "") + ".",
        es: () => `${M}: ingresos ${$(income)}, gastos ${$(expense)}, ${net >= 0 ? "saldo" : "déficit"} ${$(net)}` + (top ? `; mayor gasto: ${tn} ${$(top.total)}` : "") + (unc ? `; ${unc} sin categoría` : "") + ".",
        vi: () => `${M}: thu ${$(income)}, chi ${$(expense)}, ${net >= 0 ? "dư" : "thiếu"} ${$(net)}` + (top ? `; chi nhiều nhất: ${tn} ${$(top.total)}` : "") + (unc ? `; còn ${unc} khoản chưa phân loại` : "") + ".",
        de: () => `${M}: Einnahmen ${$(income)}, Ausgaben ${$(expense)}, ${net >= 0 ? "Überschuss" : "Fehlbetrag"} ${$(net)}` + (top ? `; größter Posten: ${tn} ${$(top.total)}` : "") + (unc ? `; ${unc} noch nicht zugeordnet` : "") + ".",
        fr: () => `${M} : revenus ${$(income)}, dépenses ${$(expense)}, ${net >= 0 ? "solde" : "déficit"} ${$(net)}` + (top ? ` ; plus grosse dépense : ${tn} ${$(top.total)}` : "") + (unc ? ` ; ${unc} encore non classé(s)` : "") + ".",
        it: () => `${M}: entrate ${$(income)}, uscite ${$(expense)}, ${net >= 0 ? "saldo" : "disavanzo"} ${$(net)}` + (top ? `; spesa maggiore: ${tn} ${$(top.total)}` : "") + (unc ? `; ${unc} ancora da classificare` : "") + ".",
        pt: () => `${M}: receitas ${$(income)}, despesas ${$(expense)}, ${net >= 0 ? "saldo" : "déficit"} ${$(net)}` + (top ? `; maior gasto: ${tn} ${$(top.total)}` : "") + (unc ? `; ${unc} ainda sem categoria` : "") + ".",
        uk: () => `${M}: доходи ${$(income)}, витрати ${$(expense)}, ${net >= 0 ? "залишок" : "дефіцит"} ${$(net)}` + (top ? `; найбільші витрати: ${tn} ${$(top.total)}` : "") + (unc ? `; ще ${unc} без категорії` : "") + ".",
    };
    return T[L]();
}
export const FIN_SUBCATS: {
    k: string;
    parent: string;
    zh: string;
    en: string;
    owner?: "company" | "personal";
}[] = [
    { k: "cloud.server", parent: "cloud", zh: "服务器", en: "Servers", owner: "company" }, { k: "cloud.cdn", parent: "cloud", zh: "CDN / 网络", en: "CDN & network", owner: "company" },
    { k: "software.ai", parent: "software", zh: "AI 工具", en: "AI tools", owner: "company" }, { k: "software.saas", parent: "software", zh: "SaaS 订阅", en: "SaaS", owner: "company" },
    { k: "meals.restaurant", parent: "meals", zh: "餐厅", en: "Restaurants" }, { k: "meals.coffee", parent: "meals", zh: "咖啡 / 饮品", en: "Coffee & drinks" }, { k: "meals.delivery", parent: "meals", zh: "外卖", en: "Food delivery" },
    { k: "fuel.gas", parent: "fuel", zh: "加油", en: "Gas" }, { k: "fuel.ride", parent: "fuel", zh: "打车", en: "Rideshare" }, { k: "fuel.parking", parent: "fuel", zh: "停车 / 过路费", en: "Parking & tolls" }, { k: "fuel.travel", parent: "fuel", zh: "机票酒店", en: "Flights & hotels" },
    { k: "vehicle.insurance", parent: "vehicle", zh: "车险", en: "Auto insurance" }, { k: "vehicle.repair", parent: "vehicle", zh: "修车保养", en: "Auto repair" },
    { k: "groceries.supermarket", parent: "groceries", zh: "超市", en: "Supermarket", owner: "personal" }, { k: "groceries.asian", parent: "groceries", zh: "亚洲超市", en: "Asian market", owner: "personal" },
    { k: "shopping.online", parent: "shopping", zh: "网购", en: "Online", owner: "personal" }, { k: "shopping.store", parent: "shopping", zh: "实体店", en: "In store", owner: "personal" },
    { k: "utilities.power", parent: "utilities", zh: "电 / 气 / 水", en: "Power, gas & water", owner: "personal" }, { k: "utilities.phone", parent: "utilities", zh: "手机 / 网络", en: "Phone & internet" },
    { k: "health.medical", parent: "health", zh: "看病 / 药", en: "Medical & pharmacy", owner: "personal" },
    { k: "entertain.stream", parent: "entertain", zh: "影音会员", en: "Streaming", owner: "personal" },
    { k: "education.kids", parent: "education", zh: "孩子", en: "Kids", owner: "personal" },
    { k: "transfer.card", parent: "transfer", zh: "还信用卡", en: "Credit card payment" }, { k: "transfer.own", parent: "transfer", zh: "自己账户之间", en: "Between own accounts" }, { k: "transfer.person", parent: "transfer", zh: "转给 / 来自个人（Zelle 等）", en: "To / from a person (Zelle etc.)" },
];
export async function finCatsSeed(db: D1Database, person: number, now = Date.now()): Promise<number> {
    const rows = [
        ...TXN_CATEGORIES.map((c, i) => ({ k: c.k, parent: "", zh: c.zh, en: c.en, owner: "", income: (c as any).income ? 1 : 0, sort: i * 10 })),
        ...FIN_SUBCATS.map((c, i) => ({ k: c.k, parent: c.parent, zh: c.zh, en: c.en, owner: c.owner || "", income: 0, sort: 1000 + i })),
    ];
    let n = 0;
    for (let i = 0; i < rows.length; i += 50) {
        const rs: any[] = await db.batch(rows.slice(i, i + 50).map((r) => db.prepare("INSERT OR IGNORE INTO ws_fin_cats (owner_member, k, parent, zh, en, owner_default, income, sort, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(person, r.k, r.parent, r.zh, r.en, r.owner, r.income, r.sort, now)));
        n += rs.reduce((a, x) => a + (Number(x?.meta?.changes) || 0), 0);
    }
    return n;
}
export async function finRuleAi(db: D1Database, person: number, desc: string, r: {
    cat: string;
    merchant: string;
    sub?: string;
    owner?: string;
    conf: number;
}, now = Date.now()): Promise<number> {
    const k = partyKey(desc);
    if (!k || !TXN_CAT_KEYS.includes(r.cat))
        return 0;
    const conf = Math.max(0, Math.min(1, Number(r.conf) || 0));
    const cur: any = await db.prepare("SELECT rule_src FROM ws_fin_txn_rules WHERE owner_member = ? AND party_key = ?").bind(person, k).first();
    if (cur && String(cur.rule_src || "user") === "user")
        return 0;
    await db.prepare("INSERT INTO ws_fin_txn_rules (owner_member, party_key, category, updated_at, merchant, sub, owner_kind, confidence, rule_src) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ai') ON CONFLICT(owner_member, party_key) DO UPDATE SET category = excluded.category, updated_at = excluded.updated_at, merchant = excluded.merchant, sub = excluded.sub, owner_kind = excluded.owner_kind, confidence = excluded.confidence, rule_src = 'ai' WHERE ws_fin_txn_rules.rule_src != 'user'")
        .bind(person, k, r.cat, now, String(r.merchant || "").slice(0, 80), String(r.sub || "").slice(0, 40), r.owner === "company" || r.owner === "personal" ? r.owner : "", conf).run();
    const others = (((await db.prepare("SELECT id, description FROM ws_fin_txns WHERE owner_member = ? AND deleted_at IS NULL AND confirmed_by NOT IN ('user', 'rule:user') LIMIT 5000").bind(person).all()) as any).results || []) as any[];
    const same = others.filter((o) => partyKey(String(o.description || "")) === k).map((o) => String(o.id));
    for (let i = 0; i < same.length; i += 100)
        await db.batch(same.slice(i, i + 100).map((id) => db.prepare("UPDATE ws_fin_txns SET category = ?, cat_src = 'learned', merchant = ?, sub = ?, owner_kind = ?, confidence = ?, confirmed_by = 'rule:ai' WHERE id = ? AND owner_member = ? AND confirmed_by NOT IN ('user', 'rule:user')")
            .bind(r.cat, String(r.merchant || "").slice(0, 80), String(r.sub || "").slice(0, 40), r.owner === "company" || r.owner === "personal" ? r.owner : "", conf, id, person)));
    return same.length;
}
export async function txnReview(db: D1Database, person: number, minConf = 0.6, minCents = 5000, limit = 100): Promise<any[]> {
    return ((((await db.prepare("SELECT id, day, description, amount_cents, account, category, merchant, confidence FROM ws_fin_txns WHERE owner_member = ? AND deleted_at IS NULL AND confirmed_by NOT IN ('user', 'rule:user') AND (confidence IS NULL OR confidence < ?) AND ABS(amount_cents) >= ? ORDER BY ABS(amount_cents) DESC LIMIT ?")
        .bind(person, minConf, minCents, limit).all()) as any).results || []) as any[]);
}
