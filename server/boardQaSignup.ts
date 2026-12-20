const QA_SIGNUP_EMAIL = /^(?!)$/;
export function qaSignupEmailOk(email: unknown): boolean {
    return QA_SIGNUP_EMAIL.test(String(email || "").trim().toLowerCase());
}
