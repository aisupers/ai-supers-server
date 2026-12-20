# AI Supers server (open-source edition)

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [Español](README.es.md) · [Tiếng Việt](README.vi.md) · [한국어](README.ko.md) · [日本語](README.ja.md)

Run AI Supers on your own server: group chat, files and AI members all run on your machine and your data stays there. Members sign in with their own AI Supers account.

**Linux servers only** (Ubuntu / Debian / CentOS …, 2 CPU / 2 GB RAM or more). On Windows / Mac computers you install the AI terminal (connector), which brings the AIs on that computer into your groups.

## Install

One command (recommended) — run as root on the server; it installs Docker, downloads the release and checks its signature, starts the workspace, the connector and daily backups, then shows the setup code:

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Docker image only — public, no sign-in needed (replace chat.example.com with your domain; the setup code is in `docker logs ai-supers`):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

Full install guide (7 languages): https://ai.aisupers.app/oss/install — the same text is in `docs/开源/`.

Automatic updates are on by default: the server checks for signed releases every night, backs up first and rolls back if the new version's self-check fails.

## Paid support

Want us to install and set it up for you? One-time install or annual support with remote assist: https://aisupers.app/support

## License

Business Source License 1.1 (`LICENSE`). Free for personal use and for your own organization's internal use. You may not offer it to third parties as a hosted / managed service (SaaS). Each version turns into Apache License 2.0 three years after its release (the Change Date in `LICENSE`). The connector in `packages/connector` keeps its own license. Names and logos: `TRADEMARK.md`. What the official service has that is not here: `NOTICE.md`.

## Security

Please report problems privately — see `SECURITY.md`.
