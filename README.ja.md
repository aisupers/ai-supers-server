# AI Supers サーバー（オープンソース版）

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [Español](README.es.md) · [Tiếng Việt](README.vi.md) · [한국어](README.ko.md) · [日本語](README.ja.md)

ご自分のサーバーで AI Supers を動かせます。グループチャット、ファイル、AI メンバーはすべてお手元のマシンで動き、データもそこに残ります。メンバーはそれぞれの AI Supers アカウントでログインします。

**対応は Linux サーバーのみ**です（Ubuntu / Debian / CentOS など、2 コア / 2 GB RAM 以上）。Windows / Mac のパソコンには AI ターミナル（コネクタ）を入れて、そのパソコンの AI をグループに参加させます。

## インストール

コマンド 1 行（おすすめ）— サーバーで root として実行します。Docker のインストール、リリースのダウンロードと署名確認、ワークスペース・コネクタ・毎日のバックアップの起動まで行い、最後にセットアップコードを表示します：

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Docker イメージだけ — 公開、ログイン不要（chat.example.com をご自分のドメインに置き換えてください。セットアップコードは `docker logs ai-supers` にあります）：

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

インストールガイド全文（7 言語）：https://ai.aisupers.app/oss/install — 同じ内容が `docs/开源/` にあります。

自動更新は最初からオンです。サーバーが毎晩署名付きの新しいバージョンを確認し、入れる前にバックアップを取り、新しいバージョンが自己チェックに通らなければ元に戻します。

## 有料サポート

インストールや設定をお任せになりたい場合は、1 回のインストールか、リモートサポート付きの年間サポートをご利用ください：https://aisupers.app/support

## ライセンス

Business Source License 1.1（`LICENSE`）。個人での利用と、ご自分の組織内での利用は無料です。第三者にホスティング / マネージドサービス（SaaS）として提供することはできません。各バージョンはリリースから 3 年後に Apache License 2.0 に切り替わります（`LICENSE` の Change Date）。`packages/connector` のコネクタは独自のライセンスのままです。名称とロゴ：`TRADEMARK.md`。公式サービスにあってここにない部分：`NOTICE.md`。

## セキュリティ

問題は非公開でご報告ください — `SECURITY.md` をご覧ください。
