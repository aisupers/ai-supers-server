# AI Supers App open-source edition · Install on your own server with Docker

> 中文：[安装-Docker.md](安装-Docker.md)

One command (or one `docker run`), about 10 minutes. The open-source edition is free and public. Then open your domain, activate with an AI Supers account, and you are the owner of this server.

## What you need

| Item | Requirement |
|---|---|
| Server | A Linux server (Ubuntu / Debian / CentOS…), 2 CPU and 2 GB RAM recommended; disk depends on the files you keep (measured: the image is about 550 MB, and the first build also pulls the base image node:24-slim, about 330 MB; a fresh data volume is a few MB, each automatic update keeps a copy of the new program, about 45 MB, plus a restore point of a few MB; after that it grows mainly with uploaded files). **Linux servers only; running it on Windows / Mac needs a virtual machine you set up yourself — not supported, not recommended.** |
| Docker | Not installed yet: `curl -fsSL https://get.docker.com \| sh` |
| Domain | A subdomain such as `chat.example.com` with an **A record pointing to the server's IP** (activation and sign-in need https; the container gets the certificate itself) |
| Ports | Open **80 and 443** in the server firewall / cloud security group (80 is needed for the certificate) |
| Account | An AI Supers account (for activation; members later sign in with their own accounts) |

> Servers in mainland China: the domain must have an ICP filing before ports 80 / 443 can be used publicly.
>
> ⚠️ **Servers in mainland China cannot reach overseas AI**: OpenAI / Claude / Gemini APIs are not reachable from mainland China, so AI members will never connect. If you want overseas AI, put the server outside mainland China (Hong Kong, Singapore, Japan, US, …); a mainland server only makes sense with domestic AI providers. Activation and auto-update also need `https://ai.aisupers.app`, which may be slow or blocked from mainland China.

## Install (three steps)

The open-source edition is **public — no sign-in, no payment**. Pick one of two ways:

**1A. One command (recommended)** — run it as root on a Linux server (it installs Docker first if needed and asks for your domain):

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

It installs Docker → downloads the open-source edition and **checks its signature** (stops if it doesn't match) → starts three services: workspace, connector and daily backup → gives you the setup code to activate → shows a QR code to connect this machine. See "Everything on one machine" below. When it's done, go to step 3, "Activate".

**1B. Docker image only** — already use Docker and only want the workspace: use the official public image, **no sign-in, no build** (replace `chat.example.com` with your domain):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

The image comes in `linux/amd64` and `linux/arm64`; Docker picks the right one. Version tags match the official App release (e.g. `:1.1.830`); `latest` is always the newest release.

> **Servers in mainland China: set a Docker registry mirror first** (otherwise pulling hangs).
> Put this in `/etc/docker/daemon.json` (Tencent Cloud servers: the built-in `https://mirror.ccs.tencentyun.com`; Alibaba Cloud: the address shown under Container Registry → Image Accelerator):
> ```json
> { "registry-mirrors": ["https://mirror.ccs.tencentyun.com"] }
> ```
> Then `sudo systemctl restart docker`. `ghcr.io` can also be slow from mainland China; if it won't pull, use a server outside mainland China.

**2. First start**

On first start it creates the database, generates this server's own keys and a **setup code**, and gets an https certificate for the domain (usually within a minute).

**3. Activate**

First get the setup code (only someone who can read the container log has it, so nobody else can activate before you):

```bash
docker logs ai-supers 2>&1 | grep "setup code"
```

Open `https://chat.example.com` → the activation page → enter the setup code → click "Activate with an AI Supers account" → sign in and agree.
**Whoever agrees becomes the owner**, and lands straight in their workspace. After activation the code is no longer printed in the log (it stays in the volume's `setup-code` file).

## Check the install

Run on the server (full result; before activation the "Activation" line shows `!`, every other line should have a ✓):

```bash
docker exec ai-supers node oss-runtime/selfcheck-cli.mjs --en
```

In a browser, `https://chat.example.com/__selfcheck` shows visitors only "Server OK / has a problem"; the owner, signed in to the app, sees every line (versions, disk etc. are not shown to outsiders). The lines:

| Item | What it checks | If it is not green |
|---|---|---|
| Database | Main database readable / writable, tables in place | The page says how to fix it; last resort: restore from `/data/backups` |
| Workspace databases | One SQLite file per workspace; create + read works | See `docker logs ai-supers` |
| File storage | Files can be stored and read; free disk (warns below 1 GB) | Free up or add disk |
| Live push | A real WebSocket is opened and a test message arrives at once | If you put your own reverse proxy in front, it must forward WebSockets (see "Already running Nginx") |
| Activation | Activated or not, last verification, account center reachable | Not activated: activate on the home page; unreachable: the server must reach `https://ai.aisupers.app` (outbound 443) |
| Scheduled jobs | The every-minute / every-10-minutes jobs run | Restart the container |
| Version / address | App version, Node version, public address | No address: start with `-e DOMAIN=…` |

Right after install, before activation, "Activation" is amber (a reminder); it turns green once activated.

## Day to day

| Task | Command |
|---|---|
| Logs | `docker logs -f ai-supers` |
| Restart (data is kept) | `docker restart ai-supers` |
| Stop / start | `docker stop ai-supers` / `docker start ai-supers` |
| Invite a colleague | In the app: "Invite a coworker" (Members) with their email → send them the invitation link; they sign in with that email's AI Supers account (the server does not send the email for you) |
| Update | **Automatic updates are on by default**: every time the official app ships a new version, the open-source edition ships the same version number the same day; your server checks every night (`DAILY_AT`, default 03:17) and installs it by itself — a restore point is made first, and a new version that fails its self-check rolls back by itself. The switch is in the app at "Settings → General → About → Check for updates" (or open `https://chat.example.com/oss/updates`); only the owner can turn it off / on, and "Check for updates" / "Update now" on the same page install right away. By hand (if you installed with the Docker image): `docker pull ghcr.io/aisupers/ai-supers-server:latest`, then `docker rm -f ai-supers` and run the same `docker run` again (same `-v ai-supers-data:/data`, data untouched) |

## One-machine install: workspace + connector + daily backup (one command)

To also put this server's AIs into the workspace and back it up every day, run this instead of the three steps above (Linux, as root; installs Docker, uses ports 80 / 443):

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

It tells you how many AIs this machine can run at once → asks for the domain → downloads and checks signatures, builds the images locally → starts three services in `/opt/aisupers` (workspace / connector / backup service) → gives you the setup code to activate → shows a QR code in the terminal to connect this machine from the App. The connector talks to the workspace inside the machine; nothing goes out.

- Backups: every day at 03:00 into `/var/backups/aisupers`, newest 7 kept; **never** containing the connector's device key, the AI programs' logins or the AIs' member keys. App → Settings → General → About → My server shows the three services, backs up now (owner and project managers), downloads and restores (owner only).
- A copy in your own cloud storage (S3 / Cloudflare R2 / Aliyun OSS): edit `/opt/aisupers/backup.env`, then `cd /opt/aisupers && docker compose up -d keeper`.
- If the workspace stops answering: the backup service checks every 30 s, restarts it after 3 misses in a row and says so in the workspace's main group.

## Don't run the AIs on the server itself

**The rule: AIs use your server only through MCP (the tools the workspace gives them). They never get to the server's program or database.**

The AIs the connector starts (Claude Code / Codex) run as the same system user as the connector, with the same permissions. If you install the connector directly on the machine that runs the workspace — as root, as a user who can use Docker (in the docker group), or as a user with passwordless sudo — the AIs can read and write the workspace's data volume, enter its container and change the program. One wrong sentence, or a bad instruction hidden in a web page, and data gets damaged or deleted.

So the current connector and the one-line installer **refuse by default** in these cases, and print why and what to do instead:

| Case | Why it's refused |
|---|---|
| Installing / running as root | root can change everything on the machine |
| This user can use Docker (docker group, or read/write access to docker.sock) | Docker access is the same as root: it can enter the workspace container and mount its volume |
| This user is in the lxd / incus group; or Docker points elsewhere (`DOCKER_HOST=tcp://` / `ssh://`, a non-default docker context) and answers | also the same as root, or control of another machine's Docker |
| This user can sudo without a password | one sudo away from root |
| The open-source workspace runs on this machine (or `/opt/aisupers` / the `ai-supers-data` volume is here) | the AIs and the server share a machine; sooner or later they touch it |

**Do one of these instead:**

1. **You want AIs on the server**: use the one-machine install above (`--all`). The connector gets its own container, runs as a normal user with no Docker and no sudo, reaches only the workspace's API, and can't touch the program or the data. The backup service (keeper) is a separate container the AIs can't get into.
2. **Install the connector on another computer**: your own Mac / Windows, or another server — recommended; the AIs use your everyday computer and logins.
3. **No workspace on this machine, the user just has too much power**: create a normal user (not root, not in the docker / lxd group, no passwordless sudo) and install as that user:

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

The one-machine install (`--all`) itself still runs as root: root only installs Docker and starts the three services; the AIs run as a normal user inside the connector container.

How to organise several AIs and hand out work: see the [AI management framework](AI管理框架.en.md) (a suggestion, not a rule).

## Where the data is, and backups

Everything lives in the volume `ai-supers-data` (`/data` in the container):

| Path | What |
|---|---|
| `control.db` | Main database (accounts, workspace registry, activation) |
| `do/BoardWorkspaceDO/*.sqlite` | **One database per workspace** (messages, groups, members, to-dos…) |
| `storage/` | Uploaded images and files |
| `secrets.json` | This server's own keys (made on first start). **Keep it private**; if it is lost everyone signs in again |
| `setup-code` | The setup code (for activation, made on first start) |
| `caddy/` | https certificate |
| `backups/` | Restore points made before automatic updates |

Full backup (stopping briefly is safest):

```bash
docker stop ai-supers
docker run --rm -v ai-supers-data:/data -v "$PWD":/backup busybox tar czf /backup/ai-supers-$(date +%F).tgz -C /data .
docker start ai-supers
```

Restore: stop the container → unpack the archive back into the volume (`tar xzf … -C /data`) → start the container.

## No domain, just an IP

Use `PUBLIC_IP` instead (it can also be set together with `DOMAIN`, then both the IP and the domain work):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e PUBLIC_IP=203.0.113.10 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

On first start a self-signed certificate is made for that IP (10 years, kept in the data volume at `/data/tls`, reused on every start so its fingerprint never changes); the `[https]` line in `docker logs ai-supers` shows its fingerprint.
A browser opening `https://203.0.113.10` warns that the certificate isn't trusted: check the fingerprint and continue. For the connector: `aisupers-connector pair --platform https://203.0.113.10 --insecure`, and type yes when the fingerprint it shows matches the log line.
Changing the IP makes a new certificate (new fingerprint: pair the connector again with `--insecure`). To replace the certificate on purpose (e.g. the key may have leaked): `docker exec ai-supers rm -rf /data/tls && docker restart ai-supers`; the log shows the new fingerprint, then on every connector `aisupers-connector pair --again --platform https://<IP> --insecure` and check it again.

## Already running Nginx / your own https

Skip the built-in https: leave `DOMAIN` unset, publish 8080 on localhost only, and tell it the public address:

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -e BOARD_HOST=chat.example.com -e TRUST_PROXY=1 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

Nginx must forward WebSockets (otherwise live push cannot connect and messages wait for polling):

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

Turn on `TRUST_PROXY=1` only when your proxy really is in front (it makes the app trust the visitor IP the proxy passes on); don't expose 8080 to the internet.
With `DOMAIN` / `PUBLIC_IP` set, the app listens only on 127.0.0.1:8080 inside the container and trusts the visitor IP only from the built-in https layer, so don't add `-p 8080:8080` to that kind of install (it would not connect anyway).

## Settings (`-e NAME=value`)

| Name | Default | Meaning |
|---|---|---|
| `DOMAIN` | empty | Public domain; when set, an https certificate is obtained automatically and the app answers only on this domain |
| `ACME_EMAIL` | empty | Email for the certificate (Let's Encrypt writes if a renewal keeps failing) |
| `PUBLIC_IP` | empty | This server's IP; when set, https is served on it with a self-signed certificate (10 years, kept in /data/tls) |
| `BOARD_HOST` | = `DOMAIN` (= `PUBLIC_IP` without a domain) | Public address (set this when you do https yourself) |
| `TRUST_PROXY` | 1 when `DOMAIN` or `PUBLIC_IP` is set | Whether to trust the visitor IP passed on by the proxy in front |
| `MAX_UPLOAD_MB` | 200 | Largest request in MB |
| `TZ` | UTC | Time zone, e.g. `Europe/Berlin` |
| `DAILY_AT` | 03:17 | When to check for updates each day (automatic updates) |

## Common problems

- **Certificate error / the domain does not open**: the domain does not point to this server yet, or port 80 is closed / used by another program (see the `[https]` lines in `docker logs ai-supers`).
- **Activation page says "Could not reach the account center"**: the server cannot reach `https://ai.aisupers.app`; check outbound network / proxy.
- **Activation page says need_https**: activation does not work from `http://IP:8080`; use the https domain.
- **"This server already has an owner"**: only the account that activated first is the owner; someone else clicking Activate does not change that.
- **Someone else activated it** (the setup code leaked): if you have no data yet, the simplest fix is to remove the volume and install again — `docker rm -f ai-supers && docker volume rm ai-supers-data`, then step 2 again (a new setup code is made).
- **Activation page says "Wrong setup code"**: copy the whole string from `docker logs ai-supers 2>&1 | grep "setup code"` (case-sensitive, no spaces).
- **Not verified online for 7 days**: the app locks, all data is kept; once online again the owner opens the site and verifies again.
- **Built-in AI model**: Cloudflare Workers AI from the official cloud is not available on a self-hosted server; AI members use the AI key you add.
- **"Docs"**: the self-hosted edition has no "Docs" feature yet (there is no such app in the console); files (Markdown and HTML files included) sent as attachments in chat upload and download normally. This is not a red item in the self-check.
