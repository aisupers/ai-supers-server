let _env = {
    jwtSecret: "",
    googleClientId: "",
    googleClientSecret: "",
    stripeSecretKey: "",
    stripeWebhookSecret: "",
    deepseekApiKey: "",
    cloudflareTurnstileSecret: "",
    qaBypassSecret: "",
    ownerOpenId: "",
    contactNotifyEmail: "",
    gmailRefreshToken: "",
    gmailSenderEmail: "",
    gmailFromEmail: "",
    paypalClientId: "",
    paypalClientSecret: "",
    paypalWebhookId: "",
    paypalEnv: "" as "live" | "sandbox" | "",
    postmarkServerToken: "",
    postmarkFromEmail: "",
    resendApiKey: "",
    sesAccessKeyId: "",
    sesSecretAccessKey: "",
    sesRegion: "",
    sesSnsTopicArn: "",
    resendFromEmail: "",
    resendApiKeyCn: "",
    resendApiKeyIntl: "",
    sendgridApiKey: "",
    sendgridFromEmail: "",
    aliyunSmsAccessKeyId: "",
    aliyunSmsAccessKeySecret: "",
    aliyunSmsRegion: "" as string,
    aliyunSmsDefaultSign: "",
    twilioAccountSid: "",
    twilioAuthToken: "",
    aliyunSmsCallbackToken: "",
    twilioMessagingServiceSid: "",
    twilioFromNumber: "",
    twilioWebhookSecret: "",
    smsShortLinkDomain: "",
    larkAppId: "",
    larkAppSecret: "",
    larkSalesChatId: "",
    zoomAccountId: "",
    zoomClientId: "",
    zoomClientSecret: "",
};
export type WorkerEnv = typeof _env;
export function setEnv(env: WorkerEnv) {
    _env = env;
}
export function getEnv(): WorkerEnv {
    return _env;
}
let _storage: R2Bucket | null = null;
export function setStorage(storage: R2Bucket) {
    _storage = storage;
}
export function getStorage(): R2Bucket | null {
    return _storage;
}
