# tQuickDL

ローカルネットワーク環境でyt-dlpを実行するWebアプリです．
サーバは，実行環境のIPアドレスで待ち受け，取得したファイルは`downloads/`へ保存します．

## 必要ライブラリ

- Node.js 20以降
- yt-dlp
- FFmpeg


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
