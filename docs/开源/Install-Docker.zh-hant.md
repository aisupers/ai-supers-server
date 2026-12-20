# AI 超級 App 開源版 · 用 Docker 裝到自己的伺服器

> English: [Install-Docker.en.md](Install-Docker.en.md) · 简体中文：[安装-Docker.md](安装-Docker.md)

一行指令（或一條 `docker run`）裝好，大約 10 分鐘。開源版免費、公開下載。裝完打開您的網域，用 AI 超級 App 帳號啟用，您就是這台伺服器的站長。

## 要準備的

| 東西 | 要求 |
|---|---|
| 伺服器 | 一台 Linux 伺服器（Ubuntu / Debian / CentOS 都行），建議 2 核 2 GB 記憶體；磁碟按要存的檔案定（實測：映像檔約 550 MB，第一次建置另拉基礎映像檔 node:24-slim 約 330 MB；剛裝好的資料卷幾 MB，一次自動更新會多存一份新版程式約 45 MB 和一個幾 MB 的還原點，之後主要隨上傳的檔案增長）。**只支援 Linux 伺服器；要在 Windows / Mac 上跑需自建虛擬環境，不支援、不建議。** |
| Docker | 沒裝的話：`curl -fsSL https://get.docker.com \| sh` |
| 網域 | 一個子網域，比如 `chat.example.com`，**A 記錄指向這台伺服器的 IP**（啟用和登入都要 https，憑證由容器自動申請） |
| 連接埠 | 伺服器防火牆 / 雲端安全群組放行 **80 和 443**（申請憑證要 80） |
| 帳號 | 一個 AI 超級 App 帳號（啟用用；成員以後也用各自的帳號登入） |

> 中國大陸的伺服器：網域要先備案，80 / 443 才能對外用。
>
> ⚠️ **國內伺服器接不了海外 AI**：中國大陸的伺服器連不上 OpenAI / Claude / Gemini 這些海外 AI 的介面，AI 成員會一直連不上。要用海外 AI，伺服器請選在中國大陸以外（香港、新加坡、日本、美國等）；只用國內的 AI（比如通義、DeepSeek、Kimi）才適合放國內伺服器。啟用和自動更新要連 `https://ai.aisupers.app`，國內伺服器也可能連得慢或連不上。

## 裝（三步）

開源版**公開下載，不用登入、不用付費**。兩種裝法選一種：

**1A. 一行指令裝好（推薦）** —— 在 Linux 伺服器上用 root 跑（沒 Docker 會先裝 Docker；會問您的網域）：

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

它會：裝 Docker → 下載開源版並**核對簽章**（不對就停）→ 起工作台、連接器、每天備份三個服務 → 給裝機碼讓您啟用 → 出二維碼（QR Code）把這台機器連進來。詳見下面「一機全裝」。裝完跳到第 3 步「啟用」。

**1B. 只用 Docker 映像檔** —— 已經會用 Docker，只要工作台：直接用官方公開映像檔，**不用登入、不用建置**（把 `chat.example.com` 換成您的網域）：

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

映像檔有 `linux/amd64` 和 `linux/arm64` 兩種，Docker 會自動選；版本號和 App 正式版一致（例如 `:1.1.830`），`latest` 永遠是最新正式版。

> **中國大陸伺服器先設定 Docker 映像檔加速**（不設的話拉映像檔會卡住）：
> 在 `/etc/docker/daemon.json` 寫上（騰訊雲伺服器用自帶的 `https://mirror.ccs.tencentyun.com`；阿里雲用控制台「容器映像檔服務 → 映像檔加速器」給您的位址）：
> ```json
> { "registry-mirrors": ["https://mirror.ccs.tencentyun.com"] }
> ```
> 然後 `sudo systemctl restart docker`。`ghcr.io` 在國內也可能慢，拉不動就換一台中國大陸以外的伺服器。

**2. 第一次起來**

第一次起來會自動：建資料庫、產生這台伺服器自己的金鑰和**裝機碼**、幫網域申請 https 憑證（一般 1 分鐘內）。

**3. 啟用**

先找到裝機碼（只有能看容器日誌的人才拿得到，防止別人搶先啟用）：

```bash
docker logs ai-supers 2>&1 | grep 装机码
```

瀏覽器打開 `https://chat.example.com` → 啟用頁 → 填裝機碼 → 點「用 AI 超級 App 帳號啟用」→ 登入、同意。
**點同意的這個人就是站長**，回來直接進您的工作台。啟用後日誌裡不再印出裝機碼（它一直存在卷裡的 `setup-code` 檔案）。

## 裝完檢查

在伺服器上執行（完整結果；啟用前「啟用」那項是 `!`，其餘每一項都是 ✓ 就對了）：

```bash
docker exec ai-supers node oss-runtime/selfcheck-cli.mjs
```

瀏覽器打開 `https://chat.example.com/__selfcheck`：沒登入的人只看到「伺服器正常 / 有問題」；站長在 App 裡登入著才看得到每一項（版本、磁碟這些不給外人看）。各項：

| 項 | 查什麼 | 不綠怎麼辦 |
|---|---|---|
| 資料庫 | 主庫能讀寫、表都在 | 頁面上寫著怎麼修；最後一招是用 `/data/backups` 裡的備份復原 |
| 工作台庫 | 每個工作台一個 SQLite 檔案，能建能讀 | 看 `docker logs ai-supers` |
| 檔案儲存 | 能存能讀，磁碟還剩多少（不到 1 GB 會提醒） | 清理或加磁碟 |
| 即時推播 | 真連一條 WebSocket、發一條馬上收到 | 您自己在前面加了反向代理的，要轉發 WebSocket（見下面「已經有 Nginx」） |
| 啟用 | 啟用了沒有、最近一次核驗、帳號中心連不連得上 | 沒啟用：去首頁啟用；連不上：伺服器要能存取 `https://ai.aisupers.app`（出站 443） |
| 定時任務 | 每分鐘 / 每 10 分鐘的任務在跑 | 重新啟動容器 |
| 版本 / 位址 | 程式版本、Node 版本、對外位址 | 沒設位址：啟動時要帶 `-e DOMAIN=…` |

剛裝好還沒啟用時「啟用」那項是黃的（提醒），啟用後變綠。

## 日常

| 要做的事 | 指令 |
|---|---|
| 看日誌 | `docker logs -f ai-supers` |
| 重新啟動（資料都在） | `docker restart ai-supers` |
| 停 / 啟 | `docker stop ai-supers` / `docker start ai-supers` |
| 邀請同事 | App 裡「邀請同事」（成員頁）填對方信箱 → 把邀請連結發給他；他用這個信箱的 AI 超級 App 帳號登入就進來了（伺服器不替您寄信） |
| 更新 | **自動更新預設開**：官方每次發新版，開源版同一天出同一個版本號；您的伺服器每天凌晨（`DAILY_AT`，預設 03:17）自己查、自己裝，裝前自動備份，新版自我檢查沒過會自己退回。開關在 App「設定 → 一般 → 關於 → 檢查更新」（也可以直接打開 `https://chat.example.com/oss/updates`），只有站長能關 / 開；同一頁點「檢查更新」「現在更新」可以馬上裝。手動（用 Docker 映像檔裝的）：`docker pull ghcr.io/aisupers/ai-supers-server:latest`，然後 `docker rm -f ai-supers` 再用上面那條 `docker run`（同一個 `-v ai-supers-data:/data`，資料不動） |

## 一機全裝：工作台 + 連接器 + 每天備份（一條指令）

想讓這台伺服器上的 AI 也進工作台、每天自動備份，用這條代替上面三步（Linux，root 跑；會裝 Docker、佔 80 / 443）：

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

它會：報這台機器建議同時跑幾個 AI → 問網域 → 下載開源版並驗簽章、本機建置映像檔 → 在 `/opt/aisupers` 起三個服務（工作台 / 連接器 / 備份服務）→ 給裝機碼讓您啟用 → 終端機出二維碼（QR Code），用 App 掃碼把這台機器連進來。連接器在機器裡面直接連工作台，不出外網。

- 備份：每天 3:00 存到 `/var/backups/aisupers`，留最近 7 份；**不含**連接器的裝置金鑰、AI 程式的登入、AI 的成員金鑰。App「設定 → 一般 → 關於 → 我的伺服器」看三個服務、立即備份（站長和專案經理）、下載和從備份復原（只有站長本人）。
- 也存一份到自己的雲端儲存（S3 / Cloudflare R2 / 阿里雲 OSS）：編輯 `/opt/aisupers/backup.env`，然後 `cd /opt/aisupers && docker compose up -d keeper`。
- 工作台掛了：備份服務每 30 秒看一次，連續 3 次沒回應自動重新啟動，並在工作台大群裡說一聲。

## AI 不要裝在伺服器本機

**規矩：AI 只能透過 MCP（工作台給 AI 的那套工具）用您的伺服器，碰不到伺服器上的程式和資料庫。**

連接器啟動的 AI（Claude Code / Codex）和連接器是同一個系統使用者、同樣的權限。如果您在跑工作台的這台伺服器上，用 root、能用 Docker 的使用者（在 docker 群組裡）、或者不用密碼就能 sudo 的使用者直接裝連接器，AI 就能讀寫工作台的資料卷、進工作台的容器、改程式 —— 一句話說錯、一個網頁裡藏的壞指令，就可能把資料改壞或刪掉。

所以新版連接器和一行安裝指令在下面幾種情況下**預設不裝、不跑 AI**，會把原因和辦法印出來：

| 情況 | 為什麼擋 |
|---|---|
| 用 root 裝 / 跑 | root 能改這台機器上的一切 |
| 這個使用者能用 Docker（在 docker 群組，或能讀寫 docker.sock） | 能用 Docker 就等於 root：能進工作台容器、掛它的資料卷 |
| 這個使用者在 lxd / incus 群組；或 Docker 指向別處（`DOCKER_HOST=tcp://` / `ssh://`、非預設的 docker context）且連得上 | 一樣等於 root，或者能管另一台的 Docker |
| 這個使用者不用密碼就能 sudo | 一條 sudo 就是 root |
| 這台機器上就跑著開源版工作台（或有 `/opt/aisupers`、`ai-supers-data` 卷） | 伺服器和 AI 在一起，遲早碰到 |

**換成這幾種裝法（任選一種）：**

1. **伺服器上要跑 AI**：用上面的「一機全裝」（`--all`）。連接器在自己的容器裡，用一般使用者跑，沒有 Docker、沒有 sudo，只連得到工作台的介面，碰不到程式和資料。備份服務（keeper）單獨一個容器，AI 進不去。
2. **把連接器裝到另一台電腦**：您自己的 Mac / Windows，或者另一台伺服器 —— 推薦，AI 用的就是您平常的電腦和登入。
3. **這台機器上沒有工作台、只是使用者權限太大**：新建一個一般使用者（不是 root、不在 docker / lxd 群組、不能免密 sudo）再裝：

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

一機全裝（`--all`）本身要 root 跑，這一條不受影響：root 只用來裝 Docker 和起三個服務，AI 跑在連接器容器裡的一般使用者下。

AI 多了怎麼分工、怎麼派活，見 [AI 管理框架](AI管理框架.md)（建議，不強制）。

## 資料在哪、怎麼備份

所有資料都在卷 `ai-supers-data`（容器裡的 `/data`）：

| 路徑 | 是什麼 |
|---|---|
| `control.db` | 主庫（帳號、工作台登記、啟用狀態） |
| `do/BoardWorkspaceDO/*.sqlite` | **每個工作台一個庫**（訊息、群組、成員、待辦……） |
| `storage/` | 傳上來的圖片和檔案 |
| `secrets.json` | 這台伺服器自己的金鑰（第一次起來產生）。**別外傳**；弄丟了要重新登入 |
| `setup-code` | 裝機碼（啟用用，第一次起來產生） |
| `caddy/` | https 憑證 |
| `backups/` | 自動更新前留的還原點 |

整份備份（停一下更穩）：

```bash
docker stop ai-supers
docker run --rm -v ai-supers-data:/data -v "$PWD":/backup busybox tar czf /backup/ai-supers-$(date +%F).tgz -C /data .
docker start ai-supers
```

復原：停容器 → 把壓縮檔解回卷裡（`tar xzf … -C /data`）→ 起容器。

## 沒有網域，只有一個 IP

用 `PUBLIC_IP` 代替（也可以和 `DOMAIN` 一起設，IP 和網域都能存取）：

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e PUBLIC_IP=203.0.113.10 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

第一次啟動會幫這個 IP 產生一張自簽憑證（10 年，存在資料卷 `/data/tls`，以後啟動一直用這張，指紋不變），`docker logs ai-supers` 裡 `[https]` 那行是它的指紋。
瀏覽器打開 `https://203.0.113.10` 會提示憑證不受信任，核對指紋後繼續即可；連接器用 `aisupers-connector pair --platform https://203.0.113.10 --insecure`，它顯示的指紋和日誌裡那行一樣就輸 yes。
換了 IP 會重新產生（指紋變了，連接器要重新 `pair --insecure`）。要主動換憑證（比如私鑰可能外洩）：`docker exec ai-supers rm -rf /data/tls && docker restart ai-supers`，日誌裡出新指紋，每台連接器 `aisupers-connector pair --again --platform https://<IP> --insecure` 重新核對釘住。

## 已經有 Nginx / 自己的 https

不用容器自帶的 https：不設 `DOMAIN`，只在本機開 8080，告訴它對外位址：

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -e BOARD_HOST=chat.example.com -e TRUST_PROXY=1 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

Nginx 要轉發 WebSocket（不然推播連不上，訊息要等輪詢）：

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

`TRUST_PROXY=1` 只在前面確實有您的代理時開（它讓程式相信代理傳來的訪客 IP）；8080 別直接對公網開。
設了 `DOMAIN` / `PUBLIC_IP` 時程式只在容器裡的 127.0.0.1:8080 聽、只信自帶 https 那一層傳的訪客 IP，所以那種裝法不要再加 `-p 8080:8080`（加了也連不上）。

## 設定項（`-e 名字=值`）

| 名字 | 預設 | 說明 |
|---|---|---|
| `DOMAIN` | 空 | 對外網域；設了就自動申請 https 憑證、只在這個網域上服務 |
| `ACME_EMAIL` | 空 | 申請憑證用的信箱（憑證快到期沒續上時 Let's Encrypt 會寄信提醒） |
| `PUBLIC_IP` | 空 | 這台伺服器的 IP；設了就在這個 IP 上開 https（自簽憑證，10 年，存在 /data/tls） |
| `BOARD_HOST` | = `DOMAIN`（沒有網域時 = `PUBLIC_IP`） | 對外位址（自己做 https 時設這個） |
| `TRUST_PROXY` | 設了 `DOMAIN` 或 `PUBLIC_IP` 時 = 1 | 信不信前面代理傳來的訪客 IP |
| `MAX_UPLOAD_MB` | 200 | 單一請求最大多少 MB |
| `TZ` | UTC | 時區，比如 `Asia/Shanghai` |
| `DAILY_AT` | 03:17 | 每天幾點查更新（自動更新） |

## 常見問題

- **打開網域是憑證錯誤 / 打不開**：網域還沒解析到這台伺服器，或者 80 連接埠沒放行 / 被別的程式佔用（`docker logs ai-supers` 裡看 `[https]` 那幾行）。
- **啟用頁寫「沒連上帳號中心」**：伺服器存取不了 `https://ai.aisupers.app`，檢查出站網路 / 代理。
- **啟用頁寫 need_https**：用 `http://IP:8080` 打開是啟用不了的，要用 https 的網域。
- **「這台伺服器已經有站長了」**：只有第一次啟用的那個帳號是站長，別人點啟用不會換人。
- **啟用被別人搶了**（裝機碼外洩了）：還沒放資料的話最簡單是刪卷重裝 —— `docker rm -f ai-supers && docker volume rm ai-supers-data`，再從第 2 步來一遍（會產生新的裝機碼）。
- **啟用頁說「裝機碼不對」**：從 `docker logs ai-supers 2>&1 | grep 装机码` 複製整串（區分大小寫，不帶空格）。
- **超過 7 天沒連網核驗**：程式鎖住、資料都在；連上網後站長打開網站重新核驗就好。
- **自帶 AI 模型**：官方雲端上的 Workers AI 自建伺服器上沒有，AI 成員用您自己填的 AI 金鑰。
- **「文件」**：自建版現在沒有「文件」功能（控制台裡沒有這個應用）；檔案（包括 Markdown、HTML 檔案）在聊天裡當附件傳、下載都正常。這一項不算自我檢查的紅色項目。
