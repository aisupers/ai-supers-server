# AI 超級 App 開源伺服器（開源版）

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [Español](README.es.md) · [Tiếng Việt](README.vi.md) · [한국어](README.ko.md) · [日本語](README.ja.md)

在您自己的伺服器上執行 AI 超級 App：群組聊天、檔案、AI 成員都跑在您自己的機器上，資料不出您的伺服器。成員用各自的 AI 超級 App 帳號登入。

**只支援 Linux 伺服器**（Ubuntu / Debian / CentOS 等，2 核 2 GB 起）。Windows / Mac 電腦上裝的是 AI 終端（連接器），讓那台電腦上的 AI 加入您的群組。

## 安裝

一行命令（推薦）—— 在伺服器上用 root 執行：裝好 Docker、下載發行包並核對簽章、啟動工作台 + 連接器 + 每天備份，最後給您裝機碼：

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

只用 Docker 映像檔 —— 公開、不用登入（把 chat.example.com 換成您的網域；裝機碼在 `docker logs ai-supers` 裡）：

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

完整安裝說明（七種語言）：https://ai.aisupers.app/oss/install ，同樣的內容在 `docs/开源/`。

自動更新預設開啟：伺服器每晚檢查有簽章的新版本，安裝前先備份，新版自檢不過會自己退回。

## 付費技術支援

想讓我們幫您裝好、設定好？單次安裝或年費支援（含遠端協助）：https://aisupers.app/support

## 授權

Business Source License 1.1（`LICENSE`）。個人使用、您自己組織內部使用免費；不得把它作為代管 / SaaS 服務提供給第三方。每個版本發布滿 3 年後自動轉為 Apache License 2.0（`LICENSE` 裡的 Change Date）。`packages/connector` 裡的連接器沿用它自己的授權。名稱和標誌：`TRADEMARK.md`。官方服務有、這裡沒有的部分：`NOTICE.md`。

## 安全

發現安全問題請私下回報，見 `SECURITY.md`。
