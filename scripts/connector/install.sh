#!/bin/sh
set -eu

PUB_PEM='__CONNECTOR_PUB_PEM__'
BASE="${AISUPERS_CONNECT_BASE:-https://ai.aisupers.app/connect}"   # 文件在工作台 R2；对外命令写 aisupers.app/connect/install.sh
MIRROR="${AISUPERS_CONNECT_MIRROR:-https://dl-cn.dlxai.ai/connect}"
OVERRIDE="${AISUPERS_CONNECT_BASE:-}${AISUPERS_CONNECT_MIRROR:-}"

say() { printf '%s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }
case "$PUB_PEM" in *BEGIN*) ;; *) die "这份安装脚本没有盖发版公钥，不能用。请从 https://aisupers.app/connect/install.sh 重新下载。" ;; esac

case "$(uname -s)" in Darwin) OS=darwin ;; Linux) OS=linux ;; *) die "不认识这个系统：$(uname -s)（只支持 Mac / Linux；Windows 用 install.ps1）" ;; esac
case "$(uname -m)" in x86_64|amd64) ARCH=x64 ;; arm64|aarch64) ARCH=arm64 ;; *) die "不认识这个 CPU 架构：$(uname -m)（只支持 x64 / arm64）" ;; esac
KEY="$OS-$ARCH"
ALL=""; for a in "$@"; do [ "$a" = "--all" ] && ALL=1; done

if command -v curl >/dev/null 2>&1; then fetch() { curl -fsSL --max-time "${3:-120}" -o "$2" "$1"; }
elif command -v wget >/dev/null 2>&1; then fetch() { wget -q -T "${3:-120}" -O "$2" "$1"; }
else die "要 curl 或 wget 才能下载"; fi
if command -v sha256sum >/dev/null 2>&1; then sha() { sha256sum "$1" | cut -d' ' -f1; }
elif command -v shasum >/dev/null 2>&1; then sha() { shasum -a 256 "$1" | cut -d' ' -f1; }
else sha() { openssl dgst -sha256 "$1" | sed 's/.*= //'; }; fi

OSS_PUB_PEM='-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA3WLSUbU/QfHdVJn4BCQ1N6vH8+i5P3DH5mmuSMIdTX4=
-----END PUBLIC KEY-----'
OSS_BASE="${AISUPERS_OSS_BASE:-https://ai.aisupers.app/oss/releases/pub}"
ALL_DIR="${AISUPERS_ALL_DIR:-/opt/aisupers}"
ask() { if [ -r /dev/tty ]; then printf '%s' "$1" > /dev/tty; read -r REPLY < /dev/tty || REPLY=""; else REPLY=""; fi; }
all_pre() {
  [ "$OS" = linux ] || die "一机全装只支持 Linux 服务器（这台是 ${OS}）"
  [ "$(id -u)" = 0 ] || die "一机全装要装 Docker、开 80 / 443，请用 root 跑：curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all"
  CPUS="$(nproc 2>/dev/null || echo 1)"; MEM_G="$(awk '/MemTotal/ {printf "%d", ($2/1048576)+0.5}' /proc/meminfo 2>/dev/null || echo 0)"
  if [ "$CPUS" -ge 8 ] && [ "$MEM_G" -ge 16 ]; then REC="6–10"; elif [ "$CPUS" -ge 4 ] && [ "$MEM_G" -ge 8 ]; then REC="3–5"; elif [ "$CPUS" -ge 2 ] && [ "$MEM_G" -ge 4 ]; then REC="1–2"; else REC="0（低于 2 核 4G，只够跑工作台，AI 建议放别的电脑）"; fi
  say "· 这台机器：$CPUS 核 / ${MEM_G}G 内存 → 建议同时跑的 AI：$REC 个（1–2 个 2 核 4G · 3–5 个 4 核 8G · 6–10 个 8 核 16G）"
  DOMAIN="${AISUPERS_DOMAIN:-}"
  [ -n "$DOMAIN" ] || { ask "工作台用的域名（A 记录已指向这台服务器，例如 chat.example.com）："; DOMAIN="$REPLY"; }
  DOMAIN="$(printf '%s' "$DOMAIN" | tr 'A-Z' 'a-z' | sed 's#^https\{0,1\}://##; s#/.*##')"
  printf '%s' "$DOMAIN" | grep -Eq '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$' || die "域名不对：「${DOMAIN}」（要像 chat.example.com，证书要靠它申请）"
  ACME_EMAIL="${AISUPERS_ACME_EMAIL:-}"
  if [ "${AISUPERS_YES:-}" != 1 ]; then ask "开始装？会装 Docker、占用 80 / 443 端口 [Y/n] "; case "$REPLY" in n*|N*) die "没装，退出" ;; esac; fi
  if ! command -v docker >/dev/null 2>&1; then
    say "· 装 Docker（官方脚本 get.docker.com）…"
    fetch https://get.docker.com "$TMP/get-docker.sh" 120 || die "下载 Docker 安装脚本失败"
    sh "$TMP/get-docker.sh" >/dev/null || die "Docker 没装成，手动装好再跑：https://docs.docker.com/engine/install/"
  fi
  command -v systemctl >/dev/null 2>&1 && systemctl enable --now docker >/dev/null 2>&1 || true   # 机器重启后 Docker 自己起，三个服务跟着起
  docker compose version >/dev/null 2>&1 || die "这台的 Docker 没有 compose 插件（docker compose），装好再跑"
}
edverify() {
  tr '_-' '/+' < "$3" | tr -d '\n' > "$3.b64"; while [ $(( $(wc -c < "$3.b64") % 4 )) -ne 0 ]; do printf '=' >> "$3.b64"; done
  if openssl genpkey -algorithm ed25519 -out "$TMP/probe2.pem" >/dev/null 2>&1; then
    openssl base64 -d -A -in "$3.b64" -out "$3.bin" && openssl pkeyutl -verify -pubin -inkey "$1" -rawin -in "$2" -sigfile "$3.bin" >/dev/null 2>&1; return
  fi
  JS='const c=require("crypto"),f=require("fs"),[,p,m,s]=process.argv;process.exit(c.verify(null,f.readFileSync(m),c.createPublicKey(f.readFileSync(p)),Buffer.from(f.readFileSync(s,"utf8").trim(),"base64"))?0:1)'
  if command -v node >/dev/null 2>&1; then node -e "$JS" "$1" "$2" "$3.b64"; return; fi
  d="$(dirname "$2")"; docker run --rm -v "$d:/w:ro" -v "$(dirname "$1"):/k:ro" -v "$(dirname "$3"):/s:ro" node:24-slim node -e "$JS" "/k/$(basename "$1")" "/w/$(basename "$2")" "/s/$(basename "$3").b64"
}
all_install() {
  case "$FILE" in *.tgz|*.tar.gz) die "这一版没有 $KEY 的单文件连接器，一机全装用不了" ;; esac
  mkdir -p "$ALL_DIR/build/connector" "$ALL_DIR/build/server" "${BACKUP_DIR:-/var/backups/aisupers}"; chmod 700 "$ALL_DIR" "${BACKUP_DIR:-/var/backups/aisupers}"
  cp "$TMP/$FILE" "$ALL_DIR/build/connector/aisupers-connector"; chmod 755 "$ALL_DIR/build/connector/aisupers-connector"
  cat > "$ALL_DIR/build/connector/Dockerfile" <<'DOCKERFILE'
FROM node:24-bookworm-slim
COPY aisupers-connector /usr/local/bin/aisupers-connector
RUN mkdir -p /data && chown node:node /data
USER node
ENV AISUPERS_CONNECTOR_HOME=/data AISUPERS_STAY_UP=1 NPM_CONFIG_PREFIX=/data/npm PATH=/data/npm/bin:$PATH
VOLUME /data
ENTRYPOINT ["aisupers-connector"]
CMD ["run"]
DOCKERFILE
  say "· 构建连接器镜像…"
  docker build -q -t aisupers/connector:local "$ALL_DIR/build/connector" >/dev/null || die "连接器镜像没构建成"
  say "· 下载开源版工作台…"
  fetch "$OSS_BASE/latest/manifest.json" "$TMP/oss-manifest.json" 30 || die "拿不到开源版发行清单：$OSS_BASE/latest/manifest.json"
  OVER="$(sed -n 's/.*"version": *"\([0-9][0-9.]*\)".*/\1/p' "$TMP/oss-manifest.json" | head -1)"
  [ -n "$OVER" ] || die "开源版发行清单看不懂"
  fetch "$OSS_BASE/v$OVER/oss-$OVER.tar.gz" "$TMP/oss.tar.gz" 600 || die "开源版发行包下载失败"
  fetch "$OSS_BASE/v$OVER/oss-$OVER.tar.gz.sig" "$TMP/oss.sig" 30 || die "开源版发行包的签名下载失败"
  printf '%s\n' "$OSS_PUB_PEM" > "$TMP/oss-pub.pem"
  edverify "$TMP/oss-pub.pem" "$TMP/oss.tar.gz" "$TMP/oss.sig" || die "开源版发行包的签名不对（可能被篡改），已停"
  rm -rf "$ALL_DIR/build/server"; mkdir -p "$ALL_DIR/build/server"; tar -xzf "$TMP/oss.tar.gz" -C "$ALL_DIR/build/server"
  say "· 开源版 v$OVER 签名对上了，构建工作台镜像（几分钟）…"
  docker build -q -f "$ALL_DIR/build/server/oss-runtime/Dockerfile" -t aisupers/server:local "$ALL_DIR/build/server" >/dev/null || die "工作台镜像没构建成"
  write_compose > "$ALL_DIR/docker-compose.yml"
  { printf 'DOMAIN=%s\n' "$DOMAIN"; [ -n "$ACME_EMAIL" ] && printf 'ACME_EMAIL=%s\n' "$ACME_EMAIL"; printf 'TZ=%s\n' "${TZ:-UTC}"; } > "$ALL_DIR/.env"
  [ -f "$ALL_DIR/backup.env" ] || write_backup_env > "$ALL_DIR/backup.env"
  chmod 600 "$ALL_DIR/.env" "$ALL_DIR/backup.env"
  cd "$ALL_DIR" && docker compose up -d >/dev/null || die "三个服务没起来：cd $ALL_DIR && docker compose logs"
  say "· 等工作台起来（申请 https 证书，一般 1 分钟）…"
  i=0; until [ "$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q platform)" 2>/dev/null)" = healthy ]; do i=$((i+1)); [ $i -gt 60 ] && die "工作台 3 分钟没起来：cd $ALL_DIR && docker compose logs platform"; sleep 3; done
  CODE="$(docker compose logs platform 2>&1 | sed -n 's/.*装机码 \/ setup code: \([A-Za-z0-9_-]*\).*/\1/p' | tail -1)"
  say ""
  say "✓ 三个服务都起来了（工作台 / 连接器 / 每天 3:00 备份到 ${BACKUP_DIR:-/var/backups/aisupers}，留 7 份）"
  if [ -n "$CODE" ]; then
    say "  ① 激活：浏览器打开 https://$DOMAIN → 填装机码 $CODE → 用 AI 超级 App 账号登录、同意（你就是站长）"
    ask "  激活好了按回车继续配对连接器…"
  fi
  say "  ② 配对：用 AI 超级 App 登录 https://${DOMAIN}，扫下面的二维码（或「我的电脑 → 添加电脑」输 8 位码）点允许"
  docker compose exec connector aisupers-connector pair --platform http://platform.internal:8080 --name "$(hostname)" < /dev/tty || die "配对没完成；以后跑：cd $ALL_DIR && docker compose exec connector aisupers-connector pair --platform http://platform.internal:8080"
  say "✓ 连上了。装 AI 程序：App「我的电脑 → 装工具」，或 cd $ALL_DIR && docker compose exec connector aisupers-connector tools install claude-code，再 docker compose exec -it connector claude 登录一次"
  say "  之后在群里 @ 这台机器上的 AI 就会回话；App「设置 → 关于 → 我的服务器」看三个服务、立即备份、下载 / 恢复备份"
  say "  自己的云存储（S3 / R2 / 阿里云 OSS）：编辑 $ALL_DIR/backup.env 后 cd $ALL_DIR && docker compose up -d keeper"
}
write_compose() { cat <<'COMPOSE'
name: aisupers
services:
  platform:
    image: ${PLATFORM_IMAGE:-aisupers/server:local}
    restart: unless-stopped
    ports: ["80:80", "443:443"]
    environment:
      DOMAIN: ${DOMAIN:?put DOMAIN=your.domain in .env}
      ACME_EMAIL: ${ACME_EMAIL:-}
      LISTEN_HOST: 0.0.0.0
      BOARD_ALT_HOSTS: platform.internal
      OSS_KEEPER_URL: http://keeper.internal:8090
    volumes:
      - platform-data:/data
    networks:
      default:
        aliases: [platform.internal]

  connector:
    image: ${CONNECTOR_IMAGE:-aisupers/connector:local}
    restart: unless-stopped
    depends_on: [platform]
    environment:
      AISUPERS_PUBLIC_URL: https://${DOMAIN}
      HOME: /data/home
    volumes:
      - connector-data:/data
    healthcheck:
      test: ["CMD-SHELL", "aisupers-connector status >/dev/null 2>&1"]
      interval: 60s
      timeout: 15s
      start_period: 60s

  keeper:
    image: ${CONNECTOR_IMAGE:-aisupers/connector:local}
    command: ["keeper"]
    user: "0:0"
    restart: unless-stopped
    depends_on: [platform]
    env_file: [backup.env]
    environment:
      TZ: ${TZ:-UTC}
      AISUPERS_CONNECTOR_HOME: /tmp/keeper
      KEEPER_PLATFORM_URL: http://platform.internal:8080
    volumes:
      - platform-data:/platform-data
      - connector-data:/connector-data:ro
      - ${BACKUP_DIR:-/var/backups/aisupers}:/backups
      - /var/run/docker.sock:/var/run/docker.sock
    networks:
      default:
        aliases: [keeper.internal]

volumes:
  platform-data:
  connector-data:
COMPOSE
}
write_backup_env() { cat <<'BACKUPENV'
BACKUP_AT=03:00
BACKUP_KEEP=7
BACKUP_S3_ENDPOINT=
BACKUP_S3_REGION=auto
BACKUP_S3_BUCKET=
BACKUP_S3_KEY=
BACKUP_S3_SECRET=
BACKUP_S3_PREFIX=aisupers/
BACKUPENV
}

native_pre() {
  WHY=""; SRV=""
  [ "$(id -u)" = 0 ] && WHY="$WHY
  · 你在用 root（最高权限）安装 / root is installing"
  D=""
  if [ "$OS" = linux ]; then
    for s in /var/run/docker.sock /run/docker.sock /run/podman/podman.sock "${XDG_RUNTIME_DIR:-/nonexistent}/docker.sock"; do [ -S "$s" ] && [ -r "$s" ] && [ -w "$s" ] && D=1; done
    id -Gn 2>/dev/null | tr ' ' '\n' | grep -qx docker && D=1
    id -Gn 2>/dev/null | tr ' ' '\n' | grep -Eqx 'lxd|incus|incus-admin' && WHY="$WHY
  · 这个用户在 lxd / incus 组（等于最高权限）/ this user is in the lxd / incus group (same as root)"
    cat /proc/[0-9]*/cmdline 2>/dev/null | tr '\000' ' ' | grep -q 'oss-runtime/[s]upervisor.mjs' && SRV=1
  fi
  RD=""; case "${DOCKER_HOST:-}" in tcp://*|ssh://*) RD=1 ;; esac
  if [ -z "$RD" ] && [ "$OS" = linux ] && command -v docker >/dev/null 2>&1; then CTX="${DOCKER_CONTEXT:-$(docker context show 2>/dev/null || true)}"; [ -n "$CTX" ] && [ "$CTX" != default ] && RD=1; fi
  [ -n "$RD" ] && command -v docker >/dev/null 2>&1 && docker info --format '{{.ID}}' >/dev/null 2>&1 && D=1
  [ -n "$D" ] && WHY="$WHY
  · 这个用户能用 Docker（等于最高权限）/ this user can use Docker (same as root)"
  if command -v sudo >/dev/null 2>&1 && sudo -n -k true >/dev/null 2>&1 < /dev/null; then WHY="$WHY
  · 这个用户不用密码就能 sudo / this user can sudo without a password"; fi
  for f in /opt/aisupers/docker-compose.yml /var/lib/docker/volumes/ai-supers-data /var/lib/docker/volumes/aisupers_platform-data; do [ -e "$f" ] && SRV=1; done
  command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}} {{.Image}}' 2>/dev/null | grep -Eqi '(^|[[:space:]/_-])(ai-supers|aisupers[-_]platform|aisupers/server)' && SRV=1
  [ -n "$SRV" ] && WHY="$WHY
  · 这台机器上就跑着 AI 超级 App 开源版服务器 / the AI Supers open-source server runs on this machine"
  [ -z "$WHY" ] && return 0
  if [ "${AISUPERS_ALLOW_UNSAFE_HOST:-}" = 1 ]; then say "⚠ AISUPERS_ALLOW_UNSAFE_HOST=1：照装（只给测试机用，不建议）——这里的 AI 能改服务器的程序和数据库：$WHY"; return 0; fi
  ALT3="
  ③ 在这台机器上新建一个普通用户（不是 root、不在 docker / lxd 组、不能免密 sudo），用它装：sudo adduser aiworker，然后 su - aiworker 再跑这行命令
     create a normal user (not root, not in the docker group, no passwordless sudo) and install as that user"
  [ -n "$SRV" ] && ALT3=""
  die "为了安全，不在这台机器上用这个身份装连接器 / For safety, the connector won't be installed here as this user:$WHY
  连接器启动的 AI（Claude Code / Codex）和连接器权限一样；这种情况下 AI 能直接改工作台服务器的程序和数据库，我们只让 AI 通过 MCP 用服务器。
  The AIs the connector starts get its permissions; here they could change the server's program and database — AIs may only use the server through MCP.
  换一种装法 / install it another way:
  ① 服务器上一机全装（连接器在自己的容器里）/ all-in-one install, the connector in its own container:
     curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
  ② 把连接器装到另一台电脑 / install the connector on another computer${ALT3}
  说明 / docs: https://aisupers.app/connect"
}

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT INT TERM
[ -n "$ALL" ] && all_pre
[ -z "$ALL" ] && native_pre

if [ -n "${AISUPERS_CONNECTOR_HOME:-}" ]; then HOME_DIR="$AISUPERS_CONNECTOR_HOME"
elif [ "$OS" = darwin ]; then HOME_DIR="$HOME/Library/Application Support/AIsupers/connector"
else HOME_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/aisupers/connector"; fi

NODE_PIN_VERSION="22.24.0"   # Node 22 LTS（Jod），2026-12-07 官方发布；和 install.ps1 的 $PinnedNodeVersion 一样；核对源 https://nodejs.org/dist/v22.24.0/SHASUMS256.txt
node_sha_for() {   # $1=${KEY}（os-arch，如 linux-x64 / darwin-arm64），echo 对应 node-v${NODE_PIN_VERSION}-$1.tar.gz 的官方 sha256；没收录就空着
  case "$1" in
    linux-x64)    echo 041b90ba23e6cdf953295aa9eb437e4eba1e161eb492d52b63c1860ae428a463 ;;
    linux-arm64)  echo c43161714546e5d65752727747aa2cec49248b03429bc26d406a8c1b097cee85 ;;
    darwin-x64)   echo c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741 ;;
    darwin-arm64) echo 3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b ;;
  esac
}
NODE_DIR="$HOME_DIR/node"
node_ver_ok() {   # $1=node 可执行文件（路径或命令名），≥22 真、否则假
  command -v "$1" >/dev/null 2>&1 || return 1
  v="$("$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null)" || return 1
  case "$v" in ''|*[!0-9]*) return 1 ;; esac
  [ "$v" -ge 22 ]
}
ensure_node() {   # 成功时把能用的 node 绝对路径写进 ${NODE_BIN}；${KEY}（见上面 1. 系统/架构）没收录对应 sha256 就原样返回失败交调用方处理
  [ -x "$NODE_DIR/bin/node" ] && node_ver_ok "$NODE_DIR/bin/node" && { NODE_BIN="$NODE_DIR/bin/node"; return 0; }
  node_ver_ok node && { NODE_BIN="$(command -v node)"; return 0; }
  NWANT="$(node_sha_for "$KEY")"
  [ -n "$NWANT" ] || return 1
  NFILE="node-v${NODE_PIN_VERSION}-${KEY}.tar.gz"
  say "· 这台机器没有 node 22 以上，装一份 Node v${NODE_PIN_VERSION} 到连接器自己的目录（不碰系统 node、不要 sudo；sha256 写死在这份脚本里，核不过不装）…"
  fetch "https://nodejs.org/dist/v${NODE_PIN_VERSION}/${NFILE}" "$TMP/$NFILE" 300 || die "下载 Node 失败：https://nodejs.org/dist/v${NODE_PIN_VERSION}/${NFILE}"
  NGOT="$(sha "$TMP/$NFILE")"
  [ "$NGOT" = "$NWANT" ] || die "下载的 Node 包指纹不对（要 ${NWANT}，拿到 ${NGOT}），已停，什么都没装"
  rm -rf "$NODE_DIR"; mkdir -p "$NODE_DIR"
  tar -xzf "$TMP/$NFILE" -C "$NODE_DIR" --strip-components=1 || die "Node 包解压失败"
  node_ver_ok "$NODE_DIR/bin/node" || die "装好的 Node 跑不起来，或者版本不对"
  NODE_BIN="$NODE_DIR/bin/node"
  say "· Node $("$NODE_BIN" -v) 装到 ${NODE_DIR}（指纹核过，只给连接器自己用，不影响系统的 node）"
}

if fetch "$BASE/latest.json" "$TMP/latest.json" 8 2>/dev/null && fetch "$BASE/latest.json.sig" "$TMP/latest.json.sig" 8 2>/dev/null; then :
elif fetch "$MIRROR/latest.json" "$TMP/latest.json" 20 && fetch "$MIRROR/latest.json.sig" "$TMP/latest.json.sig" 20; then BASE="$MIRROR"; say "· 主站慢，改走国内镜像"
else die "拿不到下载清单（$BASE/latest.json），检查网络后再试"; fi

printf '%s\n' "$PUB_PEM" > "$TMP/pub.pem"
VERIFIED=""
if openssl genpkey -algorithm ed25519 -out "$TMP/probe.pem" >/dev/null 2>&1; then
  base64 -d < "$TMP/latest.json.sig" > "$TMP/sig.bin" 2>/dev/null || openssl base64 -d -A -in "$TMP/latest.json.sig" -out "$TMP/sig.bin"
  openssl pkeyutl -verify -pubin -inkey "$TMP/pub.pem" -rawin -in "$TMP/latest.json" -sigfile "$TMP/sig.bin" >/dev/null 2>&1 || die "下载清单的签名不对（可能被篡改），已停，什么都没装"
  VERIFIED=openssl
elif command -v node >/dev/null 2>&1; then
  node -e 'const c=require("crypto"),f=require("fs"),[,p,m,s]=process.argv;process.exit(c.verify(null,f.readFileSync(m),c.createPublicKey(f.readFileSync(p)),Buffer.from(f.readFileSync(s,"utf8").trim(),"base64"))?0:1)' "$TMP/pub.pem" "$TMP/latest.json" "$TMP/latest.json.sig" || die "下载清单的签名不对（可能被篡改），已停，什么都没装"
  VERIFIED=node
else die "这台机器没有能验 Ed25519 签名的工具（openssl 1.1.1 以上或 node 22 以上），为了安全不装。装好其中一个再跑这行命令。"; fi

field() { sed -n "/\"$KEY\": {/,/}/p" "$TMP/latest.json" | sed -n "s/.*\"$1\": \"\{0,1\}\([^\",]*\)\"\{0,1\},\{0,1\}\$/\1/p" | head -1; }
VERSION="$(sed -n 's/.*"version": "\([0-9.]*\)".*/\1/p' "$TMP/latest.json" | head -1)"
FILE="$(field file)"; WANT="$(field sha256)"
[ -n "$FILE" ] && [ -n "$WANT" ] || die "这一版还没有 $KEY 的安装包"
if [ "$BASE" = "$MIRROR" ]; then URL="$(field url_cn)"; else URL="$(field url)"; fi
[ -n "$OVERRIDE" ] && URL="$BASE/$VERSION/$FILE"
say "· AIsupers 连接器 v${VERSION}（${KEY}）下载中…"
fetch "$URL" "$TMP/$FILE" || die "下载失败：$URL"
GOT="$(sha "$TMP/$FILE")"
[ "$GOT" = "$WANT" ] || die "下载的文件指纹不对（要 ${WANT}，拿到 ${GOT}），已停，什么都没装"
say "· 签名（${VERIFIED}）和文件指纹都对上了"
[ -n "$ALL" ] && { all_install; exit 0; }

APP="$HOME_DIR/app/$VERSION"; mkdir -p "$APP"
case "$FILE" in
  *.tgz|*.tar.gz)
    ensure_node || die "这一版要 node 22 以上（https://nodejs.org 装好再跑这行命令）"
    tar -xzf "$TMP/$FILE" -C "$APP" --strip-components=1
    RUN="exec \"$NODE_BIN\" \"$HOME_DIR/app/current/bin/aisupers-connector.js\" \"\$@\"" ;;
  *)
    cp "$TMP/$FILE" "$APP/aisupers-connector"; chmod 755 "$APP/aisupers-connector"
    RUN="exec \"$HOME_DIR/app/current/aisupers-connector\" \"\$@\"" ;;
esac
ln -sfn "$APP" "$HOME_DIR/app/current"
if [ "$(id -u)" = 0 ]; then BIN_DIR=/usr/local/bin; else BIN_DIR="$HOME/.local/bin"; fi
mkdir -p "$BIN_DIR"; BIN="$BIN_DIR/aisupers-connector"
printf '#!/bin/sh\n%s\n' "$RUN" > "$BIN"; chmod 755 "$BIN"
say "✓ 装好了：${BIN}（文件在 ${APP}）"
case ":$PATH:" in *":$BIN_DIR:"*) ;; *) say "  提示：$BIN_DIR 不在 PATH 里，以后用完整路径 $BIN" ;; esac
old_copies() {
  seen=""; OLDIFS="$IFS"; IFS=:
  for d in $PATH:${AISUPERS_SCAN_EXTRA-/usr/local/bin:/usr/bin:/opt/homebrew/bin}; do
    [ -n "$d" ] && [ "$d" != "$BIN_DIR" ] || continue
    f="$d/aisupers-connector"; [ -f "$f" ] || continue
    case " $seen " in *" $f "*) continue ;; esac
    grep -q "$HOME_DIR/app/current" "$f" 2>/dev/null && continue   # 就是指向这次装的那份的启动脚本
    seen="$seen $f"; printf '%s\n' "$f"
  done
  IFS="$OLDIFS"
}
old_copies > "$TMP/old-copies"
while IFS= read -r OLD; do
  OV="$("$OLD" --version 2>/dev/null < /dev/null | head -1 || true)"
  FIRST="$(command -v aisupers-connector 2>/dev/null || true)"
  if command -v dpkg >/dev/null 2>&1 && PKG="$(dpkg -S "$OLD" 2>/dev/null < /dev/null | cut -d: -f1 | head -1)" && [ -n "$PKG" ]; then RMCMD="sudo apt-get remove $PKG"
  elif [ -w "$(dirname "$OLD")" ]; then RMCMD="rm -f '$OLD'"
  else RMCMD="sudo rm -f '$OLD'"; fi
  say "⚠ 这台电脑上还有另一份连接器：${OLD}${OV:+（v${OV}）} / another copy of the connector is installed: $OLD"
  [ "$FIRST" = "$OLD" ] && say "  它在 PATH 里排在 $BIN 前面，直接敲 aisupers-connector 跑的是它，不是刚装的 v$VERSION / it comes first on PATH, so typing aisupers-connector runs it, not v$VERSION"
  say "  不用的话删掉 / remove it if you don't use it:  $RMCMD"
  if [ "${AISUPERS_YES:-}" != 1 ] && { : < /dev/tty; } 2>/dev/null; then
    ask "  现在删掉它吗？/ remove it now? [y/N] "
    case "$REPLY" in y*|Y*) sh -c "$RMCMD" < /dev/tty && say "  ✓ 删了 / removed" || say "  没删成，可以以后手动跑上面那行 / not removed — run the line above later" ;; *) say "  没动它 / left as is" ;; esac
  fi
done < "$TMP/old-copies"
[ "${AISUPERS_INSTALL_ONLY:-}" = 1 ] && exit 0

PAIR_ARGS=""; [ -n "${AISUPERS_PLATFORM:-}" ] && PAIR_ARGS="--platform $AISUPERS_PLATFORM"
"$BIN" pair $PAIR_ARGS < /dev/tty || die "配对没完成；以后跑 $BIN pair 再配"
if [ "$(id -u)" = 0 ]; then "$BIN" autostart enable
elif command -v sudo >/dev/null 2>&1 && say "· 装成开机自启的系统服务要一次管理员密码（不给就退回「登录后才起」）" && sudo "$BIN" autostart enable < /dev/tty; then :
else "$BIN" autostart enable --user; fi
say "✓ 连接器已经在跑了。回到 App 的「我的电脑」看它在不在线。"
