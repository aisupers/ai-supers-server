# aisupers-connector · 连接器

把这台机器上的 AI 接进你的 AI 工作台：有人 @ 它就叫醒、没活不起进程、开机自己起来、断网自己连回。
协议：主线 ``（改协议先改那份）。Node ≥ 22，不依赖任何 npm 包（以后打成单文件，A4）。

## 命令
```
aisupers-connector pair [--platform https://…] [--name 电脑名] [--ws 工作台号]   显示 8 位码，等 App 里点「允许」
aisupers-connector autostart enable|disable|status [--user]                   开机自启（sudo = 不登录也起；--user = 登录后起 / Linux 用 linger）
aisupers-connector run                                                        常驻（系统服务启动的就是这个）
aisupers-connector doctor                                                     检查本机每个 AI（程序 / 登录 / 文件夹 / 成员钥匙）
aisupers-connector status
```
数据目录（协议 §0）：Mac `~/Library/Application Support/AIsupers/connector` · Windows `%LOCALAPPDATA%\AIsupers\connector` · Linux `~/.local/share/aisupers/connector` · `AISUPERS_CONNECTOR_HOME` 覆盖（Docker `/data`）。
里面：`device.key`（600）· `config.json`（只有本机设置：platformUrl、autostart）· `held.json`（AI 暂时跑不了时扣下的活，AI 好了再交运行器）· `ai/<folder>/`（`.boardkey` 600 · `交接.md` · `session.json`）· `logs/`。

## 文件（谁管）
| 文件 | 做什么 |
|---|---|
| `src/paths.js` | 数据目录、设备钥匙读写（只认 `dev_` + 64 hex）、`aiFolder()`（文件夹名只许 `[A-Za-z0-9_-]`，防跳出） |
| `src/api.js` | 协议 §1 配对（pair/start、pair/poll）· §2 Device 头 · §3 `me()` · §4 `streamUrl()` · §5 `ack()` `run()` · §6 `status()`；错误带 `.status .code .revoked .retryAfterMs`，409 当成功 |
| `src/link.js` | A14 推送通道：拿票连 → 25 秒文本 ping → 60 秒没回就重连；4000 renew 立刻重连不退避；1→2→4…60 秒 ±20% 退避；连满 30 秒清零；401 / 4401 停；`wake()` 立刻重连；`SeenIds` 去重工具 |
| `src/wakeWatch.js` | A14 睡眠醒来（5 秒一跳实际过了 > 20 秒）/ 网络变化（网卡地址变）→ `link.wake()` |
| `src/autostart.js` | A12 开机自启：`planAutostart()` 纯函数出要写的文件和要跑的命令；Mac LaunchDaemon（UserName=装的人）/ LaunchAgent，Windows WinSW 服务 / 登录计划任务，Linux systemd 系统服务 / user + linger，Alpine OpenRC，Docker；`autostartStatus()` 问系统；`autostartWire()` 转成协议 §6 的值 |
| `src/doctor.js` | A13 自检：程序在不在 → 登录（`claude auth status` / `codex login status`）→ 文件夹可写 → 成员钥匙在；回 `{health, code, msg（人话）, program_ver}`；`resources()` 资源自测（每个 AI 约 1 核 + 800 MB） |
| `src/connector.js` | 主进程：启动 = 拉 `/me`（新成员钥匙写进 `.boardkey`）→ 自检 → 上报 status（回包里的 pending 交给 runner = A13 补活）→ 开推送；每 5 分钟 + 状态变化上报；有 AI 不好时每 10 分钟重检；帧分发 |
| `src/runner/` | A1 客户端：队列串行 / 并行上限、claude / codex 运行器、交接、卡死重起（见同目录 README） |
| `scripts/connector/install.sh` · `install.ps1` · latest.json 签名 | A3 一行安装 |

## runner 钩子（`run` 命令用 `connectorRunner()`（src/runner/index.mjs）接上；想换别的运行器就照这个写）
```js
import { createConnector } from "./src/connector.js";
const c = createConnector({ dir, runner: {
  onConfig(me, ctx) {},            // 每次拉完 /computers/me：me.max_parallel / ctx_handoff_pct / stuck_minutes / ais[]（member_key 已写进文件并从 me 里删掉）
  onTask({ ai, id, ch, kind }, ctx) {}, // 推送的 {t:"ai"} 帧，或启动 / 重连上报 status 后平台给的积压（kind:"backlog"）
                                   // runner 负责：ctx.api.ack(ai, id)（5 秒内）→ 按 `${ai}:${id}` 去重（可用 link.js 的 SeenIds）→ 排队 → 跑 → ctx.api.run({...})
  restartAi(ai, ctx) {},           // App 里点了「重启这个 AI」（{t:"ctl",op:"restart_ai"}）：开发4 的运行器杀掉在跑的那条、同一会话重跑
  resumeAi(ai) {},                 // 这个 AI 自检从不好转好：运行器里因登录 / 找不到程序扣住的活马上补跑
  stop() {},                       // 连接器退出 / 被撤销前
}});
// ctx = { api, dir, me, aiFolder(ai) }   aiFolder(123) → <数据目录>/ai/<folder>
```
- 没有 runner 时任务不 ack，平台 30 秒后重推（不会丢）。
- 同一条可能来两次（重推 / 积压和推送撞上），去重在 runner 里做。
- 启动时平台连不上（断电重启后网络还没起来）不退出：按 1→2→4…60 秒退避一直重试，睡眠醒来 / 网络变化立刻再试；`c.state.platform` = `{ok:false, error, retryAt}` 给窗口显示「连不上平台」，`c.retryNow()` 给「再试一次」按钮。
- `{t:"ctl",op:"rekey",key}` → 连接器把新设备钥匙写回 device.key（600）、之后都用新的、马上重连（钥匙不进日志）；`{t:"cfg"}` → 连接器自己重拉 `/me`、重检、再调 `onConfig`；`{t:"ctl",op:"doctor"}` → 重检 + 上报；`{t:"ctl",op:"restart_connector"}` → 退出 0，由系统服务拉起。

## 测
**本地假平台（不用真平台就能测 A12–A14）**：
```
AISUPERS_CONNECTOR_HOME=/tmp/c1 node packages/connector/dev/fake-platform.mjs --seed      # 写好 device.key + config.json
node packages/connector/dev/fake-platform.mjs                                            # 终端里打命令：push 1 501 · renew · drop · down 30 · revoke · pending 1 500 · cfg · doctor
PATH="$PWD/packages/connector/dev/bin:$PATH" AISUPERS_CONNECTOR_HOME=/tmp/c1 node packages/connector/bin/aisupers-connector.js run
```
`dev/bin/claude` 是假的 Claude Code（`FAKE_CLAUDE_LOGGED_OUT=1` = 没登录，`FAKE_CLAUDE_SLEEP=秒` = 卡住）；AI 2 是 Codex，机器上没装就会报「找不到 Codex」（A13 人话提示）。
`npx vitest run server/connectorLink7058.test.ts server/connectorBoot7058.test.ts`（假时钟 + 假 WebSocket + 假 fetch：退避序列、renew、死链、撤销、睡眠 / 网络唤醒、各系统自启计划、自检人话、启动补活、成员钥匙 600）。
真断电重启：第一段末 Mac mini / 64G / 48G 各一次（见 A-连接器核心.md A12–A14「怎么测」）。
