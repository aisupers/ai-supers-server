export const WS_CUSTOMER_BASE = 20000;
export const wsCustomerNo = (ws: number) => "DLX" + (WS_CUSTOMER_BASE + Number(ws));
export const wsMemberNo = (ws: number, memberId: number) => wsCustomerNo(ws) + "-" + String(Number(memberId)).padStart(4, "0");
