# tQuickDL

ローカルネットワーク環境で[*yt-dlp*](https://github.com/yt-dlp/yt-dlp)を実行するWebアプリです．
サーバは，実行環境のIPアドレスで待ち受け，取得したファイルは`downloads/`へ保存します．

![test](preview.png)

## 詳細

キュー履歴は`data/state.json`，アカウントとセッション情報は`data/auth.json`に保存されます．
サーバのディレクトリを変更する場合には，両ファイルを含む`data/`を安全な場所にバックアップしてください．
ブラウザー別の履歴は，そのブラウザーから初回ログインまたはアカウント登録した場合に限り，そのアカウントへ引き継ぎます．
90秒間アクセスがない場合，そのブラウザーまたはアカウントの完成ファイルを削除し，実行中のダウンロードを中止します．

HTTPでは同一ネットワーク上で通信を保護できません．
信頼できるLAN内でのみ利用するか，HTTPSリバースプロキシを構成してください．
HTTPS経由ではサーバー起動前に`COOKIE_SECURE=1`を設定すると，セッションCookieに`Secure`属性を付与します．

例：

```powershell
$env:COOKIE_SECURE = "1"
npm start
```

Linuxでは次のように設定します．

```bash
COOKIE_SECURE=1 node server.js
```

## 必要ライブラリ

- [Node.js](https://nodejs.org) 20以降
- [yt-dlp](https://github.com/yt-dlp/yt-dlp)
- [FFmpeg](https://ffmpeg.org/)


## 起動

カレントディレクトリで次を実行し，`http://`(環境IPアドレス)`:3000`を開きます．

### Linux

```bash
node server.js
```

### Windows

```powershell
npm start
```


※このアプリケーション開発には，生成AIを利用しています．