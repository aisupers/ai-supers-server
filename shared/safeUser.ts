export const SAFE_USER_FIELDS = [
    "id", "customerCode", "name", "email", "avatar", "avatarUrl", "displayName", "bio", "role", "status", "loginMethod",
    "emailVerified", "emailVerifiedAt", "language", "languageManual", "timezone", "pointsBalance",
    "firstName", "lastName", "phone", "phoneVerifiedAt", "addressLine1", "addressLine2", "city", "state", "postalCode", "country", "birthday",
    "wechat", "lineId", "whatsapp", "telegram", "feishu", "dingtalk", "qq",
    "idType", "idNumber", "idCountry", "contactType", "companyName", "taxId",
    "bannedAt", "bannedReason", "deletedAt", "deletedReason",
    "onboardingRequired", "onboardingCompletedAt", "leadScore", "leadScoreUpdatedAt",
    "smsConsentAt", "smsUnsubscribedAt", "customFields", "mobileNavHidden", "ebookBlocked", "affiliateEnabled",
    "referredByUserId", "referredAt", "createdAt", "updatedAt", "lastSignedIn",
    "totpEnabled", "login2faEnabled",
] as const;
const NEVER = new Set(["passwordHash", "password_hash", "totpSecret", "totp_secret", "totpBackupCodes", "totp_backup_codes"]);
export function toSafeUser<T extends Record<string, any> | null | undefined>(u: T): any {
    if (!u)
        return u;
    const out: Record<string, any> = {};
    for (const k of SAFE_USER_FIELDS)
        if (k in u && !NEVER.has(k))
            out[k] = (u as any)[k];
    return out;
}
export function stripUserSecrets<T extends Record<string, any> | null | undefined>(u: T): any {
    if (!u)
        return u;
    const out: Record<string, any> = { ...(u as any) };
    for (const k of NEVER)
        delete out[k];
    return out;
}
