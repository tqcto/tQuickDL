# tQuickDL

ローカルネットワーク環境でyt-dlpを実行するWebアプリです．
サーバは，実行環境のIPアドレスで待ち受け，取得したファイルは`downloads/`へ保存します．

## 必要ライブラリ

- Node.js 20以降
- yt-dlp
- FFmpeg

### Linux

pipxを使用した環境でのインストール例:

```bash
sudo apt install -y ffmpeg
pipx install "yt-dlp[default]"
```

### Windows

wingetを使用した環境でのインストール例:

```powershell
winget install --id Schniz.fnm --exact --scope user
winget install --id yt-dlp.yt-dlp --exact --scope user
winget install --id Gyan.FFmpeg.Shared --exact --scope user
```

```powershell
fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression
fnm install --lts --use
```

## 起動

カレントディレクトリで次を実行し，`http://`(環境IPアドレス)`:4173`を開きます．

### Linux

```bash
node server.js
```

### Windows

```powershell
npm start
```
