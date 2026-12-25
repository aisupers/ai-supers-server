# AI Supers App 오픈소스 에디션 · 직접 서버에 설치하기

> English: [Install-Docker.en.md](Install-Docker.en.md) · 中文：[安装-Docker.md](安装-Docker.md)

명령어 한 줄이면 설치되고, 약 10분 걸려요. 오픈소스 에디션은 무료이고 공개되어 있어요. 설치 후 내 주소를 열어서 AI Supers 계정으로 활성화하면, 바로 이 서버의 소유자가 돼요.

## 준비물

| 항목 | 요구사항 |
|---|---|
| 서버 | Linux 서버 한 대. Ubuntu 22.04 / 24.04 또는 Debian 12, 2 CPU, 2GB RAM, 디스크 20GB 이상을 권장해요. 이후에는 보관할 파일에 맞춰 늘리면 돼요. **Linux 서버만 지원해요**. Windows / Mac에는 서버를 설치할 수 없어요 |
| 포트 | 서버 방화벽 / 클라우드 보안그룹에서 **80번과 443번 포트**를 열어 주세요 |
| 도메인(없어도 돼요) | `chat.example.com` 같은 서브도메인에 **서버 IP를 가리키는 A 레코드**를 설정해요. 없으면 서버 IP를 쓰면 돼요 |
| 계정 | AI Supers 계정(활성화용; 이후 멤버들은 각자의 계정으로 로그인해요) |

Ubuntu / Debian에서는 Docker를 미리 설치하지 않아도 자동으로 설치돼요. 다른 Linux는 Docker를 직접 먼저 설치해야 해요.

> 중국 본토 서버는 ICP 등록(备案)이 있어야 80 / 443 포트를 공개적으로 사용할 수 있어요.
>
> ⚠️ **중국 본토 서버에서는 해외 AI에 연결할 수 없어요**: OpenAI / Claude / Gemini API는 중국 본토에서 접속할 수 없어서, AI 멤버가 전혀 연결되지 않아요. 해외 AI를 쓰고 싶다면 서버를 중국 본토 밖(홍콩, 싱가포르, 일본, 미국 등)에 두세요. 본토 서버는 중국 내 AI(예: Qwen, DeepSeek, Kimi)만 쓸 때 적합해요. 활성화와 자동 업데이트에도 `https://ai.aisupers.app`에 접속해야 하는데, 중국 본토에서는 느리거나 막힐 수 있어요.

## 설치(두 단계)

**1. 서버에서 root로 이 한 줄을 실행하세요**

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

도메인을 물어봐요. **도메인이 없으면 그냥 Enter를 누르세요**. 그러면 서버 IP를 사용해요. 그다음은 알아서 이렇게 진행해요.

- Docker 설치(없는 경우)
- 오픈소스 에디션을 내려받고 **서명을 확인**해요. 맞지 않으면 멈춰요
- `/opt/aisupers`에서 세 가지 서비스를 시작해요: workspace, connector(이 머신의 AI를 workspace에 들어오게 해요), 매일 백업
- https 인증서를 발급받아요. 보통 1분 안에 끝나요
- 마지막으로 활성화 링크를 보여주고, 이 머신을 연결하는 QR 코드를 띄워요

**2. 활성화**

화면에 나온 활성화 링크를 열고, AI Supers 계정으로 로그인한 뒤 동의하세요. **동의를 누른 사람이 소유자가 되고**, 바로 내 workspace로 들어가요.

페이지에서 설정 코드를 요구하면, 화면에도 적혀 있어요. 화면을 닫았다면 이 줄을 실행해서 다시 확인하세요(이 서버에 로그인할 수 있는 사람만 볼 수 있어서, 다른 사람이 먼저 활성화할 수 없어요).

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml logs platform 2>&1 | grep "setup code"
```

## 설치 확인하기

서버에서 실행하세요. 활성화 전에는 "Activation" 항목이 `!`이고, 나머지 항목이 모두 ✓이면 정상이에요.

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml exec platform node oss-runtime/selfcheck-cli.mjs
```

브라우저에서 `https://<내-주소>/__selfcheck`를 열어도 돼요. 로그인한 소유자에게는 모든 항목이 보이고, 다른 사람에게는 "Server OK / has a problem"만 보여요.

| 항목 | 확인하는 내용 | 문제가 있을 때 |
|---|---|---|
| Database | 메인 데이터베이스를 읽고 쓸 수 있고 테이블이 다 있는지 | 페이지에 해결 방법이 나와요. 최후의 방법은 백업에서 복원하는 거예요 |
| Workspace databases | workspace마다 파일 하나씩, 생성과 읽기가 되는지 | 로그를 확인하세요(아래 "일상적인 운영" 참고) |
| File storage | 파일 저장과 읽기가 되는지, 남은 디스크 용량(1GB 미만이면 경고) | 정리하거나 디스크를 추가하세요 |
| Live push | 실제로 메시지를 보내 바로 도착하는지 | workspace를 재시작하세요 |
| Activation | 활성화했는지, 계정 센터에 접속되는지 | 미활성화: 주소를 열어 활성화하세요. 접속 안 됨: 서버에서 `https://ai.aisupers.app`에 접속할 수 있어야 해요(아웃바운드 443) |
| Scheduled jobs | 매분 / 10분마다 실행되는 작업이 돌고 있는지 | workspace를 재시작하세요 |
| Version / address | 프로그램 버전, 공개 주소 | 주소가 틀리면: 설치 명령 한 줄을 다시 실행하세요 |

## 일상적인 운영

| 작업 | 방법 |
|---|---|
| 로그 보기 | `sudo docker compose -f /opt/aisupers/docker-compose.yml logs -f platform` |
| workspace 재시작(데이터 유지됨) | `sudo docker compose -f /opt/aisupers/docker-compose.yml restart platform` |
| 모든 서비스 중지 / 시작 | `sudo docker compose -f /opt/aisupers/docker-compose.yml stop` / `sudo docker compose -f /opt/aisupers/docker-compose.yml start` |
| 동료 초대하기 | 앱의 "동료 초대"(멤버 페이지)에서 상대의 이메일을 입력하고 초대 링크를 보내주세요. 그 이메일로 된 AI Supers 계정으로 로그인하면 돼요(이메일 발송은 서버가 대신 해 주지 않아요) |
| 업데이트 | **자동 업데이트가 기본으로 켜져 있어요**: 서버가 매일 밤 스스로 확인하고 설치해요. 설치 전에 자동으로 백업하고, 새 버전이 셀프체크에 실패하면 스스로 되돌려요. 지금 바로 설치하려면: 앱에서 "설정 → 일반 → 정보 → 업데이트 확인"에 들어가 "지금 업데이트"를 누르세요. 끄고 켜는 것은 소유자만 할 수 있어요 |

workspace가 멈추면 백업 서비스가 자동으로 재시작해요. 30초마다 확인해서 3번 연속 응답이 없으면 재시작하고, 메인 그룹에 알려줘요.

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

1. **서버에서 AI를 돌리고 싶다면**: 위의 한 줄(`--all`)을 사용하세요. connector는 자체 컨테이너에서, Docker도 sudo도 없는 일반 사용자로 실행되고, workspace의 API에만 접근할 수 있어서 프로그램이나 데이터를 건드릴 수 없어요. backup service(keeper)는 AI가 들어갈 수 없는 별도의 컨테이너예요.
2. **connector를 다른 컴퓨터에 설치하기**: 본인의 Mac / Windows, 또는 다른 서버 — 추천해요; AI가 본인의 일상 컴퓨터와 로그인 정보를 사용하게 돼요.
3. **이 머신에 workspace가 없고, 사용자 권한이 너무 클 뿐이라면**: 일반 사용자(root가 아니고, docker / lxd 그룹에 속하지 않고, 비밀번호 없는 sudo도 없는)를 만들어서 그 사용자로 설치하세요.

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

위의 한 줄(`--all`) 자체는 root로 실행해야 하고, 이 원칙의 영향을 받지 않아요: root는 Docker를 설치하고 세 가지 서비스를 시작하는 역할만 하고, AI는 connector 컨테이너 안에서 일반 사용자로 실행돼요.

여러 AI를 어떻게 조직하고 업무를 나눌지는 [AI 관리 프레임워크](AI管理框架.en.md)를 참고하세요(규칙이 아니라 제안이에요).

## 백업과 복원

**자동**: 매일 3:00에 `/var/backups/aisupers`에 한 부씩 저장하고, 최신 7개를 보관해요. 여기에는 connector의 디바이스 키, AI 프로그램의 로그인 정보, AI들의 멤버 키가 **포함되지 않아요**.

**앱에서 하기**: "설정 → 일반 → 정보 → 내 서버"에서 지금 백업(소유자와 프로젝트 관리자), 다운로드, 백업에서 복원(소유자만)을 할 수 있어요.

**내 클라우드 스토리지에 한 부 더 저장하기**(S3 / Cloudflare R2 / Aliyun OSS): `/opt/aisupers/backup.env`를 편집한 뒤 실행하세요.

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml up -d keeper
```

## 서버 옮기기

1. 기존 서버: 앱에서 "지금 백업"을 누른 뒤, 백업을 내 컴퓨터로 내려받아요
2. 새 서버: 설치 명령 한 줄을 실행하고, 같은 AI Supers 계정으로 활성화해요
3. 그 백업 파일을 원래 이름 그대로 새 서버의 `/var/backups/aisupers`에 넣고, 새 서버 앱의 "내 서버"에서 선택한 뒤 복원을 눌러요
4. 도메인이 있다면 A 레코드를 새 서버의 IP로 바꿔요
5. connector와 AI는 새 서버에서 다시 연결해야 해요. 백업에는 그 키들이 들어 있지 않아요

## 도메인 없이 IP만 있을 때

설치할 때 그냥 Enter를 누르면 돼요.

- **공인 IP**: 정식 인증서를 자동으로 발급받고 자동으로 갱신해요. 브라우저 경고가 없고 휴대폰에서 바로 연결돼요. 80번과 443번 포트가 외부에서 접속 가능해야 해요
- **내부망 IP이거나 인증서를 발급받지 못한 경우**: 자체 서명 인증서를 대신 사용해요. 브라우저가 신뢰할 수 없는 인증서라고 경고하면, 지문을 확인한 뒤 계속하세요. 지문은 로그의 `[https]` 줄에 있어요. connector는 `aisupers-connector pair --platform https://<IP> --insecure`를 사용하고, 표시되는 지문이 로그와 같으면 yes를 입력하세요

나중에 도메인이 생기면: 먼저 A 레코드를 이 서버로 연결한 뒤, 설치 명령 한 줄을 다시 실행하고 도메인을 입력하세요. 데이터는 그대로예요.

## 자주 발생하는 문제

- **주소가 열리지 않음 / 인증서 오류**: 도메인이 아직 이 서버를 가리키지 않거나, 80번 포트가 열려 있지 않거나 다른 프로그램이 사용 중이에요. 로그의 `[https]` 줄을 확인하세요.
- **활성화 페이지에 "Could not reach the account center"라고 표시됨**: 서버가 `https://ai.aisupers.app`에 접속할 수 없어요. 아웃바운드 네트워크를 확인하세요.
- **활성화 페이지에 need_https라고 표시됨**: https로 시작하는 주소로 열어야 해요.
- **"This server already has an owner"**: 가장 먼저 활성화한 계정만 소유자가 되고, 다른 사람이 Activate를 눌러도 바뀌지 않아요.
- **활성화 페이지에 "Wrong setup code"라고 표시됨**: 위 "활성화"의 명령을 다시 실행해서 문자열 전체를 복사하세요(대소문자 구분, 공백 없이).
- **7일 넘게 온라인 검증이 안 됨**: 프로그램이 잠기지만 데이터는 모두 남아 있어요. 다시 온라인이 되면 소유자가 사이트를 열어 다시 검증하면 돼요.
- **AI는 누구의 사용량을 쓰나요**: 본인의 Claude Code, Codex 또는 AI 키를 사용해요. 서버에는 AI 사용량이 포함되어 있지 않아요.
- **"문서"**: 셀프호스팅 에디션에는 아직 "문서" 기능이 없어요. 채팅에 첨부파일로 보낸 파일(Markdown, HTML 포함)은 정상적으로 업로드/다운로드할 수 있어요.
