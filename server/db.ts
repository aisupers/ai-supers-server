import { AsyncLocalStorage } from "node:async_hooks";
import { eq, and, desc, asc, sql, isNull, isNotNull } from "drizzle-orm";
import { drizzle, DrizzleD1Database } from "drizzle-orm/d1";
import { InsertUser, users, tagDefinitions, userTags, InsertTagDefinition, InsertUserTag, forumCategories, forumPosts, forumReplies, InsertForumPost, InsertForumReply, products, subscriptions, orders, InsertProduct, InsertSubscription, InsertOrder, emailSequences, emailSteps, emailLogs, InsertEmailSequence, InsertEmailStep, pointsTransactions, InsertPointsTransaction, chatSessions, chatMessages, InsertChatSession, InsertChatMessage, contactMessages, InsertContactMessage, contactReplies, InsertContactReply, contactIncoming, InsertContactIncoming, systemSettings, blogs, InsertBlog, blogSubscribers, InsertBlogSubscriber, knowledgeBase, InsertKnowledgeBaseEntry, chatVisitors, chatRatings, InsertChatRating, } from "../drizzle/schema";
type DbStore = {
    db: DrizzleD1Database;
    tenantId?: string;
    d1?: D1Database;
    restriction?: string;
    memoSettings?: boolean;
    settingsMemo?: Promise<Record<string, string>>;
    msgLang?: string;
};
const dbContext = new AsyncLocalStorage<DbStore>();
let _db: DrizzleD1Database | null = null;
let _platformD1: D1Database | null = null;
export function initDb(d1: D1Database) {
    _db = drizzle(d1);
    _platformD1 = d1;
}
export function getPlatformD1(): D1Database | null {
    return _platformD1;
}
export function runWithTenantDb<T>(d1: D1Database, tenantId: string | undefined, fn: () => T, restriction?: string, opts?: {
    memoSettings?: boolean;
}): T {
    return dbContext.run({ db: drizzle(d1), tenantId, d1, restriction, memoSettings: !!opts?.memoSettings }, fn);
}
export function runWithDbInstance<T>(db: DrizzleD1Database, tenantId: string | undefined, fn: () => T): T {
    return dbContext.run({ db, tenantId }, fn);
}
export function getPlatformDb() {
    return _db;
}
export function getDb() {
    return dbContext.getStore()?.db ?? _db;
}
export function getCurrentD1(): D1Database | undefined {
    return dbContext.getStore()?.d1;
}
export function getCurrentRestriction(): "none" | "readonly" | "frozen" {
    const r = dbContext.getStore()?.restriction;
    return r === "readonly" || r === "frozen" ? r : "none";
}
export function setRequestMsgLang(lang: string | null | undefined): void {
    const st = dbContext.getStore();
    if (st && lang)
        st.msgLang = lang;
}
export function getRequestMsgLang(): string | undefined {
    return dbContext.getStore()?.msgLang;
}
export function getCurrentTenantId(): string | undefined {
    return dbContext.getStore()?.tenantId;
}
export async function upsertUser(user: InsertUser): Promise<void> {
    if (!user.openId)
        throw new Error("User openId is required for upsert");
    const db = getDb();
    if (!db) {
        console.warn("[Database] Cannot upsert user: database not available");
        return;
    }
    if (user.email)
        user = { ...user, email: user.email.toLowerCase() };
    let existing = await db.select().from(users).where(eq(users.openId, user.openId)).limit(1);
    if (existing.length === 0 && user.email) {
        const byEmail = await db.select().from(users).where(eq(users.email, user.email.toLowerCase())).limit(1);
        if (byEmail.length > 0) {
            const oldOpen = byEmail[0].openId;
            const oldLevel = oldOpen.startsWith("google_") ? 3 : oldOpen.startsWith("email:") ? 2 : 1;
            const newLevel = user.openId.startsWith("google_") ? 3 : user.openId.startsWith("email:") ? 2 : 1;
            if (newLevel >= oldLevel) {
                await db.update(users).set({ openId: user.openId }).where(eq(users.id, byEmail[0].id));
            }
            existing = await db.select().from(users).where(eq(users.id, byEmail[0].id)).limit(1);
        }
    }
    if (existing.length > 0) {
        const updateSet: Record<string, unknown> = { updatedAt: new Date() };
        const textFields = ["name", "email", "loginMethod", "avatar", "language", "timezone"] as const;
        for (const field of textFields) {
            if (user[field] !== undefined && user[field] !== null) {
                const currentVal = (existing[0] as any)[field];
                if (!currentVal) {
                    updateSet[field] = user[field];
                }
            }
        }
        if (user.lastSignedIn !== undefined)
            updateSet.lastSignedIn = user.lastSignedIn;
        if (user.role !== undefined && !existing[0].role)
            updateSet.role = user.role;
        await db.update(users).set(updateSet).where(eq(users.id, existing[0].id));
    }
    else {
        const values: InsertUser = {
            openId: user.openId,
            name: user.name ?? null,
            email: user.email ?? null,
            loginMethod: user.loginMethod ?? null,
            avatar: user.avatar ?? null,
            language: user.language ?? "en",
            timezone: user.timezone ?? null,
            lastSignedIn: user.lastSignedIn ?? new Date(),
            role: user.role ?? "user",
        };
        await db.insert(users).values(values);
    }
}
export async function getUserByOpenId(openId: string) {
    const db = getDb();
    if (!db)
        return undefined;
    const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
    return result.length > 0 ? result[0] : undefined;
}
export async function getUserById(id: number) {
    const db = getDb();
    if (!db)
        return undefined;
    const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return result.length > 0 ? result[0] : undefined;
}
export async function updateUserStripeCustomerId(userId: number, stripeCustomerId: string) {
    const db = getDb();
    if (!db)
        return;
    await db.update(users).set({ stripeCustomerId }).where(eq(users.id, userId));
}
export async function listUsers(limit = 50, offset = 0, opts?: {
    includeDeleted?: boolean;
    origin?: "hideAppOnly" | "appOnly";
}) {
    const db = getDb();
    if (!db)
        return [];
    if (opts?.origin && !opts.includeDeleted) {
        try {
            const { isNull, sql, and } = await import("drizzle-orm");
            const { APP_ONLY_SQL, NOT_CUSTOMER_SQL } = await import("./oneAccount");
            const { stripUserSecrets } = await import("../shared/safeUser");
            const f = opts.origin === "appOnly" ? sql.raw(APP_ONLY_SQL) : sql.raw(`NOT ${NOT_CUSTOMER_SQL}`);
            const rows = (await db.select().from(users).where(and(isNull(users.deletedAt), f)).orderBy(desc(users.createdAt)).limit(limit).offset(offset)).map((r: any) => stripUserSecrets(r));
            const ids = rows.map((r: any) => Number(r.id)).filter((x: number) => x > 0);
            if (ids.length) {
                const d1 = getCurrentD1() ?? _platformD1;
                const os = ((await d1?.prepare(`SELECT user_id, origin FROM platform_user_origin WHERE user_id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all().catch(() => ({ results: [] })))?.results || []) as any[];
                const m = new Map(os.map((o) => [Number(o.user_id), String(o.origin)]));
                for (const r of rows as any[]) {
                    const o = m.get(Number(r.id));
                    if (o)
                        r.dlxOrigin = o;
                }
            }
            return rows;
        }
        catch (e: any) {
            console.error("[listUsers] 来源筛选没用上（多半是 9239 还没推平台库）:", e?.message);
            if (opts.origin === "appOnly")
                return [];
        }
    }
    const { stripUserSecrets } = await import("../shared/safeUser");
    const strip = (rows: any[]) => rows.map((r: any) => stripUserSecrets(r));
    if (opts?.includeDeleted) {
        return strip(await db.select().from(users).orderBy(desc(users.createdAt)).limit(limit).offset(offset));
    }
    const { isNull } = await import("drizzle-orm");
    return strip(await db.select().from(users).where(isNull(users.deletedAt)).orderBy(desc(users.createdAt)).limit(limit).offset(offset));
}
export async function listTrashedUsers(limit = 200) {
    const db = getDb();
    if (!db)
        return [];
    const { isNotNull } = await import("drizzle-orm");
    const { stripUserSecrets } = await import("../shared/safeUser");
    return (await db.select().from(users).where(isNotNull(users.deletedAt)).orderBy(desc(users.deletedAt)).limit(limit)).map((r: any) => stripUserSecrets(r));
}
export async function createTagDefinition(tag: InsertTagDefinition) {
    const db = getDb();
    if (!db)
        return null;
    return db.insert(tagDefinitions).values(tag);
}
export async function listTagDefinitions(layer?: string) {
    const db = getDb();
    if (!db)
        return [];
    if (layer)
        return db.select().from(tagDefinitions).where(eq(tagDefinitions.layer, layer as any));
    return db.select().from(tagDefinitions).orderBy(asc(tagDefinitions.layer));
}
export async function getTagDefinition(id: number) {
    const db = getDb();
    if (!db)
        return undefined;
    const r = await db.select().from(tagDefinitions).where(eq(tagDefinitions.id, id)).limit(1);
    return r[0];
}
export async function getUserTags(userId: number) {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(userTags).where(eq(userTags.userId, userId));
}
export async function removeUserTag(userId: number, tagId: number) {
    const db = getDb();
    if (!db)
        return;
    await db.delete(userTags).where(and(eq(userTags.userId, userId), eq(userTags.tagId, tagId)));
}
export async function upsertUserLanguageTag(userId: number, langSlug: string): Promise<boolean> {
    const db = getDb();
    if (!db)
        return false;
    const plain = langSlug.replace(/^lang-/, "");
    const candidates = [langSlug, plain, `lang-${plain}`];
    let targetTag: any = null;
    for (const slug of candidates) {
        const [row] = await db.select().from(tagDefinitions)
            .where(and(eq(tagDefinitions.slug, slug), eq(tagDefinitions.category, "language")));
        if (row) {
            targetTag = row;
            break;
        }
    }
    if (!targetTag) {
        const NAMES: Record<string, string> = {
            "zh-hans": "中文用户", "zh-hant": "繁体中文用户", en: "英文用户", es: "西班牙语用户",
            vi: "越南语用户", ko: "韩语用户", ja: "日语用户",
        };
        try {
            await db.insert(tagDefinitions).values({
                slug: plain, name: NAMES[plain] || `${plain} 用户`, category: "language",
                layer: "basic", description: "客户在前台选的语言（系统自动维护）", createdAt: new Date(),
            } as any);
            const [created] = await db.select().from(tagDefinitions)
                .where(and(eq(tagDefinitions.slug, plain), eq(tagDefinitions.category, "language")));
            targetTag = created;
            console.log(`[language] 本站原来没有「${plain}」的语言标签定义，已自动建一个`);
        }
        catch (e: any) {
            console.warn(`[language] 想自动建「${plain}」语言标签但失败了：${e?.message} —— 这次没给客户 ${userId} 打标签`);
        }
        if (!targetTag)
            return false;
    }
    const langTags = await db.select().from(tagDefinitions)
        .where(eq(tagDefinitions.category, "language"));
    for (const t of langTags) {
        await db.delete(userTags).where(and(eq(userTags.userId, userId), eq(userTags.tagId, t.id)));
    }
    await db.insert(userTags).values({ userId, tagId: targetTag.id });
    return true;
}
export async function listForumCategories() {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(forumCategories).orderBy(asc(forumCategories.sortOrder));
}
export async function listForumPosts(categoryId?: number, status = 'approved', limit = 50, offset = 0) {
    const db = getDb();
    if (!db)
        return [];
    if (categoryId)
        return db.select().from(forumPosts).where(and(eq(forumPosts.categoryId, categoryId), eq(forumPosts.status, status as any))).orderBy(desc(forumPosts.createdAt)).limit(limit).offset(offset);
    return db.select().from(forumPosts).where(eq(forumPosts.status, status as any)).orderBy(desc(forumPosts.createdAt)).limit(limit).offset(offset);
}
export async function getForumPostById(id: number) {
    const db = getDb();
    if (!db)
        return undefined;
    const result = await db.select().from(forumPosts).where(eq(forumPosts.id, id)).limit(1);
    return result.length > 0 ? result[0] : undefined;
}
export async function createForumPost(data: InsertForumPost) {
    const db = getDb();
    if (!db)
        return null;
    return db.insert(forumPosts).values(data);
}
export async function getPostReplies(postId: number) {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(forumReplies).where(and(eq(forumReplies.postId, postId), eq(forumReplies.status, 'approved'))).orderBy(asc(forumReplies.createdAt));
}
export async function createForumReply(data: InsertForumReply) {
    const db = getDb();
    if (!db)
        return null;
    await db.update(forumPosts).set({ replyCount: sql `replyCount + 1` }).where(eq(forumPosts.id, data.postId));
    return db.insert(forumReplies).values(data);
}
export async function listProducts(type?: string) {
    const db = getDb();
    if (!db)
        return [];
    const active = eq(products.status, "active");
    if (type)
        return db.select().from(products).where(and(eq(products.type, type as any), active));
    return db.select().from(products).where(active);
}
export async function getProductById(id: number) {
    const db = getDb();
    if (!db)
        return undefined;
    const result = await db.select().from(products).where(eq(products.id, id)).limit(1);
    return result.length > 0 ? result[0] : undefined;
}
export async function createProduct(data: InsertProduct) {
    const db = getDb();
    if (!db)
        return null;
    return db.insert(products).values(data);
}
export async function getUserSubscriptions(userId: number) {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
}
export async function createSubscription(data: InsertSubscription) {
    const db = getDb();
    if (!db)
        return null;
    return db.insert(subscriptions).values(data);
}
export async function createOrder(data: InsertOrder) {
    const db = getDb();
    if (!db)
        return null;
    return db.insert(orders).values(data);
}
export async function getUserOrders(userId: number) {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt));
}
export async function hasCoursePurchase(userId: number): Promise<boolean> {
    const db = getDb();
    if (!db)
        return false;
    const userOrders = await db.select().from(orders)
        .where(and(eq(orders.userId, userId), eq(orders.status, "paid")))
        .limit(1);
    return userOrders.length > 0;
}
export async function hasActiveSubscription(userId: number): Promise<boolean> {
    const db = getDb();
    if (!db)
        return false;
    const activeSubs = await db.select().from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), eq(subscriptions.status, "active")))
        .limit(1);
    return activeSubs.length > 0;
}
export async function getUserAccessLevel(userId: number): Promise<'none' | 'course' | 'full'> {
    const hasCourse = await hasCoursePurchase(userId);
    if (!hasCourse)
        return 'none';
    const hasSub = await hasActiveSubscription(userId);
    return hasSub ? 'full' : 'course';
}
export async function getUserPoints(userId: number) {
    const db = getDb();
    if (!db)
        return 0;
    const result = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    return result.length > 0 ? result[0].pointsBalance : 0;
}
export async function getPointsHistory(userId: number, limit = 50) {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(pointsTransactions).where(eq(pointsTransactions.userId, userId)).orderBy(desc(pointsTransactions.createdAt)).limit(limit);
}
export async function addPointsTransaction(data: InsertPointsTransaction) {
    const db = getDb();
    if (!db)
        return null;
    await db.insert(pointsTransactions).values(data);
    await db.update(users).set({ pointsBalance: sql `pointsBalance + ${data.amount}` }).where(eq(users.id, data.userId));
    return true;
}
export async function createChatSession(data: InsertChatSession) {
    const db = getDb();
    if (!db)
        return null;
    return db.insert(chatSessions).values(data);
}
export async function getChatSession(id: number) {
    const db = getDb();
    if (!db)
        return undefined;
    const result = await db.select().from(chatSessions).where(eq(chatSessions.id, id)).limit(1);
    return result.length > 0 ? result[0] : undefined;
}
export async function addChatMessage(data: InsertChatMessage) {
    const db = getDb();
    if (!db)
        return null;
    const result = await db.insert(chatMessages).values(data).returning({ id: chatMessages.id, createdAt: chatMessages.createdAt });
    return result[0] || null;
}
export async function getChatMessages(sessionId: number) {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(chatMessages).where(eq(chatMessages.sessionId, sessionId)).orderBy(asc(chatMessages.createdAt));
}
export async function listEmailSequences() {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(emailSequences);
}
export async function getEmailSteps(sequenceId: number) {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(emailSteps).where(eq(emailSteps.sequenceId, sequenceId)).orderBy(asc(emailSteps.sortOrder));
}
export async function createEmailLog(data: {
    userId: number;
    sequenceId?: number;
    stepId?: number;
    subject?: string;
    status?: string;
}) {
    const db = getDb();
    if (!db)
        return null;
    return db.insert(emailLogs).values(data as any);
}
export async function createContactMessage(data: InsertContactMessage) {
    const db = getDb();
    if (!db)
        throw new Error("Database not available");
    const slaDueAt = new Date(Date.now() + 24 * 3600000);
    const nowMs = Date.now();
    const result = await db.insert(contactMessages).values({
        ...data,
        createdAt: (data as any).createdAt ?? nowMs,
        updatedAt: (data as any).updatedAt ?? (data as any).createdAt ?? nowMs,
        priority: (data as any).priority ?? "medium",
        category: (data as any).category || "other",
        slaDueAt,
    } as any).returning({ id: contactMessages.id });
    return result[0].id;
}
export async function getContactMessages(limit = 50, offset = 0) {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(contactMessages).orderBy(desc(contactMessages.updatedAt)).limit(limit).offset(offset);
}
export async function touchContactMessage(id: number) {
    const db = getDb();
    if (!db)
        return;
    await db.update(contactMessages).set({ updatedAt: Date.now() }).where(eq(contactMessages.id, id));
}
export async function updateContactMessageStatus(id: number, status: "new" | "read" | "replied") {
    const db = getDb();
    if (!db)
        return;
    await db.update(contactMessages).set({ status, updatedAt: Date.now() }).where(eq(contactMessages.id, id));
}
export async function updateContactMessageAttachment(id: number, attachmentUrl: string, attachmentName: string) {
    const db = getDb();
    if (!db)
        return;
    await db.update(contactMessages).set({ attachmentUrl, attachmentName }).where(eq(contactMessages.id, id));
}
export async function createContactReply(data: InsertContactReply): Promise<number> {
    const db = getDb();
    if (!db)
        return 0;
    const result = await db.insert(contactReplies).values(data).returning({ id: contactReplies.id });
    return result[0]?.id || 0;
}
export async function getContactRepliesByMessageId(messageId: number) {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(contactReplies)
        .where(eq(contactReplies.messageId, messageId))
        .orderBy(desc(contactReplies.sentAt));
}
export async function getAllContactReplyThreads(): Promise<{
    messageId: number;
    threadId: string;
}[]> {
    const db = getDb();
    if (!db)
        return [];
    const rows = await db.select({
        messageId: contactReplies.messageId,
        threadId: contactReplies.gmailThreadId,
    }).from(contactReplies);
    const seen = new Map<string, number>();
    for (const r of rows) {
        if (!r.threadId)
            continue;
        if (!seen.has(r.threadId))
            seen.set(r.threadId, r.messageId);
    }
    return Array.from(seen.entries()).map(([threadId, messageId]) => ({ threadId, messageId }));
}
export async function getKnownIncomingMessageIds(threadId: string): Promise<Set<string>> {
    const db = getDb();
    if (!db)
        return new Set();
    const rows = await db.select({ gmailMessageId: contactIncoming.gmailMessageId })
        .from(contactIncoming)
        .where(eq(contactIncoming.gmailThreadId, threadId));
    return new Set(rows.map(r => r.gmailMessageId));
}
export async function createContactIncoming(data: InsertContactIncoming): Promise<number> {
    const db = getDb();
    if (!db)
        return 0;
    const result = await db.insert(contactIncoming).values(data).returning({ id: contactIncoming.id });
    return result[0]?.id || 0;
}
export async function getContactIncomingByMessageId(messageId: number) {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(contactIncoming)
        .where(eq(contactIncoming.originalMessageId, messageId))
        .orderBy(asc(contactIncoming.receivedAt));
}
export async function markContactIncomingRead(id: number) {
    const db = getDb();
    if (!db)
        return;
    await db.update(contactIncoming).set({ isRead: true }).where(eq(contactIncoming.id, id));
}
export async function getUnreadContactIncomingCount(): Promise<number> {
    const db = getDb();
    if (!db)
        return 0;
    const rows = await db.select({ id: contactIncoming.id })
        .from(contactIncoming)
        .where(eq(contactIncoming.isRead, false));
    return rows.length;
}
export async function updateContactMessageCategory(id: number, category: "inquiry" | "complaint" | "partnership" | "support" | "other" | "bug" | null) {
    const db = getDb();
    if (!db)
        return;
    await db.update(contactMessages).set({ category, updatedAt: Date.now() }).where(eq(contactMessages.id, id));
}
export async function deleteContactMessage(id: number) {
    const db = getDb();
    if (!db)
        return;
    await db.delete(contactMessages).where(eq(contactMessages.id, id));
}
export async function getContactMessageStats() {
    const db = getDb();
    if (!db)
        return { unread: 0, total: 0 };
    const rows = await db.select().from(contactMessages);
    const unread = rows.filter(r => r.status === "new").length;
    return { unread, total: rows.length };
}
export async function getContactMessageById(id: number) {
    const db = getDb();
    if (!db)
        return undefined;
    const result = await db.select().from(contactMessages).where(eq(contactMessages.id, id)).limit(1);
    return result.length > 0 ? result[0] : undefined;
}
async function loadAllSettings(db: DrizzleD1Database): Promise<Record<string, string>> {
    const rows = await db.select().from(systemSettings);
    const result: Record<string, string> = {};
    for (const row of rows) {
        result[row.key] = row.value;
    }
    return result;
}
export async function getSettings(): Promise<Record<string, string>> {
    const db = getDb();
    if (!db)
        return {};
    const store = dbContext.getStore();
    if (store?.memoSettings) {
        if (!store.settingsMemo) {
            store.settingsMemo = loadAllSettings(db);
            store.settingsMemo.catch(() => { if (store)
                store.settingsMemo = undefined; });
        }
        return { ...(await store.settingsMemo) };
    }
    return loadAllSettings(db);
}
export async function getSetting(key: string): Promise<string | null> {
    const db = getDb();
    if (!db)
        return null;
    const store = dbContext.getStore();
    if (store?.memoSettings && store.settingsMemo) {
        try {
            const all = await store.settingsMemo;
            return key in all ? all[key] : null;
        }
        catch { }
    }
    const rows = await db.select().from(systemSettings).where(eq(systemSettings.key, key)).limit(1);
    return rows.length > 0 ? rows[0].value : null;
}
export async function updateSetting(key: string, value: string): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    const st = dbContext.getStore();
    if (st)
        st.settingsMemo = undefined;
    const existing = await db.select().from(systemSettings).where(eq(systemSettings.key, key)).limit(1);
    if (existing.length > 0) {
        await db.update(systemSettings).set({ value, updatedAt: new Date() }).where(eq(systemSettings.key, key));
    }
    else {
        await db.insert(systemSettings).values({ key, value });
    }
}
export async function updateSettings(settings: Record<string, string>): Promise<void> {
    for (const [key, value] of Object.entries(settings)) {
        await updateSetting(key, value);
    }
}
export async function listPublishedBlogs(): Promise<any[]> {
    const db = getDb();
    if (!db)
        return [];
    const { blogPublicVisibleSql } = await import("../shared/blogVisibility");
    return db.select().from(blogs).where(and(blogPublicVisibleSql(blogs), isNull(blogs.deletedAt))).orderBy(desc(blogs.publishedAt));
}
export async function listAllBlogs(): Promise<any[]> {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(blogs).where(isNull(blogs.deletedAt)).orderBy(desc(blogs.createdAt));
}
export async function listTrashedBlogs(): Promise<any[]> {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(blogs).where(isNotNull(blogs.deletedAt)).orderBy(desc(blogs.deletedAt));
}
export async function softDeleteBlog(id: number, byUserId: number): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    await db.update(blogs).set({ deletedAt: new Date(), deletedBy: byUserId } as any).where(eq(blogs.id, id));
}
export async function restoreBlog(id: number): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    await db.update(blogs).set({ deletedAt: null, deletedBy: null } as any).where(eq(blogs.id, id));
}
export async function getBlogBySlug(slug: string): Promise<any | null> {
    const db = getDb();
    if (!db)
        return null;
    const rows = await db.select().from(blogs).where(eq(blogs.slug, slug)).limit(1);
    return rows[0] || null;
}
export async function getBlogById(id: number): Promise<any | null> {
    const db = getDb();
    if (!db)
        return null;
    const rows = await db.select().from(blogs).where(eq(blogs.id, id)).limit(1);
    return rows[0] || null;
}
export async function createBlog(input: InsertBlog): Promise<number> {
    const db = getDb();
    if (!db)
        throw new Error("DB not initialized");
    const result = await db.insert(blogs).values(input).returning({ id: blogs.id });
    return result[0].id;
}
export async function updateBlog(id: number, input: Partial<InsertBlog>): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    await db.update(blogs).set({ ...input, updatedAt: new Date() }).where(eq(blogs.id, id));
}
export async function deleteBlog(id: number): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    await db.delete(blogs).where(eq(blogs.id, id));
}
export async function incrementBlogView(slug: string): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    await db.update(blogs).set({ viewCount: sql `${blogs.viewCount} + 1` }).where(eq(blogs.slug, slug));
}
export async function getBlogSubscriber(email: string): Promise<any | null> {
    const db = getDb();
    if (!db)
        return null;
    const rows = await db.select().from(blogSubscribers).where(eq(blogSubscribers.email, email.toLowerCase())).limit(1);
    return rows[0] || null;
}
export async function upsertBlogSubscriber(input: InsertBlogSubscriber): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    const existing = await getBlogSubscriber(input.email);
    if (existing) {
        await db.update(blogSubscribers)
            .set({ syscontactId: input.syscontactId, communityGranted: input.communityGranted })
            .where(eq(blogSubscribers.id, existing.id));
    }
    else {
        await db.insert(blogSubscribers).values({ ...input, email: input.email.toLowerCase() });
    }
}
export async function listBlogSubscribers(): Promise<any[]> {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(blogSubscribers).orderBy(desc(blogSubscribers.subscribedAt));
}
export async function listActiveKnowledge(language?: "zh-hans" | "en"): Promise<any[]> {
    const db = getDb();
    if (!db)
        return [];
    const rows = await db.select().from(knowledgeBase).where(eq(knowledgeBase.isActive, true));
    if (language) {
        const norm = (l: any) => (l === "zh" || l === "zh-hans" || l === "zh-hant" ? "zh-hans" : l);
        return rows.filter(r => r.language === "both" || norm(r.language) === norm(language))
            .sort((a, b) => b.priority - a.priority);
    }
    return rows.sort((a, b) => b.priority - a.priority);
}
export async function listAllKnowledge(): Promise<any[]> {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(knowledgeBase).orderBy(desc(knowledgeBase.priority), desc(knowledgeBase.updatedAt));
}
export async function createKnowledge(input: InsertKnowledgeBaseEntry): Promise<number> {
    const db = getDb();
    if (!db)
        throw new Error("DB not initialized");
    const result = await db.insert(knowledgeBase).values(input).returning({ id: knowledgeBase.id });
    return result[0].id;
}
export async function updateKnowledge(id: number, input: Partial<InsertKnowledgeBaseEntry>): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    await db.update(knowledgeBase).set({ ...input, updatedAt: new Date() }).where(eq(knowledgeBase.id, id));
}
export async function deleteKnowledge(id: number): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    await db.delete(knowledgeBase).where(eq(knowledgeBase.id, id));
}
export async function upsertChatVisitor(input: {
    ip: string;
    name: string;
    email: string;
}): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    const existing = await db.select().from(chatVisitors).where(eq(chatVisitors.ip, input.ip)).limit(1);
    if (existing.length > 0) {
        await db.update(chatVisitors).set({
            name: input.name,
            email: input.email,
            lastSeen: Date.now(),
        }).where(eq(chatVisitors.ip, input.ip));
    }
    else {
        await db.insert(chatVisitors).values({
            ip: input.ip,
            name: input.name,
            email: input.email,
            lastSeen: Date.now(),
        });
    }
}
export async function getChatVisitorByIp(ip: string): Promise<{
    name: string;
    email: string;
} | null> {
    const db = getDb();
    if (!db)
        return null;
    const rows = await db.select().from(chatVisitors).where(eq(chatVisitors.ip, ip)).limit(1);
    return rows.length > 0 ? { name: rows[0].name, email: rows[0].email } : null;
}
export async function createChatSessionGetId(data: InsertChatSession): Promise<number> {
    const db = getDb();
    if (!db)
        throw new Error("DB not initialized");
    const result = await db.insert(chatSessions).values(data).returning({ id: chatSessions.id });
    return result[0].id;
}
export async function getChatSessionsByEmail(email: string): Promise<any[]> {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(chatSessions)
        .where(eq(chatSessions.visitorEmail, email.toLowerCase()))
        .orderBy(desc(chatSessions.createdAt));
}
export async function listAllChatSessions(): Promise<any[]> {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(chatSessions).orderBy(desc(chatSessions.updatedAt));
}
export async function setChatSessionTakeover(sessionId: number, takeover: boolean): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    await db.update(chatSessions).set({
        humanTakeover: takeover,
        updatedAt: new Date(),
    }).where(eq(chatSessions.id, sessionId));
}
export async function getChatMessagesAfter(sessionId: number, sinceId: number): Promise<any[]> {
    const db = getDb();
    if (!db)
        return [];
    const all = await db.select().from(chatMessages)
        .where(eq(chatMessages.sessionId, sessionId))
        .orderBy(asc(chatMessages.createdAt));
    return all.filter(m => m.id > sinceId);
}
export async function submitChatRating(input: InsertChatRating): Promise<void> {
    const db = getDb();
    if (!db)
        return;
    await db.insert(chatRatings).values(input);
}
export async function getChatRatingBySession(sessionId: number): Promise<any | null> {
    const db = getDb();
    if (!db)
        return null;
    const rows = await db.select().from(chatRatings).where(eq(chatRatings.sessionId, sessionId)).limit(1);
    return rows[0] || null;
}
export async function listAllChatRatings(): Promise<any[]> {
    const db = getDb();
    if (!db)
        return [];
    return db.select().from(chatRatings).orderBy(desc(chatRatings.createdAt));
}
