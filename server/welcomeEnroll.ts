import { getDb } from "./db";
export async function enrollColumnNurture(opts: {
    userId: number;
    email: string;
}): Promise<{
    enrolled: boolean;
}> {
    const db = getDb();
    if (!db)
        return { enrolled: false };
    try {
        const { emailSequences, emailSequenceEnrollments, emailSteps } = await import("../drizzle/schema");
        const { eq, and, asc, like } = await import("drizzle-orm");
        const [seq] = await db.select().from(emailSequences)
            .where(and(like(emailSequences.name, "%专栏%"), eq(emailSequences.isActive, true as any)))
            .orderBy(asc(emailSequences.id)).limit(1);
        if (!seq)
            return { enrolled: false };
        const [existing] = await db.select().from(emailSequenceEnrollments).where(and(eq(emailSequenceEnrollments.sequenceId, seq.id), eq(emailSequenceEnrollments.userId, opts.userId))).limit(1);
        if (existing)
            return { enrolled: false };
        const [firstStep] = await db.select().from(emailSteps).where(eq(emailSteps.sequenceId, seq.id)).orderBy(asc(emailSteps.sortOrder)).limit(1);
        const now = new Date();
        const nextDue = firstStep ? new Date(now.getTime() + (firstStep.delayMinutes || 0) * 60000) : null;
        await db.insert(emailSequenceEnrollments).values({
            sequenceId: seq.id, userId: opts.userId, email: opts.email.toLowerCase(),
            currentStep: 0, status: "active" as any, enrolledAt: now, nextDueAt: nextDue, createdAt: now, updatedAt: now,
        } as any);
        return { enrolled: true };
    }
    catch (e: any) {
        console.warn("[enrollColumnNurture] failed:", e?.message);
        return { enrolled: false };
    }
}
export async function autoEnrollWelcome(opts: {
    userId: number;
    email: string;
}): Promise<{
    enrolled: boolean;
}> {
    const db = getDb();
    if (!db)
        return { enrolled: false };
    try {
        const { emailSequences, emailSequenceEnrollments, emailSteps } = await import("../drizzle/schema");
        const { eq, and, asc } = await import("drizzle-orm");
        const [seq] = await db.select().from(emailSequences)
            .where(and(eq(emailSequences.type, "onboarding" as any), eq(emailSequences.isActive, true as any)))
            .orderBy(asc(emailSequences.id))
            .limit(1);
        if (!seq)
            return { enrolled: false };
        const [existing] = await db.select().from(emailSequenceEnrollments).where(and(eq(emailSequenceEnrollments.sequenceId, seq.id), eq(emailSequenceEnrollments.userId, opts.userId))).limit(1);
        if (existing)
            return { enrolled: false };
        const [firstStep] = await db.select().from(emailSteps).where(eq(emailSteps.sequenceId, seq.id)).orderBy(asc(emailSteps.sortOrder)).limit(1);
        const now = new Date();
        const nextDue = firstStep ? new Date(now.getTime() + (firstStep.delayMinutes || 0) * 60000) : null;
        await db.insert(emailSequenceEnrollments).values({
            sequenceId: seq.id,
            userId: opts.userId,
            email: opts.email.toLowerCase(),
            currentStep: 0,
            status: "active" as any,
            enrolledAt: now,
            nextDueAt: nextDue,
            createdAt: now,
            updatedAt: now,
        } as any);
        return { enrolled: true };
    }
    catch (e: any) {
        console.warn("[welcomeEnroll] failed:", e?.message);
        return { enrolled: false };
    }
}
