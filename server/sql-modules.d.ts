declare module "*.sql" {
  const content: string;
  export default content;
}
// #2924：server/vendor/*.txt（自己出的第三方库文件，wrangler 默认 Text 规则按文字打进包）
declare module "*.txt" {
  const content: string;
  export default content;
}

declare module "*.md" {
  const text: string;
  export default text;
}
