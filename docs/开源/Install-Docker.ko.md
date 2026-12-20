# AI Supers App 오픈소스 에디션 · Docker로 직접 서버에 설치하기

> English: [Install-Docker.en.md](Install-Docker.en.md) · 中文：[安装-Docker.md](安装-Docker.md)

명령어 한 줄(또는 `docker run` 한 번)이면 약 10분이면 돼요. 오픈소스 에디션은 무료이고 공개되어 있어요. 설치 후 도메인을 열어서 AI Supers 계정으로 활성화하면, 바로 이 서버의 소유자가 돼요.

## 준비물

| 항목 | 요구사항 |
|---|---|
| 서버 | Linux 서버(Ubuntu / Debian / CentOS…), 2 CPU와 2GB RAM을 권장해요. 디스크는 보관하는 파일에 따라 달라져요(실측: 이미지는 약 550MB이고, 첫 빌드 시 베이스 이미지 node:24-slim도 함께 받아서 약 330MB가 추가돼요. 새 데이터 볼륨은 몇 MB 정도이고, 자동 업데이트마다 새 프로그램 사본을 약 45MB씩 남기고 복원 지점도 몇 MB 생겨요. 그 이후로는 주로 업로드한 파일 양에 따라 늘어나요). **Linux 서버 전용이에요. Windows / Mac에서 직접 가상머신을 구성해 실행하는 방식은 지원하지 않고 권장하지도 않아요.** |
| Docker | 아직 설치되어 있지 않다면: `curl -fsSL https://get.docker.com \| sh` |
| 도메인 | `chat.example.com`처럼 **서버 IP를 가리키는 A 레코드**가 설정된 서브도메인이 필요해요(활성화와 로그인에는 https가 필요하지만, 인증서는 컨테이너가 알아서 발급받아요) |
| 포트 | 서버 방화벽 / 클라우드 보안그룹에서 **80번과 443번 포트**를 열어 주세요(80번은 인증서 발급에 필요해요) |
| 계정 | AI Supers 계정(활성화용; 이후 멤버들은 각자의 계정으로 로그인해요) |

> 중국 본토 서버는 ICP 등록(备案)이 있어야 80 / 443 포트를 공개적으로 사용할 수 있어요.
>
> ⚠️ **중국 본토 서버에서는 해외 AI에 연결할 수 없어요**: OpenAI / Claude / Gemini API는 중국 본토에서 접속할 수 없어서, AI 멤버가 전혀 연결되지 않아요. 해외 AI를 쓰고 싶다면 서버를 중국 본토 밖(홍콩, 싱가포르, 일본, 미국 등)에 두세요. 본토 서버는 중국 내 AI 제공사를 쓸 때만 의미가 있어요. 활성화와 자동 업데이트에도 `https://ai.aisupers.app`에 접속해야 하는데, 중국 본토에서는 느리거나 막힐 수 있어요.

## 설치(세 단계)

오픈소스 에디션은 **공개되어 있어요 — 로그인도, 결제도 필요 없어요**. 두 가지 방법 중 하나를 선택하세요.

**1A. 명령어 한 줄(추천)** — Linux 서버에서 root로 실행하세요(필요하면 Docker를 먼저 설치하고, 도메인을 물어봐요):

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

이 스크립트는 Docker를 설치 → 오픈소스 에디션을 받아서 **서명을 검증**해요(일치하지 않으면 중단돼요) → workspace, connector, 일일 백업 세 가지 서비스를 시작해요 → 활성화용 설정 코드를 보여줘요 → 이 머신을 연결할 QR 코드를 보여줘요. 자세한 내용은 아래 "한 대의 머신에 모두 설치하기"를 참고하세요. 완료되면 3단계 "활성화하기"로 가세요.

**1B. Docker 이미지만 사용** — 이미 Docker를 쓰고 있고 workspace만 필요하다면, 공식 공개 이미지를 사용하세요. **로그인도, 빌드도 필요 없어요**(`chat.example.com`을 본인 도메인으로 바꿔 주세요):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

이 이미지는 `linux/amd64`와 `linux/arm64` 두 가지로 제공되고, Docker가 알맞은 버전을 알아서 골라요. 버전 태그는 공식 App 릴리스와 일치해요(예: `:1.1.830`). `latest`는 항상 최신 릴리스를 가리켜요.

> **중국 본토 서버라면 먼저 Docker 레지스트리 미러를 설정해 주세요**(그렇지 않으면 pull이 멈춰버려요).
> `/etc/docker/daemon.json`에 다음을 추가하세요(Tencent Cloud 서버는 내장된 `https://mirror.ccs.tencentyun.com`을, Alibaba Cloud는 Container Registry → Image Accelerator에 표시된 주소를 사용하세요):
> ```json
> { "registry-mirrors": ["https://mirror.ccs.tencentyun.com"] }
> ```
> 그런 다음 `sudo systemctl restart docker`를 실행하세요. `ghcr.io`도 중국 본토에서는 느릴 수 있으니, pull이 안 되면 중국 본토 밖의 서버를 사용해 주세요.

**2. 첫 시작**

처음 시작할 때 데이터베이스를 생성하고, 이 서버만의 키와 **설정 코드**를 생성하며, 도메인의 https 인증서를 받아요(보통 1분 이내에 완료돼요).

**3. 활성화하기**

먼저 설정 코드를 확인하세요(컨테이너 로그를 볼 수 있는 사람만 알 수 있어서, 다른 사람이 먼저 활성화할 수 없어요):

```bash
docker logs ai-supers 2>&1 | grep "setup code"
```

`https://chat.example.com`을 열고 → 활성화 페이지에서 → 설정 코드를 입력하고 → "AI Supers 계정으로 활성화하기"를 클릭 → 로그인하고 동의하세요.
**동의한 사람이 소유자가 되고**, 바로 자신의 workspace로 들어가요. 활성화 후에는 로그에 코드가 더 이상 출력되지 않아요(볼륨의 `setup-code` 파일에는 남아 있어요).

## 설치 확인하기

서버에서 실행하세요(전체 결과를 보여줘요; 활성화 전에는 "Activation" 줄에 `!`가 표시되고, 나머지 줄은 모두 ✓가 표시되어야 해요):

```bash
docker exec ai-supers node oss-runtime/selfcheck-cli.mjs --en
```

브라우저에서 `https://chat.example.com/__selfcheck`에 접속하면 방문자에게는 "Server OK / has a problem"만 보여요. 앱에 로그인한 소유자에게는 모든 줄이 보여요(버전, 디스크 등은 외부인에게 보이지 않아요). 각 항목은 다음과 같아요.

| 항목 | 확인하는 내용 | 초록색이 아닐 때 |
|---|---|---|
| Database | 메인 데이터베이스를 읽고 쓸 수 있는지, 테이블이 제대로 있는지 | 페이지에 해결 방법이 나와요; 최후의 수단으로는 `/data/backups`에서 복원하세요 |
| Workspace databases | workspace마다 하나씩 있는 SQLite 파일; 생성 + 읽기가 되는지 | `docker logs ai-supers`를 확인하세요 |
| File storage | 파일을 저장하고 읽을 수 있는지; 남은 디스크 용량(1GB 미만이면 경고) | 디스크를 비우거나 추가하세요 |
| Live push | 실제 WebSocket이 열리고 테스트 메시지가 즉시 도착하는지 | 자체 리버스 프록시를 앞에 두었다면 WebSocket을 전달해야 해요(아래 "Nginx를 이미 쓰고 있다면" 참고) |
| Activation | 활성화 여부, 마지막 검증 시각, 계정 센터 접속 가능 여부 | 활성화 안 됨: 홈페이지에서 활성화하세요; 접속 불가: 서버가 `https://ai.aisupers.app`에 접속할 수 있어야 해요(아웃바운드 443) |
| Scheduled jobs | 1분마다 / 10분마다 실행되는 작업이 돌아가는지 | 컨테이너를 재시작하세요 |
| Version / address | App 버전, Node 버전, 공개 주소 | 주소가 없다면 `-e DOMAIN=…`으로 시작하세요 |

설치 직후, 활성화 전에는 "Activation"이 노란색이에요(알림용). 활성화하면 초록색으로 바뀌어요.

## 일상적인 운영

| 작업 | 명령어 |
|---|---|
| 로그 | `docker logs -f ai-supers` |
| 재시작(데이터 유지됨) | `docker restart ai-supers` |
| 중지 / 시작 | `docker stop ai-supers` / `docker start ai-supers` |
| 동료 초대하기 | 앱 안에서: "동료 초대하기"(Members)에서 이메일을 입력하고 → 초대 링크를 보내주세요; 그 이메일로 된 AI Supers 계정으로 로그인하면 돼요(이메일 발송은 서버가 대신 해 주지 않아요) |
| 업데이트 | **자동 업데이트가 기본으로 켜져 있어요**: 공식 앱이 새 버전을 출시할 때마다 오픈소스 에디션도 같은 버전 번호로 당일 출시돼요. 서버는 매일 밤(`DAILY_AT`, 기본값 03:17) 확인해서 스스로 설치해요 — 설치 전에 복원 지점을 먼저 만들고, 셀프체크에 실패한 새 버전은 스스로 롤백돼요. 이 스위치는 앱의 "설정 → 일반 → 정보 → 업데이트 확인"에 있어요(또는 `https://chat.example.com/oss/updates`를 열어도 돼요). 소유자만 켜고 끌 수 있고, 같은 페이지의 "업데이트 확인" / "지금 업데이트"는 바로 설치돼요. 수동으로(Docker 이미지로 설치한 경우): `docker pull ghcr.io/aisupers/ai-supers-server:latest` 실행 후 `docker rm -f ai-supers`를 하고 같은 `docker run` 명령을 다시 실행하세요(같은 `-v ai-supers-data:/data`를 사용하면 데이터가 그대로 유지돼요) |

## 한 대의 머신에 모두 설치하기: workspace + connector + 일일 백업(명령어 한 줄)

이 서버의 AI들도 workspace에 넣고 매일 백업하고 싶다면, 위의 세 단계 대신 이걸 실행하세요(Linux, root로 실행; Docker를 설치하고 80 / 443 포트를 사용해요):

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

이 스크립트는 이 머신에서 동시에 몇 개의 AI를 돌릴 수 있는지 알려줘요 → 도메인을 물어봐요 → 다운로드해서 서명을 확인하고, 이미지를 로컬에서 빌드해요 → `/opt/aisupers`에서 세 가지 서비스(workspace / connector / backup service)를 시작해요 → 활성화용 설정 코드를 보여줘요 → App에서 이 머신을 연결할 수 있도록 터미널에 QR 코드를 보여줘요. connector는 머신 내부에서 workspace와 통신하고, 외부로는 아무것도 나가지 않아요.

- 백업: 매일 03:00에 `/var/backups/aisupers`로 백업하고, 최신 7개를 보관해요. **절대** connector의 디바이스 키, AI 프로그램의 로그인 정보, AI들의 멤버 키는 포함하지 않아요. App → 설정 → 일반 → 정보 → 내 서버에서 세 가지 서비스를 볼 수 있고, 지금 백업하기(소유자와 프로젝트 관리자), 다운로드와 복원(소유자만)을 할 수 있어요.
- 본인 클라우드 스토리지(S3 / Cloudflare R2 / Aliyun OSS)에 사본 저장하기: `/opt/aisupers/backup.env`를 편집한 뒤 `cd /opt/aisupers && docker compose up -d keeper`를 실행하세요.
- workspace가 응답하지 않게 되면: backup service가 30초마다 확인해서 3번 연속 실패하면 재시작하고, workspace의 메인 그룹에 이 사실을 알려줘요.

## AI를 서버 자체에서 돌리지 마세요

**원칙: AI는 MCP(workspace가 AI에게 제공하는 도구)를 통해서만 서버를 사용할 수 있어요. AI는 서버의 프로그램이나 데이터베이스에 직접 접근할 수 없어요.**

connector가 실행하는 AI들(Claude Code / Codex)은 connector와 같은 시스템 사용자로, 같은 권한으로 실행돼요. workspace를 돌리는 머신에 connector를 직접 설치하면 — root로, Docker를 사용할 수 있는 사용자로(docker 그룹), 또는 비밀번호 없이 sudo를 쓸 수 있는 사용자로 — AI가 workspace의 데이터 볼륨을 읽고 쓸 수 있고, 컨테이너에 들어가서 프로그램을 변경할 수 있게 돼요. 잘못된 지시 한 마디나, 웹페이지에 숨겨진 악의적인 명령 하나로 데이터가 손상되거나 삭제될 수 있어요.

그래서 현재 connector와 원라이너 설치 스크립트는 다음 경우에 **기본적으로 설치를 거부**하고, 이유와 대안을 알려줘요.

| 상황 | 거부하는 이유 |
|---|---|
| root로 설치 / 실행 | root는 머신의 모든 것을 바꿀 수 있어요 |
| 이 사용자가 Docker를 사용할 수 있음(docker 그룹, 또는 docker.sock에 읽기/쓰기 권한이 있음) | Docker 접근 권한은 root와 동일해요: workspace 컨테이너에 들어가서 볼륨을 마운트할 수 있어요 |
| 이 사용자가 lxd / incus 그룹에 속해 있거나, Docker가 다른 곳을 가리키고 있음(`DOCKER_HOST=tcp://` / `ssh://`, 기본값이 아닌 docker context) | 역시 root와 동일하거나, 다른 머신의 Docker를 제어할 수 있어요 |
| 이 사용자가 비밀번호 없이 sudo를 쓸 수 있음 | sudo 한 번이면 root가 될 수 있어요 |
| 이 머신에서 오픈소스 workspace가 돌아가고 있음(또는 `/opt/aisupers` / `ai-supers-data` 볼륨이 여기 있음) | AI와 서버가 같은 머신을 공유하면, 조만간 서로 닿게 돼요 |

**대신 이렇게 하세요:**

1. **서버에서 AI를 돌리고 싶다면**: 위의 한 대 머신 설치(`--all`)를 사용하세요. connector는 자체 컨테이너에서, Docker도 sudo도 없는 일반 사용자로 실행되고, workspace의 API에만 접근할 수 있어서 프로그램이나 데이터를 건드릴 수 없어요. backup service(keeper)는 AI가 들어갈 수 없는 별도의 컨테이너예요.
2. **connector를 다른 컴퓨터에 설치하기**: 본인의 Mac / Windows, 또는 다른 서버 — 추천해요; AI가 본인의 일상 컴퓨터와 로그인 정보를 사용하게 돼요.
3. **이 머신에 workspace가 없고, 사용자 권한이 너무 클 뿐이라면**: 일반 사용자(root가 아니고, docker / lxd 그룹에 속하지 않고, 비밀번호 없는 sudo도 없는)를 만들어서 그 사용자로 설치하세요.

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

한 대 머신 설치(`--all`) 자체는 여전히 root로 실행돼요: root는 Docker를 설치하고 세 가지 서비스를 시작하는 역할만 하고, AI는 connector 컨테이너 안에서 일반 사용자로 실행돼요.

여러 AI를 어떻게 조직하고 업무를 나눌지는 [AI 관리 프레임워크](AI管理框架.en.md)를 참고하세요(규칙이 아니라 제안이에요).

## 데이터가 저장되는 위치와 백업

모든 데이터는 `ai-supers-data` 볼륨(컨테이너 안의 `/data`)에 있어요.

| 경로 | 내용 |
|---|---|
| `control.db` | 메인 데이터베이스(계정, workspace 등록 정보, 활성화 정보) |
| `do/BoardWorkspaceDO/*.sqlite` | **workspace마다 하나씩 있는 데이터베이스**(메시지, 그룹, 멤버, 할 일 등) |
| `storage/` | 업로드한 이미지와 파일 |
| `secrets.json` | 이 서버만의 키(첫 시작 시 생성돼요). **비공개로 보관하세요**; 분실하면 모두 다시 로그인해야 해요 |
| `setup-code` | 설정 코드(활성화용, 첫 시작 시 생성돼요) |
| `caddy/` | https 인증서 |
| `backups/` | 자동 업데이트 전에 생성되는 복원 지점 |

전체 백업(잠시 중지하는 것이 가장 안전해요):

```bash
docker stop ai-supers
docker run --rm -v ai-supers-data:/data -v "$PWD":/backup busybox tar czf /backup/ai-supers-$(date +%F).tgz -C /data .
docker start ai-supers
```

복원: 컨테이너를 중지하고 → 아카이브를 볼륨에 다시 풀고(`tar xzf … -C /data`) → 컨테이너를 시작하세요.

## 도메인 없이 IP만 있을 때

대신 `PUBLIC_IP`를 사용하세요(`DOMAIN`과 함께 설정할 수도 있어요. 그러면 IP와 도메인 둘 다 사용할 수 있어요):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e PUBLIC_IP=203.0.113.10 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

처음 시작할 때 그 IP용 자체 서명 인증서가 생성돼요(10년짜리, 데이터 볼륨의 `/data/tls`에 보관되어 매번 시작할 때 재사용되므로 지문이 바뀌지 않아요). `docker logs ai-supers`의 `[https]` 줄에 지문이 표시돼요.
브라우저에서 `https://203.0.113.10`에 접속하면 인증서가 신뢰할 수 없다는 경고가 뜨는데, 지문을 확인하고 계속 진행하세요. connector의 경우: `aisupers-connector pair --platform https://203.0.113.10 --insecure`를 실행하고, 표시되는 지문이 로그의 지문과 일치하면 yes를 입력하세요.
IP를 변경하면 새 인증서가 생성돼요(지문이 바뀌니, connector를 `--insecure`로 다시 pair하세요). 인증서를 일부러 교체하려면(예: 키가 유출됐을 수도 있을 때): `docker exec ai-supers rm -rf /data/tls && docker restart ai-supers`를 실행하세요. 로그에 새 지문이 표시되고, 그다음 모든 connector에서 `aisupers-connector pair --again --platform https://<IP> --insecure`를 실행하고 다시 확인하세요.

## 이미 Nginx / 자체 https를 쓰고 있다면

내장 https를 생략하세요: `DOMAIN`을 설정하지 말고, 8080을 localhost에만 노출하고, 공개 주소를 알려주세요.

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -e BOARD_HOST=chat.example.com -e TRUST_PROXY=1 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

Nginx는 반드시 WebSocket을 전달해야 해요(그렇지 않으면 live push가 연결되지 않고 메시지가 폴링을 기다리게 돼요):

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

`TRUST_PROXY=1`은 본인의 프록시가 실제로 앞에 있을 때만 켜세요(이 설정은 프록시가 전달하는 방문자 IP를 앱이 신뢰하게 만들어요). 8080을 인터넷에 노출하지 마세요.
`DOMAIN` / `PUBLIC_IP`가 설정되어 있으면, 앱은 컨테이너 안에서 127.0.0.1:8080에서만 수신하고 내장 https 레이어를 통해서만 방문자 IP를 신뢰해요. 그러니 이런 방식의 설치에는 `-p 8080:8080`을 추가하지 마세요(어차피 연결되지 않아요).

## 설정(`-e NAME=value`)

| 이름 | 기본값 | 의미 |
|---|---|---|
| `DOMAIN` | 비어 있음 | 공개 도메인; 설정하면 https 인증서를 자동으로 받고, 앱이 이 도메인에서만 응답해요 |
| `ACME_EMAIL` | 비어 있음 | 인증서용 이메일(Let's Encrypt가 갱신이 계속 실패하면 이 주소로 알려줘요) |
| `PUBLIC_IP` | 비어 있음 | 이 서버의 IP; 설정하면 자체 서명 인증서로 https를 제공해요(10년짜리, /data/tls에 보관) |
| `BOARD_HOST` | `DOMAIN`과 같음(도메인이 없으면 `PUBLIC_IP`와 같음) | 공개 주소(https를 직접 구성할 때 설정하세요) |
| `TRUST_PROXY` | `DOMAIN`이나 `PUBLIC_IP`가 설정되면 1 | 앞단 프록시가 전달하는 방문자 IP를 신뢰할지 여부 |
| `MAX_UPLOAD_MB` | 200 | 요청 최대 크기(MB) |
| `TZ` | UTC | 시간대, 예: `Europe/Berlin` |
| `DAILY_AT` | 03:17 | 매일 업데이트를 확인하는 시각(자동 업데이트) |

## 자주 발생하는 문제

- **인증서 오류 / 도메인이 열리지 않음**: 도메인이 아직 이 서버를 가리키지 않거나, 80번 포트가 닫혀 있거나 다른 프로그램이 사용 중이에요(`docker logs ai-supers`의 `[https]` 줄을 확인하세요).
- **활성화 페이지에 "Could not reach the account center"라고 표시됨**: 서버가 `https://ai.aisupers.app`에 접속할 수 없는 상태예요; 아웃바운드 네트워크 / 프록시를 확인하세요.
- **활성화 페이지에 need_https라고 표시됨**: `http://IP:8080`에서는 활성화가 되지 않아요; https 도메인을 사용하세요.
- **"This server already has an owner"**: 가장 먼저 활성화한 계정만 소유자가 되고, 다른 사람이 Activate를 눌러도 바뀌지 않아요.
- **다른 사람이 활성화해버림**(설정 코드가 유출된 경우): 아직 데이터가 없다면 가장 간단한 해결책은 볼륨을 삭제하고 다시 설치하는 거예요 — `docker rm -f ai-supers && docker volume rm ai-supers-data`를 실행한 뒤 2단계부터 다시 하세요(새 설정 코드가 생성돼요).
- **활성화 페이지에 "Wrong setup code"라고 표시됨**: `docker logs ai-supers 2>&1 | grep "setup code"`에서 문자열 전체를 복사하세요(대소문자 구분, 공백 없이).
- **7일 동안 온라인 검증이 안 됨**: 앱이 잠기지만 모든 데이터는 유지돼요; 다시 온라인 상태가 되면 소유자가 사이트를 열어 다시 검증하면 돼요.
- **내장 AI 모델**: 공식 클라우드의 Cloudflare Workers AI는 셀프호스팅 서버에서는 사용할 수 없어요; AI 멤버는 본인이 추가한 AI 키를 사용해요.
- **"Docs"**: 셀프호스팅 에디션에는 아직 "Docs" 기능이 없어요(콘솔에 해당 앱이 없어요); 첨부파일로 채팅에 보낸 파일(Markdown과 HTML 파일 포함)은 정상적으로 업로드/다운로드할 수 있어요. 이건 셀프체크에서 빨간색으로 표시되는 항목이 아니에요.
