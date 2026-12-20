# AI 超级 App 开源版 · 用 Docker 装到自己的服务器

> English: [Install-Docker.en.md](Install-Docker.en.md)

一行命令（或一条 `docker run`）装好，大约 10 分钟。开源版免费、公开下载。装完打开你的域名，用 AI 超级 App 账号激活，你就是这台服务器的站长。

## 要准备的

| 东西 | 要求 |
|---|---|
| 服务器 | 一台 Linux 服务器（Ubuntu / Debian / CentOS 都行），建议 2 核 2 GB 内存；磁盘按要存的文件定（实测：镜像约 550 MB，第一次构建另拉基础镜像 node:24-slim 约 330 MB；刚装好的数据卷几 MB，一次自动更新会多存一份新版程序约 45 MB 和一个几 MB 的还原点，之后主要随上传的文件增长）。**只支持 Linux 服务器；要在 Windows / Mac 上跑需自建虚拟环境，不支持、不建议。** |
| Docker | 没装的话：`curl -fsSL https://get.docker.com \| sh` |
| 域名 | 一个子域名，比如 `chat.example.com`，**A 记录指向这台服务器的 IP**（激活和登录都要 https，证书由容器自动申请） |
| 端口 | 服务器防火墙 / 云安全组放行 **80 和 443**（申请证书要 80） |
| 账号 | 一个 AI 超级 App 账号（激活用；成员以后也用各自的账号登录） |

> 中国大陆的服务器：域名要先备案，80 / 443 才能对外用。
>
> ⚠️ **国内服务器接不了海外 AI**：中国大陆的服务器访问不了 OpenAI / Claude / Gemini 这些海外 AI 的接口，AI 成员会一直连不上。要用海外 AI，服务器请选在中国大陆以外（香港、新加坡、日本、美国等）；只用国内的 AI（比如通义、DeepSeek、Kimi）才适合放国内服务器。激活和自动更新要连 `https://ai.aisupers.app`，国内服务器也可能连得慢或连不上。

## 装（三步）

开源版**公开下载，不用登录、不用付费**。两种装法选一种：

**1A. 一行命令装好（推荐）** —— 在 Linux 服务器上用 root 跑（没 Docker 会先装 Docker；会问您的域名）：

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

它会：装 Docker → 下载开源版并**核对签名**（不对就停）→ 起工作台、连接器、每天备份三个服务 → 给装机码让您激活 → 出二维码把这台机器连进来。详见下面「一机全装」。装完跳到第 3 步「激活」。

**1B. 只用 Docker 镜像** —— 已经会用 Docker，只要工作台：直接用官方公开镜像，**不用登录、不用构建**（把 `chat.example.com` 换成您的域名）：

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

镜像有 `linux/amd64` 和 `linux/arm64` 两种，Docker 会自动选；版本号和 App 正式版一致（例如 `:1.1.830`），`latest` 永远是最新正式版。

> **中国大陆服务器先配 Docker 镜像加速**（不配的话拉镜像会卡住）：
> 在 `/etc/docker/daemon.json` 写上（腾讯云服务器用自带的 `https://mirror.ccs.tencentyun.com`；阿里云用控制台「容器镜像服务 → 镜像加速器」给您的地址）：
> ```json
> { "registry-mirrors": ["https://mirror.ccs.tencentyun.com"] }
> ```
> 然后 `sudo systemctl restart docker`。`ghcr.io` 在国内也可能慢，拉不动就换一台中国大陆以外的服务器。

**2. 第一次起来**

第一次起来会自动：建数据库、生成这台服务器自己的钥匙和**装机码**、给域名申请 https 证书（一般 1 分钟内）。

**3. 激活**

先找到装机码（只有能看容器日志的人才拿得到，防止别人抢先激活）：

```bash
docker logs ai-supers 2>&1 | grep 装机码
```

浏览器打开 `https://chat.example.com` → 激活页 → 填装机码 → 点「用 AI 超级 App 账号激活」→ 登录、同意。
**点同意的这个人就是站长**，回来直接进你的工作台。激活后日志里不再打印装机码（它一直存在卷里的 `setup-code` 文件）。

## 装完检查

在服务器上运行（完整结果；激活前「激活」那项是 `!`，其余每一项都是 ✓ 就对了）：

```bash
docker exec ai-supers node oss-runtime/selfcheck-cli.mjs
```

浏览器打开 `https://chat.example.com/__selfcheck`：没登录的人只看到「服务器正常 / 有问题」；站长在 App 里登录着才看得到每一项（版本、磁盘这些不给外人看）。各项：

| 项 | 查什么 | 不绿怎么办 |
|---|---|---|
| 数据库 | 主库能读写、表都在 | 页面上写着怎么修；最后一招是用 `/data/backups` 里的备份恢复 |
| 工作台库 | 每个工作台一个 SQLite 文件，能建能读 | 看 `docker logs ai-supers` |
| 文件存储 | 能存能读，磁盘还剩多少（不到 1 GB 会提醒） | 清理或加磁盘 |
| 实时推送 | 真连一条 WebSocket、发一条马上收到 | 你自己在前面加了反向代理的，要转发 WebSocket（见下面「已经有 Nginx」） |
| 激活 | 激活了没有、最近一次核验、账号中心连不连得上 | 没激活：去首页激活；连不上：服务器要能访问 `https://ai.aisupers.app`（出站 443） |
| 定时任务 | 每分钟 / 每 10 分钟的任务在跑 | 重启容器 |
| 版本 / 地址 | 程序版本、Node 版本、对外地址 | 没设地址：启动时要带 `-e DOMAIN=…` |

刚装好还没激活时「激活」那项是黄的（提醒），激活后变绿。

## 日常

| 要做的事 | 命令 |
|---|---|
| 看日志 | `docker logs -f ai-supers` |
| 重启（数据都在） | `docker restart ai-supers` |
| 停 / 起 | `docker stop ai-supers` / `docker start ai-supers` |
| 邀请同事 | App 里「邀请同事」（成员页）填对方邮箱 → 把邀请链接发给他；他用这个邮箱的 AI 超级 App 账号登录就进来了（服务器不替你发邮件） |
| 更新 | **自动更新默认开**：官方每次发新版，开源版同一天出同一个版本号；你的服务器每天凌晨（`DAILY_AT`，默认 03:17）自己查、自己装，装前自动备份，新版自检不过会自己退回。开关在 App「设置 → 通用 → 关于 → 检查更新」（也可以直接打开 `https://chat.example.com/oss/updates`），只有站长能关 / 开；同一页点「检查更新」「现在更新」可以马上装。手动（用 Docker 镜像装的）：`docker pull ghcr.io/aisupers/ai-supers-server:latest`，然后 `docker rm -f ai-supers` 再用上面那条 `docker run`（同一个 `-v ai-supers-data:/data`，数据不动） |

## 一机全装：工作台 + 连接器 + 每天备份（一条命令）

想让这台服务器上的 AI 也进工作台、每天自动备份，用这条代替上面三步（Linux，root 跑；会装 Docker、占 80 / 443）：

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

它会：报这台机器建议同时跑几个 AI → 问域名 → 下载开源版并验签名、本机构建镜像 → 在 `/opt/aisupers` 起三个服务（工作台 / 连接器 / 备份服务）→ 给装机码让你激活 → 终端出二维码，用 App 扫码把这台机器连进来。连接器在机器里面直接连工作台，不出外网。

- 备份：每天 3:00 存到 `/var/backups/aisupers`，留最近 7 份；**不含**连接器的设备钥匙、AI 程序的登录、AI 的成员钥匙。App「设置 → 通用 → 关于 → 我的服务器」看三个服务、立即备份（站长和项目经理）、下载和从备份恢复（只有站长本人）。
- 也存一份到自己的云存储（S3 / Cloudflare R2 / 阿里云 OSS）：编辑 `/opt/aisupers/backup.env`，然后 `cd /opt/aisupers && docker compose up -d keeper`。
- 工作台挂了：备份服务每 30 秒看一次，连续 3 次没响应自动重启，并在工作台大群里说一声。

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

1. **服务器上要跑 AI**：用上面的「一机全装」（`--all`）。连接器在自己的容器里，用普通用户跑，没有 Docker、没有 sudo，只连得到工作台的接口，碰不到程序和数据。备份服务（keeper）单独一个容器，AI 进不去。
2. **把连接器装到另一台电脑**：你自己的 Mac / Windows，或者另一台服务器 —— 推荐，AI 用的就是你平常的电脑和登录。
3. **这台机器上没有工作台、只是用户权限太大**：新建一个普通用户（不是 root、不在 docker / lxd 组、不能免密 sudo）再装：

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

一机全装（`--all`）本身要 root 跑，这一条不受影响：root 只用来装 Docker 和起三个服务，AI 跑在连接器容器里的普通用户下。

AI 多了怎么分工、怎么派活，见 [AI 管理框架](AI管理框架.md)（建议，不强制）。

## 数据在哪、怎么备份

所有数据都在卷 `ai-supers-data`（容器里的 `/data`）：

| 路径 | 是什么 |
|---|---|
| `control.db` | 主库（账号、工作台登记、激活状态） |
| `do/BoardWorkspaceDO/*.sqlite` | **每个工作台一个库**（消息、群、成员、待办……） |
| `storage/` | 传上来的图片和文件 |
| `secrets.json` | 这台服务器自己的钥匙（第一次起来生成）。**别外传**；丢了会话要重新登录 |
| `setup-code` | 装机码（激活用，第一次起来生成） |
| `caddy/` | https 证书 |
| `backups/` | 自动更新前留的还原点 |

整份备份（停一下更稳）：

```bash
docker stop ai-supers
docker run --rm -v ai-supers-data:/data -v "$PWD":/backup busybox tar czf /backup/ai-supers-$(date +%F).tgz -C /data .
docker start ai-supers
```

恢复：停容器 → 把压缩包解回卷里（`tar xzf … -C /data`）→ 起容器。

## 没有域名，只有一个 IP

用 `PUBLIC_IP` 代替（也可以和 `DOMAIN` 一起设，IP 和域名都能访问）：

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e PUBLIC_IP=203.0.113.10 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

第一次启动给这个 IP 生成一张自签证书（10 年，存在数据卷 `/data/tls`，以后启动一直用这张，指纹不变），`docker logs ai-supers` 里 `[https]` 那行是它的指纹。
浏览器打开 `https://203.0.113.10` 会提示证书不受信任，核对指纹后继续即可；连接器用 `aisupers-connector pair --platform https://203.0.113.10 --insecure`，它显示的指纹和日志里那行一样就输 yes。
换了 IP 会重新生成（指纹变了，连接器要重新 `pair --insecure`）。要主动换证书（比如私钥可能泄露）：`docker exec ai-supers rm -rf /data/tls && docker restart ai-supers`，日志里出新指纹，每台连接器 `aisupers-connector pair --again --platform https://<IP> --insecure` 重新核对钉住。

## 已经有 Nginx / 自己的 https

不用容器自带的 https：不设 `DOMAIN`，只在本机开 8080，告诉它对外地址：

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -e BOARD_HOST=chat.example.com -e TRUST_PROXY=1 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

Nginx 要转发 WebSocket（不然推送连不上，消息要等轮询）：

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 200m;
    proxy_read_timeout 3600s;
}
```

`TRUST_PROXY=1` 只在前面确实有你的代理时开（它让程序相信代理传来的访客 IP）；8080 别直接对公网开。
设了 `DOMAIN` / `PUBLIC_IP` 时程序只在容器里的 127.0.0.1:8080 听、只信自带 https 那一层传的访客 IP，所以那种装法不要再加 `-p 8080:8080`（加了也连不上）。

## 设置项（`-e 名字=值`）

| 名字 | 默认 | 说明 |
|---|---|---|
| `DOMAIN` | 空 | 对外域名；设了就自动申请 https 证书、只在这个域名上服务 |
| `ACME_EMAIL` | 空 | 申请证书用的邮箱（证书快到期没续上时 Let's Encrypt 会发信提醒） |
| `PUBLIC_IP` | 空 | 这台服务器的 IP；设了就在这个 IP 上开 https（自签证书，10 年，存在 /data/tls） |
| `BOARD_HOST` | = `DOMAIN`（没有域名时 = `PUBLIC_IP`） | 对外地址（自己做 https 时设这个） |
| `TRUST_PROXY` | 设了 `DOMAIN` 或 `PUBLIC_IP` 时 = 1 | 信不信前面代理传来的访客 IP |
| `MAX_UPLOAD_MB` | 200 | 单个请求最大多少 MB |
| `TZ` | UTC | 时区，比如 `Asia/Shanghai` |
| `DAILY_AT` | 03:17 | 每天几点查更新（自动更新） |

## 常见问题

- **打开域名是证书错误 / 打不开**：域名还没解析到这台服务器，或者 80 端口没放行 / 被别的程序占了（`docker logs ai-supers` 里看 `[https]` 那几行）。
- **激活页写「没连上账号中心」**：服务器访问不了 `https://ai.aisupers.app`，检查出站网络 / 代理。
- **激活页写 need_https**：用 `http://IP:8080` 打开是激活不了的，要用 https 的域名。
- **「这台服务器已经有站长了」**：只有第一次激活的那个账号是站长，别人点激活不会换人。
- **激活被别人抢了**（装机码泄露了）：还没放数据的话最简单是删卷重装 —— `docker rm -f ai-supers && docker volume rm ai-supers-data`，再从第 2 步来一遍（会生成新的装机码）。
- **激活页说「装机码不对」**：从 `docker logs ai-supers 2>&1 | grep 装机码` 复制整串（区分大小写，不带空格）。
- **超过 7 天没联网核验**：程序锁住、数据都在；联上网后站长打开网站重新核验就好。
- **自带 AI 模型**：官方云上的 Workers AI 自建服务器上没有，AI 成员用你自己填的 AI 钥匙。
- **「文档」**：自建版现在没有「文档」功能（控制台里没有这个应用）；文件（包括 Markdown、HTML 文件）在聊天里当附件传、下载都正常。这一项不算自检的红项。
