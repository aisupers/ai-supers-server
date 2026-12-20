// 行业内容包是纯 JS（命令行灌 demo 站和 Worker 灌模板共用同一份）。
// 全项目只有内容包用 .mjs 导入，给一个统一声明，省得为 9 个包各写一份类型。
declare module "*.mjs" {
  const pack: any;
  export default pack;
  export function emitSql(p: any): string;
  export function localizePack(p: any, locale: string): any;
}
