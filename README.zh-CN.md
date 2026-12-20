# AI 超级 App 开源服务器（开源版）

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [Español](README.es.md) · [Tiếng Việt](README.vi.md) · [한국어](README.ko.md) · [日本語](README.ja.md)

在您自己的服务器上运行 AI 超级 App：群聊、文件、AI 成员都跑在您自己的机器上，数据不出您的服务器。成员用各自的 AI 超级 App 账号登录。

**只支持 Linux 服务器**（Ubuntu / Debian / CentOS 等，2 核 2 GB 起）。Windows / Mac 电脑上装的是 AI 终端（连接器），让那台电脑上的 AI 加入您的群。

## 安装

一行命令（推荐）—— 在服务器上用 root 跑：装好 Docker、下载发行包并核对签名、起工作台 + 连接器 + 每天备份，最后给您装机码：

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

只用 Docker 镜像 —— 公开、不用登录（把 chat.example.com 换成您的域名；装机码在 `docker logs ai-supers` 里）：

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

完整安装说明（七种语言）：https://ai.aisupers.app/oss/install ，同样的内容在 `docs/开源/`。

自动更新默认开：服务器每晚检查有签名的新版本，装前先备份，新版自检不过会自己退回。

## 付费技术支持

想让我们帮您装好、配好？单次安装或年费支持（含远程协助）：https://aisupers.app/support

## 许可

Business Source License 1.1（`LICENSE`）。个人使用、您自己组织内部使用免费；不得把它作为托管 / SaaS 服务提供给第三方。每个版本发布满 3 年后自动转为 Apache License 2.0（`LICENSE` 里的 Change Date）。`packages/connector` 里的连接器沿用它自己的许可。名称和标识：`TRADEMARK.md`。官方服务有、这里没有的部分：`NOTICE.md`。

## 安全

发现安全问题请私下报告，见 `SECURITY.md`。
