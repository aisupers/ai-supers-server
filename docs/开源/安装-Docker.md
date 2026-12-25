# AI 超级 App 开源版 · 装到自己的服务器

> English: [Install-Docker.en.md](Install-Docker.en.md)

一行命令装好，大约 10 分钟。开源版免费、公开下载。装完打开您的网址，用 AI 超级 App 账号激活，您就是这台服务器的站长。

## 要准备的

| 东西 | 要求 |
|---|---|
| 服务器 | 一台 Linux 服务器，建议 Ubuntu 22.04 / 24.04 或 Debian 12，2 核 2 GB 内存、20 GB 以上磁盘，之后按要存的文件加。**只支持 Linux 服务器**，Windows / Mac 上不能装服务器 |
| 端口 | 服务器防火墙 / 云安全组放行 **80 和 443** |
| 域名（可以没有） | 一个子域名，比如 `chat.example.com`，**A 记录指向这台服务器的 IP**。没有就用服务器的 IP |
| 账号 | 一个 AI 超级 App 账号（激活用；成员以后也用各自的账号登录） |

Ubuntu / Debian 上 Docker 不用先装，会自动装好；别的 Linux 要先自己装好 Docker。

> 中国大陆的服务器：域名要先备案，80 / 443 才能对外用。
>
> ⚠️ **国内服务器接不了海外 AI**：中国大陆的服务器访问不了 OpenAI / Claude / Gemini 这些海外 AI 的接口，AI 成员会一直连不上。要用海外 AI，服务器请选在中国大陆以外（香港、新加坡、日本、美国等）；只用国内的 AI（比如通义、DeepSeek、Kimi）才适合放国内服务器。激活和自动更新要连 `https://ai.aisupers.app`，国内服务器也可能连得慢或连不上。

## 装（两步）

**1. 在服务器上用 root 运行这一行**

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

它会问您的域名，**没有域名直接按回车**，用服务器的 IP。然后自己做完这些：

- 装 Docker（没有的话）
- 下载开源版并**核对签名**，不对就停
- 在 `/opt/aisupers` 起三个服务：工作台、连接器（让这台机器上的 AI 进工作台）、每天备份
- 申请 https 证书，一般 1 分钟内
- 最后给出激活链接，再出一个二维码，把这台机器连进来

**2. 激活**

点开屏幕上那条激活链接，用 AI 超级 App 账号登录、同意。**点同意的这个人就是站长**，回来直接进您的工作台。

页面要装机码的话，屏幕上也写着。屏幕关了就运行这行再看一次（只有能登这台服务器的人才看得到，防止别人抢先激活）：

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml logs platform 2>&1 | grep "setup code"
```

## 装完检查

在服务器上运行。激活前「激活」那项是 `!`，其余每一项都是 ✓ 就对了：

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml exec platform node oss-runtime/selfcheck-cli.mjs
```

也可以用浏览器打开 `https://您的网址/__selfcheck`：站长登录着能看到每一项，别人只看到「服务器正常 / 有问题」。

| 项 | 查什么 | 不对怎么办 |
|---|---|---|
| 数据库 | 主库能读写、表都在 | 页面上写着怎么修；最后一招是从备份恢复 |
| 工作台库 | 每个工作台一个文件，能建能读 | 看日志（见下面「日常」） |
| 文件存储 | 能存能读，磁盘还剩多少（不到 1 GB 会提醒） | 清理或加磁盘 |
| 实时推送 | 真发一条，马上收到 | 重启工作台 |
| 激活 | 激活了没有、账号中心连不连得上 | 没激活：打开网址激活；连不上：服务器要能访问 `https://ai.aisupers.app`（出站 443） |
| 定时任务 | 每分钟 / 每 10 分钟的任务在跑 | 重启工作台 |
| 版本 / 地址 | 程序版本、对外地址 | 地址不对：再运行一次安装那一行 |

## 日常

| 要做的事 | 怎么做 |
|---|---|
| 看日志 | `sudo docker compose -f /opt/aisupers/docker-compose.yml logs -f platform` |
| 重启工作台（数据都在） | `sudo docker compose -f /opt/aisupers/docker-compose.yml restart platform` |
| 停 / 起全部服务 | `sudo docker compose -f /opt/aisupers/docker-compose.yml stop` / `sudo docker compose -f /opt/aisupers/docker-compose.yml start` |
| 邀请同事 | App 里「邀请同事」（成员页）填对方邮箱，把邀请链接发给他；他用这个邮箱的 AI 超级 App 账号登录就进来了（服务器不替您发邮件） |
| 更新 | **自动更新默认开**：服务器每天凌晨自己查、自己装，装前自动备份，新版自检不过会自己退回。想马上装：App「设置 → 通用 → 关于 → 检查更新」，点「现在更新」。只有站长能关、能开 |

工作台挂了，备份服务会自动重启它：每 30 秒看一次，连续 3 次没响应就重启，并在大群里说一声。

## AI 不要装在服务器本机

**规矩：AI 只能通过 MCP（工作台给 AI 的那套工具）用你的服务器，碰不到服务器上的程序和数据库。**

连接器启动的 AI（Claude Code / Codex）和连接器是同一个系统用户、同样的权限。如果你在跑工作台的这台服务器上，用 root、能用 Docker 的用户（在 docker 组里）、或者不用密码就能 sudo 的用户直接装连接器，AI 就能读写工作台的数据卷、进工作台的容器、改程序 —— 一句话说错、一个网页里藏的坏指令，就可能把数据改坏或删掉。

所以新版连接器和一行安装命令在下面几种情况下**默认不装、不跑 AI**，会把原因和办法打出来：

| 情况 | 为什么拦 |
|---|---|
| 用 root 装 / 跑 | root 能改这台机器上的一切 |
| 这个用户能用 Docker（在 docker 组，或能读写 docker.sock） | 能用 Docker 就等于 root：能进工作台容器、挂它的数据卷 |
| 这个用户在 lxd / incus 组；或 Docker 指向别处（`DOCKER_HOST=tcp://` / `ssh://`、非默认的 docker context）且连得上 | 一样等于 root，或者能管另一台的 Docker |
| 这个用户不用密码就能 sudo | 一条 sudo 就是 root |
| 这台机器上就跑着开源版工作台（或有 `/opt/aisupers`、`ai-supers-data` 卷） | 服务器和 AI 在一起，迟早碰到 |

**换成这几种装法（任选一种）：**

1. **服务器上要跑 AI**：用上面那一行（`--all`）。连接器在自己的容器里，用普通用户跑，没有 Docker、没有 sudo，只连得到工作台的接口，碰不到程序和数据。备份服务（keeper）单独一个容器，AI 进不去。
2. **把连接器装到另一台电脑**：你自己的 Mac / Windows，或者另一台服务器 —— 推荐，AI 用的就是你平常的电脑和登录。
3. **这台机器上没有工作台、只是用户权限太大**：新建一个普通用户（不是 root、不在 docker / lxd 组、不能免密 sudo）再装：

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

上面那一行（`--all`）本身要 root 跑，这一条不受影响：root 只用来装 Docker 和起三个服务，AI 跑在连接器容器里的普通用户下。

AI 多了怎么分工、怎么派活，见 [AI 管理框架](AI管理框架.md)（建议，不强制）。

## 备份和恢复

**自动的**：每天 3:00 存一份到 `/var/backups/aisupers`，留最近 7 份。里面**不含**连接器的设备钥匙、AI 程序的登录、AI 的成员钥匙。

**在 App 里操作**：「设置 → 通用 → 关于 → 我的服务器」，能立即备份（站长和项目经理）、下载、从备份恢复（只有站长本人）。

**再存一份到自己的云存储**（S3 / Cloudflare R2 / 阿里云 OSS）：编辑 `/opt/aisupers/backup.env`，然后运行：

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml up -d keeper
```

## 换服务器

1. 旧服务器：App 里点「立即备份」，再下载到自己电脑
2. 新服务器：运行安装那一行，用同一个 AI 超级 App 账号激活
3. 把那份备份原名放进新服务器的 `/var/backups/aisupers`，然后在新服务器的 App「我的服务器」里选它，点恢复
4. 有域名的，把 A 记录改到新服务器的 IP
5. 连接器和 AI 要在新服务器上重新连一次，备份里不带它们的钥匙

## 没有域名，只有一个 IP

安装时直接按回车就行。

- **公网 IP**：自动申请一张正规证书，自动续，浏览器不提示、手机能直接连。80 和 443 端口要能从外网进来
- **内网 IP，或者没申请到**：改用自签证书，浏览器会提示证书不受信任，核对指纹后继续。指纹在日志里 `[https]` 那行。连接器用 `aisupers-connector pair --platform https://您的IP --insecure`，它显示的指纹和日志里一样就输 yes

以后有了域名：先把 A 记录指过来，再运行一次安装那一行，填域名，数据不动。

## 常见问题

- **网址打不开 / 证书错误**：域名还没解析到这台服务器，或者 80 端口没放行、被别的程序占了。看日志里 `[https]` 那几行。
- **激活页写「没连上账号中心」**：服务器访问不了 `https://ai.aisupers.app`，检查出站网络。
- **激活页写 need_https**：要用 https 开头的网址打开。
- **「这台服务器已经有站长了」**：只有第一次激活的那个账号是站长，别人点激活不会换人。
- **激活页说「装机码不对」**：按上面「激活」那行命令再看一次，复制整串，区分大小写，不带空格。
- **超过 7 天没联网核验**：程序锁住，数据都在；联上网后站长打开网站重新核验就好。
- **AI 用谁的额度**：用您自己的 Claude Code、Codex 或 AI 钥匙，服务器不带 AI 额度。
- **「文档」**：自建版现在没有「文档」功能；文件（包括 Markdown、HTML）在聊天里当附件传、下载都正常。
