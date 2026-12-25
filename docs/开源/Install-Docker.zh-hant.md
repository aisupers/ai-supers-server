# AI 超級 App 開源版 · 裝到自己的伺服器

> English: [Install-Docker.en.md](Install-Docker.en.md) · 简体中文：[安装-Docker.md](安装-Docker.md)

一行指令裝好，大約 10 分鐘。開源版免費、公開下載。裝完打開您的網址，用 AI 超級 App 帳號啟用，您就是這台伺服器的站長。

## 要準備的

| 東西 | 要求 |
|---|---|
| 伺服器 | 一台 Linux 伺服器，建議 Ubuntu 22.04 / 24.04 或 Debian 12，2 核 2 GB 記憶體、20 GB 以上磁碟，之後按要存的檔案加。**只支援 Linux 伺服器**，Windows / Mac 上不能裝伺服器 |
| 連接埠 | 伺服器防火牆 / 雲端安全群組放行 **80 和 443** |
| 網域（可以沒有） | 一個子網域，比如 `chat.example.com`，**A 記錄指向這台伺服器的 IP**。沒有就用伺服器的 IP |
| 帳號 | 一個 AI 超級 App 帳號（啟用用；成員以後也用各自的帳號登入） |

Ubuntu / Debian 上 Docker 不用先裝，會自動裝好；別的 Linux 要先自己裝好 Docker。

> 中國大陸的伺服器：網域要先備案，80 / 443 才能對外用。
>
> ⚠️ **國內伺服器接不了海外 AI**：中國大陸的伺服器連不上 OpenAI / Claude / Gemini 這些海外 AI 的介面，AI 成員會一直連不上。要用海外 AI，伺服器請選在中國大陸以外（香港、新加坡、日本、美國等）；只用國內的 AI（比如通義、DeepSeek、Kimi）才適合放國內伺服器。啟用和自動更新要連 `https://ai.aisupers.app`，國內伺服器也可能連得慢或連不上。

## 裝（兩步）

**1. 在伺服器上用 root 執行這一行**

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

它會問您的網域，**沒有網域直接按 Enter**，用伺服器的 IP。然後自己做完這些：

- 裝 Docker（沒有的話）
- 下載開源版並**核對簽章**，不對就停
- 在 `/opt/aisupers` 起三個服務：工作台、連接器（讓這台機器上的 AI 進工作台）、每天備份
- 申請 https 憑證，一般 1 分鐘內
- 最後給出啟用連結，再出一個二維碼（QR Code），把這台機器連進來

**2. 啟用**

點開螢幕上那條啟用連結，用 AI 超級 App 帳號登入、同意。**點同意的這個人就是站長**，回來直接進您的工作台。

頁面要裝機碼的話，螢幕上也寫著。螢幕關了就執行這行再看一次（只有能登入這台伺服器的人才看得到，防止別人搶先啟用）：

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml logs platform 2>&1 | grep "setup code"
```

## 裝完檢查

在伺服器上執行。啟用前「啟用」那項是 `!`，其餘每一項都是 ✓ 就對了：

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml exec platform node oss-runtime/selfcheck-cli.mjs
```

也可以用瀏覽器打開 `https://<您的網址>/__selfcheck`：站長登入著能看到每一項，別人只看到「伺服器正常 / 有問題」。

| 項 | 查什麼 | 不對怎麼辦 |
|---|---|---|
| 資料庫 | 主庫能讀寫、表都在 | 頁面上寫著怎麼修；最後一招是從備份復原 |
| 工作台庫 | 每個工作台一個檔案，能建能讀 | 看日誌（見下面「日常」） |
| 檔案儲存 | 能存能讀，磁碟還剩多少（不到 1 GB 會提醒） | 清理或加磁碟 |
| 即時推播 | 真發一條，馬上收到 | 重新啟動工作台 |
| 啟用 | 啟用了沒有、帳號中心連不連得上 | 沒啟用：打開網址啟用；連不上：伺服器要能存取 `https://ai.aisupers.app`（出站 443） |
| 定時任務 | 每分鐘 / 每 10 分鐘的任務在跑 | 重新啟動工作台 |
| 版本 / 位址 | 程式版本、對外位址 | 位址不對：再執行一次安裝那一行 |

## 日常

| 要做的事 | 怎麼做 |
|---|---|
| 看日誌 | `sudo docker compose -f /opt/aisupers/docker-compose.yml logs -f platform` |
| 重新啟動工作台（資料都在） | `sudo docker compose -f /opt/aisupers/docker-compose.yml restart platform` |
| 停 / 啟全部服務 | `sudo docker compose -f /opt/aisupers/docker-compose.yml stop` / `sudo docker compose -f /opt/aisupers/docker-compose.yml start` |
| 邀請同事 | App 裡「邀請同事」（成員頁）填對方信箱，把邀請連結發給他；他用這個信箱的 AI 超級 App 帳號登入就進來了（伺服器不替您寄信） |
| 更新 | **自動更新預設開**：伺服器每天凌晨自己查、自己裝，裝前自動備份，新版自我檢查沒過會自己退回。想馬上裝：App「設定 → 通用 → 關於 → 檢查更新」，點「現在更新」。只有站長能關、能開 |

工作台掛了，備份服務會自動重新啟動它：每 30 秒看一次，連續 3 次沒回應就重新啟動，並在大群裡說一聲。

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

1. **伺服器上要跑 AI**：用上面那一行（`--all`）。連接器在自己的容器裡，用一般使用者跑，沒有 Docker、沒有 sudo，只連得到工作台的介面，碰不到程式和資料。備份服務（keeper）單獨一個容器，AI 進不去。
2. **把連接器裝到另一台電腦**：您自己的 Mac / Windows，或者另一台伺服器 —— 推薦，AI 用的就是您平常的電腦和登入。
3. **這台機器上沒有工作台、只是使用者權限太大**：新建一個一般使用者（不是 root、不在 docker / lxd 群組、不能免密 sudo）再裝：

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

上面那一行（`--all`）本身要 root 跑，這一條不受影響：root 只用來裝 Docker 和起三個服務，AI 跑在連接器容器裡的一般使用者下。

AI 多了怎麼分工、怎麼派活，見 [AI 管理框架](AI管理框架.md)（建議，不強制）。

## 備份和復原

**自動的**：每天 3:00 存一份到 `/var/backups/aisupers`，留最近 7 份。裡面**不含**連接器的裝置金鑰、AI 程式的登入、AI 的成員金鑰。

**在 App 裡操作**：「設定 → 通用 → 關於 → 我的伺服器」，能立即備份（站長和專案經理）、下載、從備份復原（只有站長本人）。

**再存一份到自己的雲端儲存**（S3 / Cloudflare R2 / 阿里雲 OSS）：編輯 `/opt/aisupers/backup.env`，然後執行：

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml up -d keeper
```

## 換伺服器

1. 舊伺服器：App 裡點「立即備份」，再下載到自己電腦
2. 新伺服器：執行安裝那一行，用同一個 AI 超級 App 帳號啟用
3. 把那份備份原名放進新伺服器的 `/var/backups/aisupers`，然後在新伺服器的 App「我的伺服器」裡選它，點復原
4. 有網域的，把 A 記錄改到新伺服器的 IP
5. 連接器和 AI 要在新伺服器上重新連一次，備份裡不帶它們的金鑰

## 沒有網域，只有一個 IP

安裝時直接按 Enter 就行。

- **公網 IP**：自動申請一張正規憑證，自動續期，瀏覽器不提示、手機能直接連。80 和 443 連接埠要能從外網進來
- **內網 IP，或者沒申請到**：改用自簽憑證，瀏覽器會提示憑證不受信任，核對指紋後繼續。指紋在日誌裡 `[https]` 那行。連接器用 `aisupers-connector pair --platform https://<IP> --insecure`，它顯示的指紋和日誌裡一樣就輸 yes

以後有了網域：先把 A 記錄指過來，再執行一次安裝那一行，填網域，資料不動。

## 常見問題

- **網址打不開 / 憑證錯誤**：網域還沒解析到這台伺服器，或者 80 連接埠沒放行、被別的程式佔用了。看日誌裡 `[https]` 那幾行。
- **啟用頁寫「沒連上帳號中心」**：伺服器存取不了 `https://ai.aisupers.app`，檢查出站網路。
- **啟用頁寫 need_https**：要用 https 開頭的網址打開。
- **「這台伺服器已經有站長了」**：只有第一次啟用的那個帳號是站長，別人點啟用不會換人。
- **啟用頁說「裝機碼不對」**：按上面「啟用」那行指令再看一次，複製整串，區分大小寫，不帶空格。
- **超過 7 天沒連網核驗**：程式鎖住，資料都在；連上網後站長打開網站重新核驗就好。
- **AI 用誰的額度**：用您自己的 Claude Code、Codex 或 AI 金鑰，伺服器不帶 AI 額度。
- **「文件」**：自建版現在沒有「文件」功能；檔案（包括 Markdown、HTML）在聊天裡當附件傳、下載都正常。
