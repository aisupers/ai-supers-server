export type ConnCat = "office" | "marketing" | "ecom" | "dev" | "custom";
export type ConnCard = {
    id: string;
    cat: ConnCat;
    name: string;
    desc: string;
    icon: string;
    status: "available" | "soon";
};
export const CONN_CATS: Array<{
    id: "all" | ConnCat;
    label: string;
}> = [
    { id: "all", label: "全部" },
    { id: "office", label: "办公" },
    { id: "marketing", label: "营销" },
    { id: "ecom", label: "电商" },
    { id: "dev", label: "开发" },
    { id: "custom", label: "自定义" },
];
export const CONN_CATALOG: ConnCard[] = [
    { id: "dlxai-site", cat: "marketing", name: "DlxAi.Ai 网站", desc: "你的网站后台：AI 能改页面、看订单、回客户", icon: "globe", status: "available" },
    { id: "feishu", cat: "office", name: "飞书", desc: "飞书文档、表格、日历、会议", icon: "message-circle", status: "available" },
    { id: "dingtalk", cat: "office", name: "钉钉", desc: "钉钉消息、待办、审批", icon: "message-square", status: "soon" },
    { id: "wecom", cat: "office", name: "企业微信", desc: "企业微信消息和客户联系", icon: "building-2", status: "soon" },
    { id: "notion", cat: "office", name: "Notion", desc: "Notion 页面和数据库", icon: "file-text", status: "soon" },
    { id: "google-docs", cat: "office", name: "Google 文档表格", desc: "Google 文档、表格、云端硬盘", icon: "sheet", status: "soon" },
    { id: "gmail", cat: "marketing", name: "Gmail", desc: "读信、起草和发送邮件", icon: "mail", status: "soon" },
    { id: "github", cat: "dev", name: "GitHub", desc: "代码仓库、问题和合并请求", icon: "code", status: "soon" },
    { id: "stripe", cat: "ecom", name: "Stripe", desc: "收款、订单和退款记录", icon: "credit-card", status: "soon" },
    { id: "shopify", cat: "ecom", name: "Shopify", desc: "商品、订单和库存", icon: "shopping-bag", status: "soon" },
    { id: "slack", cat: "office", name: "Slack", desc: "Slack 频道消息", icon: "hash", status: "soon" },
    { id: "zoom", cat: "office", name: "Zoom", desc: "会议预约和录制", icon: "video", status: "soon" },
    { id: "mcp", cat: "custom", name: "连接任意 MCP", desc: "填地址和钥匙，连任何支持 MCP 的服务", icon: "plug", status: "available" },
];
export const CONN_CATALOG_IDS: ReadonlySet<string> = new Set(CONN_CATALOG.map((c) => c.id));
export function connNotifyOk(id: unknown): boolean {
    const c = CONN_CATALOG.find((x) => x.id === id);
    return !!c && c.status === "soon";
}
