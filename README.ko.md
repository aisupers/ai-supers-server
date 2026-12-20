# AI Supers 서버 (오픈소스판)

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [Español](README.es.md) · [Tiếng Việt](README.vi.md) · [한국어](README.ko.md) · [日本語](README.ja.md)

내 서버에서 AI Supers를 실행하세요. 그룹 채팅, 파일, AI 멤버가 모두 내 머신에서 돌아가고 데이터도 거기에 남아요. 멤버는 각자의 AI Supers 계정으로 로그인해요.

**Linux 서버만 지원해요** (Ubuntu / Debian / CentOS 등, 2코어 / 2 GB RAM 이상). Windows / Mac 컴퓨터에는 AI 터미널(커넥터)을 설치해 그 컴퓨터의 AI를 그룹에 넣어요.

## 설치

명령 한 줄 (추천) — 서버에서 root로 실행하세요. Docker 설치, 릴리스 다운로드와 서명 확인, 워크스페이스·커넥터·매일 백업 실행까지 하고 설치 코드를 보여 줘요:

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Docker 이미지만 — 공개, 로그인 불필요 (chat.example.com을 내 도메인으로 바꾸세요. 설치 코드는 `docker logs ai-supers`에 있어요):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

전체 설치 안내 (7개 언어): https://ai.aisupers.app/oss/install — 같은 내용이 `docs/开源/`에 있어요.

자동 업데이트는 기본으로 켜져 있어요. 서버가 매일 밤 서명된 새 버전을 확인하고, 설치 전에 백업하며, 새 버전이 자체 점검을 통과하지 못하면 되돌려요.

## 유료 지원

설치·설정을 맡기고 싶으신가요? 1회 설치 또는 원격 지원이 포함된 연간 지원: https://aisupers.app/support

## 라이선스

Business Source License 1.1 (`LICENSE`). 개인 사용과 내 조직의 내부 사용은 무료예요. 제3자에게 호스팅 / 관리형 서비스(SaaS)로 제공할 수는 없어요. 각 버전은 출시 3년 뒤 Apache License 2.0으로 바뀌어요(`LICENSE`의 Change Date). `packages/connector`의 커넥터는 자체 라이선스를 그대로 써요. 이름과 로고: `TRADEMARK.md`. 공식 서비스에는 있고 여기에는 없는 부분: `NOTICE.md`.

## 보안

보안 문제는 비공개로 알려 주세요 — `SECURITY.md`를 보세요.
