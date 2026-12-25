# AI Supers App open-source edition · Install on your own server

> 中文：[安装-Docker.md](安装-Docker.md)

One command installs it, in about 10 minutes. The open-source edition is free and public. Then open your address, activate with an AI Supers account, and you are the owner of this server.

## What you need

| Item | Requirement |
|---|---|
| Server | A Linux server, Ubuntu 22.04 / 24.04 or Debian 12 recommended, 2 CPU, 2 GB RAM and 20 GB of disk or more; add disk later as your files grow. **Linux servers only**: the server cannot be installed on Windows / Mac |
| Ports | Open **80 and 443** in the server firewall / cloud security group |
| Domain (optional) | A subdomain such as `chat.example.com` with an **A record pointing to the server's IP**. No domain? Use the server's IP |
| Account | An AI Supers account (for activation; members later sign in with their own accounts) |

On Ubuntu / Debian you don't need to install Docker first; it is installed for you. On other Linux systems, install Docker yourself first.

> Servers in mainland China: the domain must have an ICP filing before ports 80 / 443 can be used publicly.
>
> ⚠️ **Servers in mainland China cannot reach overseas AI**: OpenAI / Claude / Gemini APIs are not reachable from mainland China, so AI members will never connect. If you want overseas AI, put the server outside mainland China (Hong Kong, Singapore, Japan, US, …); a mainland server only makes sense with domestic AI providers (such as Qwen, DeepSeek, Kimi). Activation and auto-update also need `https://ai.aisupers.app`, which may be slow or blocked from mainland China.

## Install (two steps)

**1. Run this line on the server as root**

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

It asks for your domain; **no domain? just press Enter** and it uses the server's IP. Then it does all of this by itself:

- Installs Docker (if missing)
- Downloads the open-source edition and **checks its signature**, and stops if it doesn't match
- Starts three services in `/opt/aisupers`: the workspace, the connector (lets the AIs on this machine into the workspace) and the daily backup
- Gets an https certificate, usually within a minute
- Finally gives you an activation link, then shows a QR code to connect this machine

**2. Activate**

Open the activation link on the screen, sign in with your AI Supers account and agree. **Whoever agrees becomes the owner**, and lands straight in your workspace.

If the page asks for a setup code, it is on the screen too. If you closed the screen, run this line to see it again (only someone who can sign in to this server can see it, so nobody else can activate before you):

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml logs platform 2>&1 | grep "setup code"
```

## Check the install

Run this on the server. Before activation the "Activation" line shows `!`; every other line should have a ✓:

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml exec platform node oss-runtime/selfcheck-cli.mjs
```

You can also open `https://<your-address>/__selfcheck` in a browser: the owner, when signed in, sees every line; others only see "Server OK / has a problem".

| Item | What it checks | If something is wrong |
|---|---|---|
| Database | Main database readable / writable, tables in place | The page says how to fix it; last resort: restore from a backup |
| Workspace databases | One file per workspace; create + read works | Check the logs (see "Day to day" below) |
| File storage | Files can be stored and read; free disk (warns below 1 GB) | Free up or add disk |
| Live push | A real message is sent and arrives at once | Restart the workspace |
| Activation | Activated or not, account center reachable | Not activated: open your address and activate; unreachable: the server must reach `https://ai.aisupers.app` (outbound 443) |
| Scheduled jobs | The every-minute / every-10-minutes jobs run | Restart the workspace |
| Version / address | App version, public address | Wrong address: run the install line again |

## Day to day

| Task | How |
|---|---|
| Logs | `sudo docker compose -f /opt/aisupers/docker-compose.yml logs -f platform` |
| Restart the workspace (data is kept) | `sudo docker compose -f /opt/aisupers/docker-compose.yml restart platform` |
| Stop / start all services | `sudo docker compose -f /opt/aisupers/docker-compose.yml stop` / `sudo docker compose -f /opt/aisupers/docker-compose.yml start` |
| Invite a colleague | In the app, use "Invite a coworker" (Members page), enter their email and send them the invitation link; they sign in with that email's AI Supers account (the server does not send the email for you) |
| Update | **Automatic updates are on by default**: every night the server checks and installs by itself, makes a backup first, and rolls back by itself if the new version fails its self-check. To install right now: in the app, "Settings → General → About → Check for updates", then click "Update now". Only the owner can turn it off or on |

If the workspace stops working, the backup service restarts it automatically: it checks every 30 seconds, restarts after 3 misses in a row, and says so in the main group.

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

1. **You want AIs on the server**: use the line above (`--all`). The connector gets its own container, runs as a normal user with no Docker and no sudo, reaches only the workspace's API, and can't touch the program or the data. The backup service (keeper) is a separate container the AIs can't get into.
2. **Install the connector on another computer**: your own Mac / Windows, or another server — recommended; the AIs use your everyday computer and logins.
3. **No workspace on this machine, the user just has too much power**: create a normal user (not root, not in the docker / lxd group, no passwordless sudo) and install as that user:

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

The line above (`--all`) itself still runs as root, and this rule does not affect it: root only installs Docker and starts the three services; the AIs run as a normal user inside the connector container.

How to organise several AIs and hand out work: see the [AI management framework](AI管理框架.en.md) (a suggestion, not a rule).

## Backup and restore

**Automatic**: every day at 3:00 a copy is saved to `/var/backups/aisupers`, and the newest 7 are kept. It does **not** contain the connector's device key, the AI programs' logins or the AIs' member keys.

**In the app**: "Settings → General → About → My servers" lets you back up now (owner and project managers), download, and restore from a backup (owner only).

**Keep another copy in your own cloud storage** (S3 / Cloudflare R2 / Aliyun OSS): edit `/opt/aisupers/backup.env`, then run:

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml up -d keeper
```

## Moving to a new server

1. Old server: click "Back up now" in the app, then download the backup to your own computer
2. New server: run the install line and activate with the same AI Supers account
3. Put that backup, with its original name, into `/var/backups/aisupers` on the new server, then pick it under "My servers" in the new server's app and click restore
4. If you have a domain, change the A record to the new server's IP
5. Connect the connector and AIs again on the new server; the backup does not carry their keys

## No domain, just an IP

Just press Enter during the install.

- **Public IP**: a real certificate is obtained and renewed automatically; no browser warning, and phones connect directly. Ports 80 and 443 must be reachable from the internet
- **LAN IP, or no certificate could be obtained**: a self-signed certificate is used instead. The browser warns that it isn't trusted; check the fingerprint and continue. The fingerprint is on the `[https]` line in the logs. For the connector, use `aisupers-connector pair --platform https://<IP> --insecure`, and type yes if the fingerprint it shows matches the one in the logs

When you get a domain later: point its A record here first, then run the install line again and enter the domain. Your data stays as it is.

## Common problems

- **The address does not open / certificate error**: the domain does not point to this server yet, or port 80 is closed or used by another program. See the `[https]` lines in the logs.
- **Activation page says "Could not reach the account center"**: the server cannot reach `https://ai.aisupers.app`; check the outbound network.
- **Activation page says need_https**: open it with an address that starts with https.
- **"This server already has an owner"**: only the account that activated first is the owner; someone else clicking Activate does not change that.
- **Activation page says "Wrong setup code"**: run the command under "Activate" above again, and copy the whole string (case-sensitive, no spaces).
- **Not verified online for more than 7 days**: the app locks, all data is kept; once online again the owner opens the site and verifies again.
- **Whose AI quota is used**: your own Claude Code, Codex or AI key; the server comes with no AI quota.
- **"Documents"**: the self-hosted edition has no "Documents" feature yet; files (Markdown and HTML included) sent as attachments in chat upload and download normally.
