# AI Supers App オープンソース版 · Docker で自分のサーバーにインストールする

> English: [Install-Docker.en.md](Install-Docker.en.md) · 中文：[安装-Docker.md](安装-Docker.md)

コマンド一行(または `docker run` 一回)で、だいたい10分です。オープンソース版は無料で公開されています。その後ドメインを開いて AI Supers アカウントでアクティベートすれば、このサーバーのオーナーになります。

## 必要なもの

| 項目 | 要件 |
|---|---|
| サーバー | Linux サーバー(Ubuntu / Debian / CentOS…)、2 CPU・2GB RAM を推奨します。ディスク容量は保存するファイルによります(実測: イメージは約550MB、初回ビルド時にはベースイメージ node:24-slim も取得するため約330MB追加されます。新規データボリュームは数MB程度で、自動更新のたびに新しいプログラムのコピーを約45MB保持し、数MBの復元ポイントも作られます。それ以降は主にアップロードしたファイルによって増えていきます)。**Linux サーバー専用です。Windows / Mac で自分で仮想マシンを構築して実行する方法はサポートしておらず、推奨もしていません。** |
| Docker | まだインストールしていない場合: `curl -fsSL https://get.docker.com \| sh` |
| ドメイン | `chat.example.com` のような、**サーバーの IP を指す A レコード**を設定したサブドメインが必要です(アクティベーションとサインインには https が必要ですが、証明書はコンテナが自分で取得します) |
| ポート | サーバーのファイアウォール / クラウドのセキュリティグループで**80番と443番ポート**を開けてください(80番は証明書の取得に必要です) |
| アカウント | AI Supers アカウント(アクティベーション用。メンバーは後でそれぞれ自分のアカウントでサインインします) |

> 中国本土のサーバー: ドメインに ICP 登記がないと、80 / 443 ポートを公開で使うことはできません。
>
> ⚠️ **中国本土のサーバーは海外の AI に接続できません**: OpenAI / Claude / Gemini の API は中国本土からはアクセスできないため、AI メンバーは接続できません。海外の AI を使いたい場合は、サーバーを中国本土の外(香港、シンガポール、日本、アメリカなど)に置いてください。本土のサーバーは国内の AI プロバイダーを使う場合にのみ意味があります。アクティベーションと自動更新にも `https://ai.aisupers.app` へのアクセスが必要で、中国本土からは遅い、またはブロックされることがあります。

## インストール(3ステップ)

オープンソース版は**公開されています — サインインも支払いも不要です**。次の2つの方法のどちらかを選んでください。

**1A. コマンド一行(推奨)** — Linux サーバーで root として実行します(必要なら先に Docker をインストールし、ドメインを尋ねてきます):

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

このスクリプトは Docker をインストール → オープンソース版をダウンロードして**署名を検証**します(一致しなければ停止します) → workspace・connector・日次バックアップの3つのサービスを起動します → アクティベーション用のセットアップコードを表示します → このマシンを接続するための QR コードを表示します。詳しくは下の「1台のマシンにすべてインストールする」をご覧ください。完了したらステップ3「アクティベーション」に進んでください。

**1B. Docker イメージのみ** — すでに Docker を使っていて workspace だけが必要な場合は、公式の公開イメージを使います。**サインインもビルドも不要です**(`chat.example.com` を自分のドメインに置き換えてください):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

このイメージは `linux/amd64` と `linux/arm64` の両方で提供されており、Docker が自動で適切な方を選びます。バージョンタグは公式アプリのリリースと一致します(例: `:1.1.830`)。`latest` は常に最新リリースを指します。

> **中国本土のサーバー: まず Docker レジストリのミラーを設定してください**(そうしないと pull が止まってしまいます)。
> `/etc/docker/daemon.json` に次を追加します(Tencent Cloud サーバーは内蔵の `https://mirror.ccs.tencentyun.com`、Alibaba Cloud は Container Registry → Image Accelerator に表示されるアドレスを使ってください):
> ```json
> { "registry-mirrors": ["https://mirror.ccs.tencentyun.com"] }
> ```
> その後 `sudo systemctl restart docker` を実行してください。`ghcr.io` も中国本土からは遅いことがあるので、pull できない場合は中国本土の外のサーバーを使ってください。

**2. 初回起動**

初回起動時にデータベースを作成し、このサーバー独自の鍵と**セットアップコード**を生成し、ドメインの https 証明書を取得します(通常1分以内に完了します)。

**3. アクティベーション**

まずセットアップコードを取得します(コンテナのログを読める人しか知らないので、他の人が先にアクティベートすることはできません):

```bash
docker logs ai-supers 2>&1 | grep "setup code"
```

`https://chat.example.com` を開き → アクティベーションページで → セットアップコードを入力し → 「AI Supers アカウントでアクティベート」をクリック → サインインして同意してください。
**同意した人がオーナーになり**、そのまま自分の workspace に入ります。アクティベーション後はログにコードが表示されなくなります(ボリュームの `setup-code` ファイルには残ります)。

## インストールを確認する

サーバー上で実行します(すべての結果が表示されます。アクティベーション前は「Activation」の行が `!` になり、その他の行はすべて ✓ になるはずです):

```bash
docker exec ai-supers node oss-runtime/selfcheck-cli.mjs --en
```

ブラウザで `https://chat.example.com/__selfcheck` を開くと、訪問者には「Server OK / has a problem」だけが表示されます。アプリにサインインしたオーナーにはすべての行が表示されます(バージョンやディスク容量などは外部の人には表示されません)。各項目は次のとおりです。

| 項目 | 確認する内容 | 緑色でない場合 |
|---|---|---|
| Database | メインデータベースの読み書きができるか、テーブルが揃っているか | ページに対処方法が表示されます。最終手段として `/data/backups` から復元してください |
| Workspace databases | workspace ごとに1つある SQLite ファイル。作成と読み取りができるか | `docker logs ai-supers` を確認してください |
| File storage | ファイルの保存と読み取りができるか、空きディスク容量(1GB 未満で警告) | ディスクの空き容量を確保するか追加してください |
| Live push | 実際に WebSocket が開き、テストメッセージがすぐに届くか | 独自のリバースプロキシを前段に置いている場合、WebSocket を転送する必要があります(下記「すでに Nginx を使っている場合」参照) |
| Activation | アクティベート済みかどうか、最終検証日時、アカウントセンターに到達できるか | 未アクティベート: ホームページでアクティベートしてください。到達不可: サーバーが `https://ai.aisupers.app` に到達できる必要があります(アウトバウンドの443番) |
| Scheduled jobs | 毎分 / 10分ごとのジョブが動いているか | コンテナを再起動してください |
| Version / address | アプリのバージョン、Node のバージョン、公開アドレス | アドレスがない場合は `-e DOMAIN=…` を付けて起動してください |

インストール直後、アクティベーション前は「Activation」がオレンジ色です(注意喚起)。アクティベートすると緑色になります。

## 日々の運用

| タスク | コマンド |
|---|---|
| ログ | `docker logs -f ai-supers` |
| 再起動(データは保持されます) | `docker restart ai-supers` |
| 停止 / 起動 | `docker stop ai-supers` / `docker start ai-supers` |
| 同僚を招待する | アプリ内で: 「同僚を招待」(Members)でメールアドレスを入力 → 招待リンクを送ってください。相手はそのメールアドレスの AI Supers アカウントでサインインします(メールの送信はサーバーが代行してくれません) |
| アップデート | **自動更新はデフォルトでオンになっています**: 公式アプリが新しいバージョンをリリースするたびに、オープンソース版も同じバージョン番号を同日中にリリースします。サーバーは毎晩(`DAILY_AT`、デフォルト 03:17)チェックして自分でインストールします — まず復元ポイントを作成し、セルフチェックに失敗した新バージョンは自動でロールバックします。このスイッチはアプリの「設定 → 一般 → バージョン情報 → アップデートを確認」にあります(または `https://chat.example.com/oss/updates` を開いても同じです)。オーナーだけがオン / オフを切り替えられ、同じページの「アップデートを確認」「今すぐ更新」はすぐにインストールされます。手動で行う場合(Docker イメージでインストールした場合): `docker pull ghcr.io/aisupers/ai-supers-server:latest` を実行し、`docker rm -f ai-supers` してから同じ `docker run` を再実行します(同じ `-v ai-supers-data:/data` を使えばデータはそのまま残ります) |

## 1台のマシンにすべてインストールする: workspace + connector + 日次バックアップ(コマンド一行)

このサーバーの AI も workspace に組み込み、毎日バックアップしたい場合は、上記の3ステップの代わりにこれを実行します(Linux、root として実行。Docker をインストールし、80 / 443 ポートを使用します):

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

このスクリプトは、このマシンで同時に何体の AI を動かせるかを教えてくれます → ドメインを尋ねてきます → ダウンロードして署名を確認し、イメージをローカルでビルドします → `/opt/aisupers` に3つのサービス(workspace / connector / backup service)を起動します → アクティベーション用のセットアップコードを表示します → App からこのマシンを接続するための QR コードをターミナルに表示します。connector はマシン内部で workspace と通信し、外部には何も出ていきません。

- バックアップ: 毎日 03:00 に `/var/backups/aisupers` へバックアップし、最新7件を保持します。**connector のデバイスキー、AI プログラムのログイン情報、AI のメンバーキーは絶対に含みません**。App → 設定 → 一般 → バージョン情報 → マイサーバーで3つのサービスを確認でき、今すぐバックアップ(オーナーとプロジェクトマネージャー)、ダウンロードと復元(オーナーのみ)ができます。
- 自分のクラウドストレージ(S3 / Cloudflare R2 / Aliyun OSS)にコピーを保存する: `/opt/aisupers/backup.env` を編集してから `cd /opt/aisupers && docker compose up -d keeper` を実行してください。
- workspace が応答しなくなった場合: backup service が30秒ごとにチェックし、3回連続で失敗すると再起動し、workspace のメイングループにその旨を知らせます。

## AI をサーバー自体で動かさないでください

**原則: AI は MCP(workspace が AI に提供するツール)を通じてのみサーバーを利用できます。AI がサーバーのプログラムやデータベースに直接触れることはありません。**

connector が起動する AI(Claude Code / Codex)は、connector と同じシステムユーザーとして、同じ権限で実行されます。workspace を動かしているマシンに connector を直接インストールすると — root として、Docker を使えるユーザーとして(docker グループに所属)、またはパスワードなしで sudo を使えるユーザーとして — AI が workspace のデータボリュームを読み書きしたり、コンテナに入ってプログラムを変更したりできてしまいます。誤った一文の指示や、Web ページに隠された悪意のある指示ひとつで、データが破損したり削除されたりすることがあります。

そのため、現在の connector とワンライナーのインストーラーは次の場合に**デフォルトで拒否**し、理由と代わりの方法を表示します。

| ケース | 拒否される理由 |
|---|---|
| root としてインストール / 実行する | root はマシン上のすべてを変更できます |
| このユーザーが Docker を使える(docker グループ、または docker.sock への読み書き権限がある) | Docker へのアクセスは root と同等です: workspace のコンテナに入り、そのボリュームをマウントできます |
| このユーザーが lxd / incus グループに所属している、または Docker が別の場所を指している(`DOCKER_HOST=tcp://` / `ssh://`、デフォルト以外の docker context)、かつ応答がある | こちらも root と同等、あるいは別マシンの Docker を制御できる状態です |
| このユーザーがパスワードなしで sudo できる | sudo を一回使えば root になれます |
| このマシンでオープンソース版の workspace が動いている(または `/opt/aisupers` / `ai-supers-data` ボリュームがここにある) | AI とサーバーが同じマシンを共有していると、遅かれ早かれ互いに触れてしまいます |

**代わりに次のいずれかを行ってください:**

1. **サーバー上で AI を動かしたい場合**: 上記の1台構成インストール(`--all`)を使ってください。connector は専用のコンテナで、Docker も sudo もない一般ユーザーとして実行され、workspace の API にしかアクセスできないため、プログラムやデータに触れません。backup service(keeper)は AI が入れない別のコンテナです。
2. **connector を別のコンピューターにインストールする**: 自分の Mac / Windows、または別のサーバー — こちらが推奨です。AI が普段使っているコンピューターとログイン情報を使うことになります。
3. **このマシンに workspace がなく、ユーザーの権限が大きすぎるだけの場合**: 一般ユーザー(root ではなく、docker / lxd グループにも属さず、パスワードなしの sudo もない)を作成し、そのユーザーとしてインストールしてください。

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

1台構成インストール(`--all`)自体は依然として root として実行されます: root は Docker のインストールと3つのサービスの起動だけを行い、AI は connector のコンテナ内で一般ユーザーとして動きます。

複数の AI をどう編成し、作業をどう割り振るかについては [AI 管理フレームワーク](AI管理框架.en.md)をご覧ください(ルールではなく提案です)。

## データの保存場所とバックアップ

すべてのデータはボリューム `ai-supers-data`(コンテナ内の `/data`)にあります。

| パス | 内容 |
|---|---|
| `control.db` | メインデータベース(アカウント、workspace の登録情報、アクティベーション情報) |
| `do/BoardWorkspaceDO/*.sqlite` | **workspace ごとに1つのデータベース**(メッセージ、グループ、メンバー、ToDo など) |
| `storage/` | アップロードされた画像とファイル |
| `secrets.json` | このサーバー独自の鍵(初回起動時に作成されます)。**非公開に保ってください**。失われると全員がサインインし直すことになります |
| `setup-code` | セットアップコード(アクティベーション用、初回起動時に作成されます) |
| `caddy/` | https 証明書 |
| `backups/` | 自動更新の前に作成される復元ポイント |

完全バックアップ(一時停止してから行うのが最も安全です):

```bash
docker stop ai-supers
docker run --rm -v ai-supers-data:/data -v "$PWD":/backup busybox tar czf /backup/ai-supers-$(date +%F).tgz -C /data .
docker start ai-supers
```

復元: コンテナを停止 → アーカイブをボリュームに展開し直す(`tar xzf … -C /data`) → コンテナを起動してください。

## ドメインがなく、IP だけの場合

代わりに `PUBLIC_IP` を使います(`DOMAIN` と同時に設定することもでき、その場合は IP とドメインの両方が使えます):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e PUBLIC_IP=203.0.113.10 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

初回起動時にその IP 用の自己署名証明書が作成されます(10年有効、データボリュームの `/data/tls` に保存され、起動のたびに再利用されるためフィンガープリントは変わりません)。`docker logs ai-supers` の `[https]` の行にフィンガープリントが表示されます。
ブラウザで `https://203.0.113.10` を開くと、証明書が信頼されていないという警告が出ます。フィンガープリントを確認してから続行してください。connector の場合: `aisupers-connector pair --platform https://203.0.113.10 --insecure` を実行し、表示されるフィンガープリントがログの行と一致していれば yes と入力してください。
IP を変更すると新しい証明書が作られます(フィンガープリントが変わるので、connector を `--insecure` で再度 pair してください)。証明書を意図的に入れ替えたい場合(例えば鍵が漏洩した可能性があるとき): `docker exec ai-supers rm -rf /data/tls && docker restart ai-supers` を実行してください。ログに新しいフィンガープリントが表示され、その後すべての connector で `aisupers-connector pair --again --platform https://<IP> --insecure` を実行して再確認してください。

## すでに Nginx / 独自の https を使っている場合

内蔵の https を使わない設定にします: `DOMAIN` は設定せず、8080 を localhost にのみ公開し、公開アドレスを伝えます。

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -e BOARD_HOST=chat.example.com -e TRUST_PROXY=1 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

Nginx は必ず WebSocket を転送する必要があります(そうしないと live push が接続できず、メッセージがポーリングを待つことになります):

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

`TRUST_PROXY=1` は、自分のプロキシが本当に前段にある場合にのみオンにしてください(この設定により、アプリはプロキシが渡してくる訪問者の IP を信頼するようになります)。8080 をインターネットに公開しないでください。
`DOMAIN` / `PUBLIC_IP` が設定されている場合、アプリはコンテナ内で 127.0.0.1:8080 でのみ待ち受け、内蔵の https レイヤーからのみ訪問者の IP を信頼します。そのため、このタイプのインストールには `-p 8080:8080` を追加しないでください(どのみち接続できません)。

## 設定(`-e NAME=value`)

| 名前 | デフォルト | 意味 |
|---|---|---|
| `DOMAIN` | 空 | 公開ドメイン。設定すると https 証明書が自動的に取得され、アプリはこのドメインでのみ応答します |
| `ACME_EMAIL` | 空 | 証明書用のメールアドレス(Let's Encrypt は更新に失敗し続けるとこのアドレスに連絡します) |
| `PUBLIC_IP` | 空 | このサーバーの IP。設定すると、その IP に対して自己署名証明書で https を提供します(10年有効、/data/tls に保存) |
| `BOARD_HOST` | `DOMAIN` と同じ(ドメインがなければ `PUBLIC_IP` と同じ) | 公開アドレス(https を自分で構成する場合に設定してください) |
| `TRUST_PROXY` | `DOMAIN` または `PUBLIC_IP` が設定されている場合は 1 | 前段のプロキシが渡す訪問者の IP を信頼するかどうか |
| `MAX_UPLOAD_MB` | 200 | リクエストの最大サイズ(MB) |
| `TZ` | UTC | タイムゾーン、例: `Europe/Berlin` |
| `DAILY_AT` | 03:17 | 毎日アップデートを確認する時刻(自動更新) |

## よくある問題

- **証明書エラー / ドメインが開かない**: ドメインがまだこのサーバーを指していないか、80番ポートが閉じている、または他のプログラムに使われています(`docker logs ai-supers` の `[https]` の行を確認してください)。
- **アクティベーションページに「Could not reach the account center」と表示される**: サーバーが `https://ai.aisupers.app` に到達できません。アウトバウンドのネットワークやプロキシを確認してください。
- **アクティベーションページに need_https と表示される**: `http://IP:8080` からはアクティベーションできません。https ドメインを使ってください。
- **「This server already has an owner」**: 最初にアクティベートしたアカウントだけがオーナーになり、他の人が Activate をクリックしてもそれは変わりません。
- **他の人にアクティベートされてしまった**(セットアップコードが漏洩した場合): まだデータがなければ、一番簡単な対処法はボリュームを削除して再インストールすることです — `docker rm -f ai-supers && docker volume rm ai-supers-data` を実行してから、ステップ2からやり直してください(新しいセットアップコードが作られます)。
- **アクティベーションページに「Wrong setup code」と表示される**: `docker logs ai-supers 2>&1 | grep "setup code"` から文字列全体をコピーしてください(大文字小文字を区別し、スペースを入れないでください)。
- **7日間オンラインで検証されていない**: アプリはロックされますが、データはすべて保持されます。再度オンラインになったら、オーナーがサイトを開いて再検証してください。
- **内蔵 AI モデル**: 公式クラウドの Cloudflare Workers AI はセルフホストのサーバーでは利用できません。AI メンバーは追加した AI キーを使用します。
- **「Docs」**: セルフホスト版にはまだ「Docs」機能がありません(コンソールにそのようなアプリはありません)。チャットに添付ファイルとして送ったファイル(Markdown や HTML ファイルを含む)は通常どおりアップロード・ダウンロードできます。これはセルフチェックで赤色になる項目ではありません。
