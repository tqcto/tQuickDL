# tQuickDL

[日本語README](README_ja.md)

A web application that runs [*yt-dlp*](https://github.com/yt-dlp/yt-dlp) on a server within your local network.
The server listens on the host machine's IP address and saves downloaded files to `downloads/`.

The interface also supports mobile devices such as smartphones and iPads.

![Preview](img/preview_en.png)

## Usage

1. On a device connected to the same network as the server, open the server's IP address and port in a browser (for example, `http://192.168.1.10:3000`).
2. Paste a video's URL into the "Media URL" field to start analyzing it.
   Alternatively, enter keywords under "Search videos" and select "Search" to open YouTube results in a new tab, then choose a video from the results.
   ![Add a video](img/add_video_en.png)
3. Select "Analyze media". When the analysis is complete, choose the output type and quality.
   For audio-only output, you can also choose the audio format.
   `.flac` and `.wav` are unavailable when the source audio is lossy.
   ![Analysis and output settings](img/analytics_en.png)
4. Select "Add to queue" to start the download on the server. Progress and status appear in the queue.
   When the download is complete, select "Download" to save the file to your device. After downloading, the button changes to "Download again".
   ![Download queue](img/queue_en.png)
5. Select "×" in the queue to cancel an in-progress download or remove a completed item from the queue.

Signing in to an account is optional.
Without signing in, your history is available in that browser.
Create an account using "Sign in" in the sidebar to access the same account history from other devices.
Usernames must be 3–32 characters and may contain only letters, numbers, and `_`. Passwords must be at least 12 characters.

## Details

Queue history is stored in `data/state.json`; account and session information is stored in `data/auth.json`.
If you move the server directory, back up the `data/` directory, including both files, in a safe location.
Browser-specific history is transferred to an account only when you register or sign in from that browser for the first time.
After 90 seconds without access, completed files associated with that browser or account are deleted, and in-progress downloads are cancelled.

HTTP does not protect communications, even on the same network.
Use the app only on a trusted LAN, or configure an HTTPS reverse proxy.
When using HTTPS, set `COOKIE_SECURE=1` before starting the server to add the `Secure` attribute to session cookies.

For example:

```powershell
$env:COOKIE_SECURE = "1"
npm start
```

On Linux:

```bash
COOKIE_SECURE=1 node server.js
```

## Requirements

- [Node.js](https://nodejs.org) 20 or later
- [yt-dlp](https://github.com/yt-dlp/yt-dlp)
- [FFmpeg](https://ffmpeg.org/)

## Starting the server

Run one of the following commands from the project directory, then open `http://<server-IP>:3000` in a browser.

### Linux

```bash
node server.js
```

### Windows

```powershell
npm start
```

*Generative AI was used in the development of this application.*
