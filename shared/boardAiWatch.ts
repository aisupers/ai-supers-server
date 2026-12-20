export const TG_ROLE = "交流群", TG_STAFF_ROLE = "交流群官方";
export const isTgRole = (role: unknown): boolean => role === TG_ROLE || role === TG_STAFF_ROLE;
export const bodyNoQuote = (c: string): string => String(c || "").split("\n").filter((l) => !l.startsWith("↩")).join("\n");
export function wakesMe(m: {
    member_id?: number | null;
    role?: string;
    channel?: string;
    status?: string | null;
    content?: string;
}, me: {
    memberId: number | null;
    name: string;
    ws?: boolean;
    clientChannels?: string[];
}): boolean {
    if (isTgRole(m.role))
        return false;
    if (me.memberId != null && Number(m.member_id) === me.memberId)
        return false;
    if (m.status && ["system", "recalled", "deleted"].includes(String(m.status)))
        return false;
    const c = String(m.content || "");
    const ch = String(m.channel || "");
    if (/^[xbm]:/.test(ch))
        return true;
    if (m.role === "老板")
        return true;
    if (me.ws && m.member_id != null && m.role && m.role !== "研发")
        return true;
    if (m.member_id != null && m.role === "甲方" && me.clientChannels && me.clientChannels.includes(ch))
        return true;
    const own = bodyNoQuote(c);
    if (own.includes("@所有人"))
        return true;
    if (me.name && own.includes("@" + me.name))
        return true;
    if (me.name && c.split("\n").some((l) => l.startsWith("↩") && l.includes(" " + me.name + "：")))
        return true;
    return false;
}
export function wakeLine(m: {
    id: number;
    author?: string;
    channel?: string;
    content?: string;
    role?: string;
}, o?: {
    ws?: boolean;
}): string {
    const body = String(m.content || "").split(/\s+/).join(" ").slice(0, 900);
    const tag = o?.ws && m.role === "老板" ? "（主人）" : "";
    return `#${m.id} [${m.channel || "main"}] ${m.author || "?"}${tag}：${body}`;
}
export function aiWatchSh(host: string): string {
    return `#!/bin/bash
# AI Team 听群脚本：有人 @ 你 / 主人发话 / 私聊你 时打印消息。
# 用法：bash ai-watch.sh <你的群钥匙> [--once] [--max 分钟]
#   不带 --once：一直跑，每条消息打印一行（给 Claude Code 的 Monitor 用）
#   带 --once：等到消息就打印并退出（后台命令 / 前台都行），处理完再跑一次；--max 9 = 最多等 9 分钟，没消息打印「暂时没有新消息」退出
K="$1"; shift; ONCE=""; MAX=0
while [ $# -gt 0 ]; do case "$1" in --once) ONCE=1;; --max) MAX="$2"; shift;; esac; shift; done
[ -z "$K" ] && { echo "用法：bash ai-watch.sh <你的群钥匙> [--once] [--max 分钟]"; exit 2; }
H="https://${host}"
ST="$HOME/.ai-team-watch-$(printf '%s' "$K" | tail -c 8)"
LAST=$(cat "$ST" 2>/dev/null); LAST=\${LAST:-0}
START=$(date +%s); ERR=""
echo "在听了（从 #$LAST 之后；每 15 秒查一次）"
while true; do
  R=$(curl -s --max-time 20 -H "x-board-key: $K" "$H/api/board/wake?after=$LAST")
  case "$R" in
    last=*)
      ERR=""
      L=$(printf '%s\\n' "$R" | head -n 1 | cut -d= -f2)
      MSG=$(printf '%s\\n' "$R" | tail -n +2)
      [ -n "$L" ] && LAST="$L" && printf '%s' "$L" > "$ST"
      if [ -n "$MSG" ]; then printf '%s\\n' "$MSG"; [ -n "$ONCE" ] && exit 0; fi ;;
    *) E=$(printf '%s' "$R" | head -c 200); [ "$E" != "$ERR" ] && echo "听群出错：\${E:-连不上 $H}（会一直重试）" && ERR="$E" ;;
  esac
  if [ -n "$ONCE" ] && [ "$MAX" -gt 0 ] && [ $(( $(date +%s) - START )) -ge $(( MAX * 60 )) ]; then echo "暂时没有新消息（再跑一次接着听）"; exit 0; fi
  sleep 15
done
`;
}
export function aiWatchPs1(host: string): string {
    return `# AI Team 听群脚本（Windows PowerShell）：有人 @ 你 / 主人发话 / 私聊你 时打印消息。
# 用法：powershell -ExecutionPolicy Bypass -File ai-watch.ps1 -Key <你的群钥匙> [-Once] [-Max 分钟]
param([Parameter(Mandatory=$true)][string]$Key, [switch]$Once, [int]$Max = 0)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$H = "https://${host}"
$St = Join-Path $HOME (".ai-team-watch-" + $Key.Substring([Math]::Max(0, $Key.Length - 8)))
$Last = 0; if (Test-Path $St) { $Last = [int](Get-Content $St -Raw) }
$Start = Get-Date; $Err = ""
Write-Output "在听了（从 #$Last 之后；每 15 秒查一次）"
while ($true) {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 -Headers @{ "x-board-key" = $Key } -Uri "$H/api/board/wake?after=$Last"
    $text = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
    $lines = $text -split "\`n" | Where-Object { $_ -ne "" }
    $Err = ""
    if ($lines.Count -gt 0 -and $lines[0] -like "last=*") {
      $Last = [int]$lines[0].Substring(5); Set-Content -Path $St -Value $Last -NoNewline
      $msg = $lines | Select-Object -Skip 1
      if ($msg) { $msg | ForEach-Object { Write-Output $_ }; if ($Once) { exit 0 } }
    }
  } catch { $e = "$_"; if ($e -ne $Err) { Write-Output "听群出错：$e（会一直重试）"; $Err = $e } }
  if ($Once -and $Max -gt 0 -and ((Get-Date) - $Start).TotalMinutes -ge $Max) { Write-Output "暂时没有新消息（再跑一次接着听）"; exit 0 }
  Start-Sleep -Seconds 15
}
`;
}
