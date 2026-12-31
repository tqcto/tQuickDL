import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { isIP } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	createHash,
	randomBytes,
	randomUUID,
	scrypt as scryptCallback,
	timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const projectDir = path.dirname(fileURLToPath(import.meta.url));
const downloadsDir = path.join(projectDir, "downloads");
const stateDir = path.join(projectDir, "data");
const stateFile = path.join(stateDir, "state.json");
const authFile = path.join(stateDir, "auth.json");
const host = "0.0.0.0";
const port = Number(process.env.PORT || 3000);
const maxBodyBytes = 16 * 1024;
const maxConcurrentJobs = 2;
const clientTimeoutMs = 90_000;
const heartbeatPersistIntervalMs = 30_000;
const sessionLifetimeMs = 30 * 24 * 60 * 60 * 1000;
const sessionCookieName = "tquickdl_session";
const legacyClientCookieName = "tquickdl-legacy-client-id";
const secureCookies = process.env.COOKIE_SECURE === "1";
const maxAuthAttempts = 10;
const authRateWindowMs = 15 * 60 * 1000;
const scrypt = promisify(scryptCallback);

const ytDlpBin = process.env.YT_DLP_BIN || "yt-dlp";
const ffmpegBin = process.env.FFMPEG_BIN || "ffmpeg";

const updateIntervalMs = 60 * 60 * 1000; // 1時間ごとに定期確認
const updateCooldownMs = 10 * 60 * 1000; // アクセス時確認のクールダウン（10分）
const updateTimeoutMs = 30_000;
const probeTimeoutMs = 25_000;

const mediaExtensions = new Set([
	".mp4", ".m4v", ".mkv", ".webm", ".mov", ".avi",
	".mp3", ".m4a", ".aac", ".flac", ".ogg", ".opus", ".wav",
]);

const LOSSLESS_AUDIO_CODECS = new Set([
	"flac",
	"alac",
	"wav",
	"pcm_s16le",
	"pcm_s24le",
	"pcm_s32le",
	"pcm_f32le",
]);
const LOSSLESS_AUDIO_EXTS = new Set([".flac", ".wav", ".aiff", ".aif", ".alac"]);
const ALLOWED_AUDIO_FORMATS = new Set(["auto", "m4a", "flac", "wav"]);
const LOSSLESS_TARGET_FORMATS = new Set(["flac", "wav"]);

const jobs = new Map();
const clients = new Map();
const accounts = new Map();
const sessions = new Map();
const authAttempts = new Map();
const pendingJobs = [];
const staticFiles = new Map([
	["/", ["index.html", "text/html; charset=utf-8"]],
	["/index.html", ["index.html", "text/html; charset=utf-8"]],
	["/index.js", ["index.js", "text/javascript; charset=utf-8"]],
	["/style.css", ["style.css", "text/css; charset=utf-8"]],
]);

mkdirSync(downloadsDir, { recursive: true });
mkdirSync(stateDir, { recursive: true });

let activeJobs = 0;
let dependencyCheck;
let stateWrite = Promise.resolve();
let authWrite = Promise.resolve();

let activeUpdatePromise = null;
let lastUpdateCheckedAt = 0;
let lastUpdateStatus = {
	checkedAt: null,
	updated: false,
	message: "未確認",
};

function sendJson(response, statusCode, data) {
	response.writeHead(statusCode, {
		"content-type": "application/json; charset=utf-8",
		"cache-control": "no-store",
		"x-content-type-options": "nosniff",
	});
	response.end(JSON.stringify(localizeResponse(data, response.locale || "en")));
}

const englishServerMessages = new Map([
	["リクエストが大きすぎます．", "The request is too large."],
	["JSON形式のリクエストを送ってください．", "Please send a valid JSON request."],
	["URLは2048文字以内で入力してください．", "The URL must be 2,048 characters or fewer."],
	["有効な動画URLを入力してください．", "Enter a valid video URL."],
	["HTTPまたはHTTPSのURLを指定してください．", "Use an HTTP or HTTPS URL."],
	["ローカルネットワーク上のURLは指定できません．", "Local network URLs are not allowed."],
	["動画解像度の上限の値が不正です．", "The video height limit is invalid."],
	["動画解像度の上限は正の整数で指定してください．", "Enter the video height limit as a positive integer."],
	["音声ビットレートの上限の値が不正です．", "The audio bitrate limit is invalid."],
	["音声ビットレートの上限は正の整数で指定してください．", "Enter the audio bitrate limit as a positive integer."],
	["対応していない音声ファイル形式です（auto / m4a / flac / wav）．", "Unsupported audio format. Use auto, m4a, flac, or wav."],
	["動画情報の取得がタイムアウトしました．", "Timed out while retrieving video information."],
	["yt-dlpが見つかりません．インストール後にターミナルを再起動してください．", "yt-dlp was not found. Install it and restart the terminal."],
	["yt-dlpを起動できませんでした．", "Could not start yt-dlp."],
	["動画メタデータのJSON解析に失敗しました．", "Could not parse the video metadata."],
	["最高画質（上限なし）", "Best video quality (no limit)"],
	["最高音質（上限なし）", "Best audio quality (no limit)"],
	["完成ファイルをdownloadsフォルダーへ移動できませんでした．", "Could not move the completed file to the downloads folder."],
	["ダウンロードに失敗しました．URLとyt-dlpの対応状況を確認してください．", "Download failed. Check the URL and yt-dlp support."],
	["ブラウザとの接続が切断されたため，ダウンロードを中止しました．", "The download was cancelled because the browser disconnected."],
	["このアプリからのリクエストのみ受け付けます．", "Requests are only accepted from this app."],
	["認証の試行回数が上限に達しました．しばらく待ってから再度お試しください．", "Too many sign-in attempts. Please wait and try again."],
	["ユーザー名は半角英数字と_の3〜32文字で入力してください．", "Username must be 3–32 characters using letters, numbers, or underscores."],
	["パスワードは12文字以上で入力してください．", "Password must be at least 12 characters."],
	["このユーザー名はすでに使用されています．", "That username is already taken."],
	["ユーザー名またはパスワードが正しくありません．", "Incorrect username or password."],
	["認証処理に失敗しました．", "Authentication failed."],
	["ブラウザーの識別情報を取得できませんでした．ページを再読み込みしてください．", "Could not identify this browser. Reload the page and try again."],
	["出力形式を選択してください．", "Select an output format."],
	["元の音声が非可逆圧縮形式のため，.flac / .wav へ変換すると品質改善にならず非推奨です．.m4a または 自動 を選択してください．", "The source audio is lossy, so converting it to .flac or .wav will not improve quality. Choose .m4a or Auto."],
	["ジョブが見つかりません．", "Job not found."],
	["完了したジョブのみ再取得できます．", "Only completed jobs can be downloaded again."],
	["ファイルはまだサーバーにあります．既存のダウンロードボタンをお使いください．", "The file is still on the server. Use its existing download button."],
	["再取得の準備に失敗しました．", "Could not prepare the job for another download."],
	["サーバー再起動によりダウンロードが中断されました．", "The download was interrupted by a server restart."],
	["動画情報の取得に失敗しました", "Could not retrieve video information"],
	["終了コード", "Exit code"],
	["未確認", "Not checked"],
]);

function getRequestLocale(request) {
	const explicitLocale = request.headers["x-ui-language"];
	if (explicitLocale === "ja" || explicitLocale === "en") return explicitLocale;
	const acceptedLanguage = String(request.headers["accept-language"] || "").split(",")[0].trim();
	return /^ja(?:-|$)/i.test(acceptedLanguage) ? "ja" : "en";
}

function translateServerText(value) {
	if (englishServerMessages.has(value)) return englishServerMessages.get(value);
	let match = value.match(/^動画情報の取得に失敗しました（終了コード: (\d+)）．$/);
	if (match) return `Could not retrieve video information (exit code: ${match[1]}).`;
	match = value.match(/^動画解像度の上限は(\d+)〜(\d+)の範囲で指定してください．$/);
	if (match) return `Video height limit must be between ${match[1]} and ${match[2]}.`;
	match = value.match(/^音声ビットレートの上限は(\d+)〜(\d+)の範囲で指定してください．$/);
	if (match) return `Audio bitrate limit must be between ${match[1]} and ${match[2]}.`;
	match = value.match(/^動画解像度の上限: (\d+)p（上限 (\d+)p）$/);
	if (match) return `${match[1]}p (max ${match[2]}p)`;
	match = value.match(/^音声の上限: (\d+)kbps（上限 (\d+)kbps）$/);
	if (match) return `${match[1]} kbps (max ${match[2]} kbps)`;
	match = value.match(/^(\d+)p（上限 (\d+)p）$/);
	if (match) return `${match[1]}p (max ${match[2]}p)`;
	match = value.match(/^(\d+)kbps（上限 (\d+)kbps）$/);
	if (match) return `${match[1]} kbps (max ${match[2]} kbps)`;
	if (value === "自動（元形式を維持）") return "Auto (keep source format)";
	if (value === "最高画質（上限なし）") return "Best video quality (no limit)";
	if (value === "最高音質（上限なし）") return "Best audio quality (no limit)";
	return value;
}

function localizeResponse(value, locale, property = "") {
	if (locale !== "en") return value;
	if (typeof value === "string") {
		return ["error", "label", "message"].includes(property) ? translateServerText(value) : value;
	}
	if (Array.isArray(value)) return value.map((item) => localizeResponse(item, locale));
	if (value && typeof value === "object") {
		return Object.fromEntries(Object.entries(value).map(([key, item]) => [
			key,
			localizeResponse(item, locale, key),
		]));
	}
	return value;
}

function getLegacyClientId(request) {
	const cookieValue = (request.headers.cookie || "")
		.split(";")
		.map((cookie) => cookie.trim())
		.find((cookie) => cookie.startsWith(`${legacyClientCookieName}=`))
		?.slice(legacyClientCookieName.length + 1);
	const values = [request.headers["x-legacy-client-id"], cookieValue];
	return values.find((value) =>
		typeof value === "string" &&
		/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value))
		?.toLowerCase() || null;
}

async function getRequestUser(request) {
	const account = await getAuthenticatedUser(request);
	if (account) return { ...account, isGuest: false };
	const clientId = getLegacyClientId(request);
	return clientId ? { id: clientId, isGuest: true } : null;
}

function ownsJob(job, user) {
	return user.isGuest
		? !job.ownerId && job.clientId === user.id
		: job.ownerId === user.id;
}

function hashSessionToken(token) {
	return createHash("sha256").update(token).digest("hex");
}

function getSessionToken(request) {
	const cookieHeader = request.headers.cookie || "";
	for (const cookie of cookieHeader.split(";")) {
		const separator = cookie.indexOf("=");
		if (separator < 0 || cookie.slice(0, separator).trim() !== sessionCookieName) continue;
		const value = cookie.slice(separator + 1).trim();
		return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
	}
	return null;
}

function sessionCookie(token, maxAge) {
	return `${sessionCookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secureCookies ? "; Secure" : ""}`;
}

function clearSessionCookie(response) {
	response.setHeader("set-cookie", sessionCookie("", 0));
}

function serializeAuthState() {
	return JSON.stringify({
		accounts: [...accounts.values()],
		sessions: [...sessions.entries()].map(([tokenHash, session]) => ({
			tokenHash,
			userId: session.userId,
			expiresAt: session.expiresAt,
		})),
	}, null, 2);
}

function persistAuthState() {
	const contents = serializeAuthState();
	authWrite = authWrite
		.catch((error) => console.error("認証データの前回書き込みエラー:", error))
		.then(async () => {
			const temporaryFile = `${authFile}.tmp`;
			await writeFile(temporaryFile, contents, "utf8");
			await rename(temporaryFile, authFile);
		});
	return authWrite.catch((error) => {
		console.error("認証データの保存に失敗しました:", error);
	});
}

async function restoreAuthState() {
	let saved;
	try {
		saved = JSON.parse(await readFile(authFile, "utf8"));
	} catch (error) {
		if (error.code === "ENOENT") return;
		throw new Error(`認証データを読み込めません: ${error.message}`);
	}
	if (!saved || !Array.isArray(saved.accounts) || !Array.isArray(saved.sessions)) {
		throw new Error("認証データの形式が不正です．");
	}
	for (const account of saved.accounts) {
		if (
			typeof account.id !== "string" ||
			!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(account.id) ||
			typeof account.username !== "string" ||
			!/^[A-Za-z0-9_]{3,32}$/.test(account.username) ||
			typeof account.usernameKey !== "string" ||
			account.usernameKey !== account.username.toLowerCase() ||
			typeof account.passwordSalt !== "string" ||
			!/^[\da-f]{32}$/i.test(account.passwordSalt) ||
			typeof account.passwordHash !== "string" ||
			!/^[\da-f]{128}$/i.test(account.passwordHash)
		) continue;
		accounts.set(account.id, account);
	}
	const accountIds = new Set(accounts.keys());
	const now = Date.now();
	for (const session of saved.sessions) {
		if (
			typeof session.tokenHash !== "string" ||
			!/^[\da-f]{64}$/i.test(session.tokenHash) ||
			!accountIds.has(session.userId) ||
			!Number.isFinite(session.expiresAt) ||
			session.expiresAt <= now
		) continue;
		sessions.set(session.tokenHash, {
			userId: session.userId,
			expiresAt: session.expiresAt,
		});
	}
	if (sessions.size !== saved.sessions.length) await persistAuthState();
}

async function hashPassword(password, salt = randomBytes(16)) {
	const digest = await scrypt(password, salt, 64);
	return {
		passwordSalt: salt.toString("hex"),
		passwordHash: digest.toString("hex"),
	};
}

async function passwordMatches(password, account) {
	const salt = Buffer.from(account.passwordSalt, "hex");
	const expected = Buffer.from(account.passwordHash, "hex");
	const actual = await scrypt(password, salt, expected.length);
	return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function checkAuthRateLimit(request) {
	const address = request.socket.remoteAddress || "unknown";
	const now = Date.now();
	let record = authAttempts.get(address);
	if (!record || now - record.startedAt >= authRateWindowMs) {
		record = { startedAt: now, count: 0 };
		authAttempts.set(address, record);
	}
	record.count += 1;
	return record.count <= maxAuthAttempts;
}

async function getAuthenticatedUser(request) {
	const token = getSessionToken(request);
	if (!token) return null;
	const tokenHash = hashSessionToken(token);
	const session = sessions.get(tokenHash);
	if (!session) return null;
	if (session.expiresAt <= Date.now()) {
		sessions.delete(tokenHash);
		persistAuthState();
		return null;
	}
	return accounts.get(session.userId) || null;
}

function createSession(userId) {
	const token = randomBytes(32).toString("base64url");
	const expiresAt = Date.now() + sessionLifetimeMs;
	sessions.set(hashSessionToken(token), { userId, expiresAt });
	return { token, expiresAt };
}

function recordClientHeartbeat(clientId) {
	const now = Date.now();
	let client = clients.get(clientId);
	if (!client) {
		client = { lastSeenAt: now, lastPersistedAt: 0, cleanedAt: null, activeDownloads: 0 };
		clients.set(clientId, client);
	}
	client.lastSeenAt = now;
	client.cleanedAt = null;
	if (now - client.lastPersistedAt >= heartbeatPersistIntervalMs) {
		client.lastPersistedAt = now;
		persistState();
	}
}

async function claimLegacyJobs(userId, legacyClientId) {
	if (!legacyClientId) return 0;
	let claimed = 0;
	for (const job of jobs.values()) {
		if (!job.ownerId && job.clientId === legacyClientId) {
			job.ownerId = userId;
			job.clientId = null;
			claimed += 1;
		}
	}
	const legacyPresence = clients.get(legacyClientId);
	clients.delete(legacyClientId);
	if (legacyPresence && !clients.has(userId)) {
		clients.set(userId, legacyPresence);
	}
	recordClientHeartbeat(userId);
	if (claimed > 0) await persistState();
	return claimed;
}

function serializedState() {
	return JSON.stringify({
		clients: [...clients.entries()].map(([id, client]) => ({
			id,
			lastSeenAt: client.lastSeenAt,
			lastPersistedAt: client.lastPersistedAt,
			cleanedAt: client.cleanedAt,
		})),
		jobs: [...jobs.values()].map((job) => ({
			id: job.id,
			ownerId: job.ownerId || null,
			clientId: job.clientId,
			url: job.url,
			title: job.title,
			analysis: job.analysis || null,
			mediaType: job.mediaType,
			audioFormat: job.audioFormat,
			videoSpec: job.videoSpec,
			audioSpec: job.audioSpec,
			status: job.status,
			progress: job.progress,
			fileName: job.fileName,
			error: job.error,
			downloaded: job.downloaded,
		})),
	}, null, 2);
}

function persistState() {
	const contents = serializedState();
	stateWrite = stateWrite
		.catch((error) => console.error("保存状態の前回書き込みエラー:", error))
		.then(async () => {
			const temporaryFile = `${stateFile}.tmp`;
			await writeFile(temporaryFile, contents, "utf8");
			await rename(temporaryFile, stateFile);
		});
	return stateWrite.catch((error) => {
		console.error("ジョブ履歴の保存に失敗しました:", error);
	});
}

async function restoreState() {
	let saved;
	try {
		saved = JSON.parse(await readFile(stateFile, "utf8"));
	} catch (error) {
		if (error.code === "ENOENT") return;
		throw new Error(`ジョブ履歴を読み込めません: ${error.message}`);
	}

	if (!saved || !Array.isArray(saved.clients) || !Array.isArray(saved.jobs)) {
		throw new Error("ジョブ履歴の形式が不正です．");
	}
	for (const client of saved.clients) {
		if (
			typeof client.id !== "string" ||
			!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(client.id) ||
			!Number.isFinite(client.lastSeenAt)
		) continue;
		clients.set(client.id.toLowerCase(), {
			lastSeenAt: client.lastSeenAt,
			lastPersistedAt: Number.isFinite(client.lastPersistedAt) ? client.lastPersistedAt : client.lastSeenAt,
			cleanedAt: Number.isFinite(client.cleanedAt) ? client.cleanedAt : null,
			activeDownloads: 0,
		});
	}
	for (const savedJob of saved.jobs) {
		const ownerId = typeof savedJob.ownerId === "string" &&
			/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(savedJob.ownerId)
			? savedJob.ownerId.toLowerCase()
			: null;
		const legacyClientId = typeof savedJob.clientId === "string" &&
			/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(savedJob.clientId)
			? savedJob.clientId.toLowerCase()
			: null;
		if (
			typeof savedJob.id !== "string" ||
			!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(savedJob.id) ||
			(!ownerId && !legacyClientId) ||
			typeof savedJob.url !== "string" ||
			!["queued", "downloading", "cancelling", "cancelled", "complete", "failed"].includes(savedJob.status) ||
			(savedJob.fileName != null &&
				(typeof savedJob.fileName !== "string" || path.basename(savedJob.fileName) !== savedJob.fileName))
		) continue;
		const job = {
			...savedJob,
			ownerId,
			clientId: ownerId ? null : legacyClientId,
			outputDir: path.join(downloadsDir, ".jobs", savedJob.id),
			progress: Number.isFinite(savedJob.progress) ? savedJob.progress : 0,
			downloaded: Boolean(savedJob.downloaded),
			child: null,
			finished: true,
		};
		if (["queued", "downloading", "cancelling"].includes(job.status)) {
			job.status = "failed";
			job.error = "サーバー再起動によりダウンロードが中断されました．";
		}
		jobs.set(job.id, job);
	}
	await persistState();
}

function getRequestOrigin(request) {
	const hostHeader = request.headers.host;
	if (hostHeader) {
		return `http://${hostHeader}`;
	}
	return `http://localhost:${port}`;
}

function isAllowedOrigin(request) {
	const originHeader = request.headers.origin;
	const hostHeader = request.headers.host;
	if (!originHeader || !hostHeader) return false;

	try {
		const parsedOrigin = new URL(originHeader);
		return parsedOrigin.host === hostHeader;
	} catch {
		return false;
	}
}

function readJson(request) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		let size = 0;
		request.on("data", (chunk) => {
			size += chunk.length;
			if (size > maxBodyBytes) {
				const error = new Error("リクエストが大きすぎます．");
				error.statusCode = 413;
				reject(error);
				request.destroy();
				return;
			}
			chunks.push(chunk);
		});
		request.on("end", () => {
			try {
				resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
			} catch {
				const error = new Error("JSON形式のリクエストを送ってください．");
				error.statusCode = 400;
				reject(error);
			}
		});
		request.on("error", reject);
	});
}

function validateMediaUrl(value) {
	if (typeof value !== "string" || value.length > 2048) {
		throw new Error("URLは2048文字以内で入力してください．");
	}

	let url;
	try {
		url = new URL(value);
	} catch {
		throw new Error("有効な動画URLを入力してください．");
	}

	const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
	if (!(["http:", "https:"].includes(url.protocol)) || url.username || url.password) {
		throw new Error("HTTPまたはHTTPSのURLを指定してください．");
	}
	if (
		hostname === "localhost" ||
		hostname.endsWith(".localhost") ||
		hostname.endsWith(".local") ||
		isIP(hostname)
	) {
		throw new Error("ローカルネットワーク上のURLは指定できません．");
	}

	return url.href;
}

function parsePositiveIntInRange(value, min, max, label) {
	if (typeof value !== "string" && typeof value !== "number") {
		throw new Error(`${label}の値が不正です．`);
	}
	const raw = String(value).trim();
	if (!/^\d+$/.test(raw)) {
		throw new Error(`${label}は正の整数で指定してください．`);
	}
	const num = Number.parseInt(raw, 10);
	if (!Number.isSafeInteger(num) || num < min || num > max) {
		throw new Error(`${label}は${min}〜${max}の範囲で指定してください．`);
	}
	return num;
}

function normalizeVideoQualityInput(value) {
	if (value === undefined || value === null || value === "" || value === "original") {
		return { mode: "original", maxHeight: null };
	}
	const str = String(value).trim().toLowerCase();
	if (str === "original" || str === "best") {
		return { mode: "original", maxHeight: null };
	}
	const digits = str.endsWith("p") ? str.slice(0, -1) : str;
	const maxHeight = parsePositiveIntInRange(digits, 144, 4320, "動画解像度の上限");
	return { mode: "max", maxHeight };
}

function normalizeAudioQualityInput(value) {
	if (value === undefined || value === null || value === "" || value === "best" || value === "original") {
		return { mode: "best", maxKbps: null };
	}
	const str = String(value).trim().toLowerCase();
	if (str === "best" || str === "original") {
		return { mode: "best", maxKbps: null };
	}
	const digits = str.endsWith("kbps")
		? str.slice(0, -4)
		: (str.endsWith("k") ? str.slice(0, -1) : str);
	const maxKbps = parsePositiveIntInRange(digits, 32, 512, "音声ビットレートの上限");
	return { mode: "max", maxKbps };
}

function normalizeAudioFormatInput(value) {
	if (value === undefined || value === null || value === "") {
		return "auto";
	}
	const normalized = String(value).trim().toLowerCase().replace(/^\./, "");
	if (!ALLOWED_AUDIO_FORMATS.has(normalized)) {
		throw new Error("対応していない音声ファイル形式です（auto / m4a / flac / wav）．");
	}
	return normalized;
}

function isLosslessAudioFormat(fmt) {
	const acodec = String(fmt?.acodec || "").toLowerCase();
	const ext = String(fmt?.ext || "").toLowerCase();
	if (!acodec || acodec === "none") return false;
	if (LOSSLESS_AUDIO_CODECS.has(acodec) || acodec.startsWith("pcm_")) return true;
	const normalizedExt = ext.startsWith(".") ? ext : `.${ext}`;
	if (LOSSLESS_AUDIO_EXTS.has(normalizedExt)) return true;
	return false;
}

function detectHasLosslessAudio(info) {
	const formats = Array.isArray(info?.formats) ? info.formats : [];
	return formats.some((fmt) => isLosslessAudioFormat(fmt));
}

function runYtDlpUpdate() {
	return new Promise((resolve) => {
		const child = spawn(ytDlpBin, ["-U"], { windowsHide: true });
		let output = "";
		let timedOut = false;

		const timer = setTimeout(() => {
			timedOut = true;
			child.kill("SIGTERM");
		}, updateTimeoutMs);

		child.stdout.on("data", (chunk) => {
			output += chunk.toString("utf8");
		});
		child.stderr.on("data", (chunk) => {
			output += chunk.toString("utf8");
		});

		child.on("error", (err) => {
			clearTimeout(timer);
			resolve({
				ok: false,
				updated: false,
				message: `更新確認に失敗しました: ${err.message}`,
			});
		});

		child.on("close", (code) => {
			clearTimeout(timer);
			const text = output.trim();
			if (timedOut) {
				resolve({
					ok: false,
					updated: false,
					message: "更新確認がタイムアウトしました．",
				});
				return;
			}
			const updated = /Updating to |Updated yt-dlp to /i.test(text);
			resolve({
				ok: code === 0,
				updated,
				message: text.split(/\r?\n/).filter(Boolean).pop()
					|| (code === 0 ? "最新状態です．" : `終了コード: ${code}`),
			});
		});
	});
}

async function checkYtDlpUpdate({ force = false } = {}) {
	if (activeUpdatePromise) {
		return activeUpdatePromise;
	}

	const now = Date.now();
	if (!force && now - lastUpdateCheckedAt < updateCooldownMs) {
		return lastUpdateStatus;
	}

	lastUpdateCheckedAt = now;
	activeUpdatePromise = (async () => {
		try {
			const result = await runYtDlpUpdate();
			lastUpdateStatus = {
				checkedAt: new Date(now).toISOString(),
				updated: result.updated,
				message: result.message,
			};
			return lastUpdateStatus;
		} finally {
			activeUpdatePromise = null;
		}
	})();

	return activeUpdatePromise;
}

function triggerBackgroundUpdateOnAccess() {
	checkYtDlpUpdate({ force: false }).catch((err) => {
		console.error("アクセス時yt-dlp更新確認エラー:", err);
	});
}

function startPeriodicUpdateCheck() {
	const timer = setInterval(() => {
		checkYtDlpUpdate({ force: true }).catch((err) => {
			console.error("定期yt-dlp更新エラー:", err);
		});
	}, updateIntervalMs);

	timer.unref?.();
	return timer;
}

function fetchMediaInfoJson(url) {
	return new Promise((resolve, reject) => {
		const child = spawn(
			ytDlpBin,
			["-J", "--no-playlist", "--no-warnings", url],
			{ windowsHide: true },
		);

		let stdout = "";
		let stderr = "";
		let timedOut = false;

		const timer = setTimeout(() => {
			timedOut = true;
			child.kill("SIGKILL");
			reject(new Error("動画情報の取得がタイムアウトしました．"));
		}, probeTimeoutMs);

		child.stdout.on("data", (chunk) => {
			stdout += chunk.toString("utf8");
		});
		child.stderr.on("data", (chunk) => {
			stderr += chunk.toString("utf8");
		});

		child.on("error", (err) => {
			clearTimeout(timer);
			if (err.code === "ENOENT") {
				reject(new Error("yt-dlpが見つかりません．インストール後にターミナルを再起動してください．"));
			} else {
				reject(new Error("yt-dlpを起動できませんでした．"));
			}
		});

		child.on("close", (code) => {
			clearTimeout(timer);
			if (timedOut) return;
			if (code !== 0) {
				const detail = stderr.trim().split(/\r?\n/).filter(Boolean).pop();
				reject(new Error(detail || `動画情報の取得に失敗しました（終了コード: ${code}）．`));
				return;
			}
			try {
				resolve(JSON.parse(stdout));
			} catch {
				reject(new Error("動画メタデータのJSON解析に失敗しました．"));
			}
		});
	});
}

function extractAvailableQualities(info) {
	const formats = Array.isArray(info?.formats) ? info.formats : [];
	const heightSet = new Set();
	const audioKbpsSet = new Set();

	for (const fmt of formats) {
		if (typeof fmt.height === "number" && fmt.height > 0 && fmt.vcodec && fmt.vcodec !== "none") {
			heightSet.add(fmt.height);
		}

		const hasAudio = fmt.acodec && fmt.acodec !== "none";
		const isAudioOnly = hasAudio && (!fmt.vcodec || fmt.vcodec === "none");
		const rawRate = typeof fmt.abr === "number" && fmt.abr > 0
			? fmt.abr
			: (isAudioOnly && typeof fmt.tbr === "number" && fmt.tbr > 0 ? fmt.tbr : null);

		if (rawRate) {
			audioKbpsSet.add(Math.round(rawRate));
		}
	}

	const heights = [...heightSet].sort((a, b) => b - a);
	const audioBitrates = [...audioKbpsSet].sort((a, b) => b - a);

	return {
		title: info?.title || "",
		duration: typeof info?.duration === "number" ? info.duration : null,
		hasLosslessAudio: detectHasLosslessAudio(info),
		videoOptions: [
			...heights.map((h) => ({
				value: String(h),
				label: `${h}p（上限 ${h}p）`,
				height: h,
			})),
			{
				value: "original",
				label: "最高画質（上限なし）",
				height: null,
			},
		],
		audioOptions: [
			...audioBitrates.map((kbps) => ({
				value: String(kbps),
				label: `${kbps}kbps（上限 ${kbps}kbps）`,
				kbps,
			})),
			{
				value: "best",
				label: "最高音質（上限なし）",
				kbps: null,
			},
		],
	};
}

function normalizeSavedAnalysis(value, fallbackTitle) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	const cleanOptions = (options, key) => (Array.isArray(options) ? options : [])
		.slice(0, 100)
		.filter((option) => option && typeof option.value === "string" && typeof option.label === "string")
		.map((option) => ({
			value: option.value.slice(0, 32),
			label: option.label.slice(0, 120),
			[key]: typeof option[key] === "number" && Number.isFinite(option[key]) ? option[key] : null,
		}));
	return {
		title: typeof value.title === "string" ? value.title.slice(0, 500) : fallbackTitle,
		duration: typeof value.duration === "number" && Number.isFinite(value.duration) && value.duration >= 0
			? value.duration
			: null,
		hasLosslessAudio: Boolean(value.hasLosslessAudio),
		videoOptions: cleanOptions(value.videoOptions, "height"),
		audioOptions: cleanOptions(value.audioOptions, "kbps"),
	};
}

function publicJob(job) {
	return {
		id: job.id,
		analysis: job.analysis || null,
		url: job.url,
		title: job.title,
		mediaType: job.mediaType,
		audioFormat: job.audioFormat,
		videoSpec: job.videoSpec,
		audioSpec: job.audioSpec,
		status: job.status,
		progress: job.progress,
		fileName: job.fileName,
		error: job.error,
		downloaded: Boolean(job.downloaded),
		downloadUrl: job.status === "complete" && job.fileName &&
			path.basename(job.fileName) === job.fileName &&
			existsSync(path.join(downloadsDir, job.fileName))
			? `/downloads/${encodeURIComponent(job.fileName)}?jobId=${encodeURIComponent(job.id)}`
			: null,
	};
}

function isDownloadPath(pathname) {
	const root = `${downloadsDir}${path.sep}`;
	return pathname.startsWith(root);
}

function buildYtDlpArgs(job) {
	const outputTemplate = path.join(job.outputDir, "%(title).120B.%(ext)s");
	const args = [
		"--no-playlist",
		"--newline",
		"--no-warnings",
		"--print",
		"after_move:filepath",
		"--output",
		outputTemplate,
	];

	const maxAudioKbps = job.audioSpec.mode === "max" ? job.audioSpec.maxKbps : null;
	const audioSelector = maxAudioKbps
		? `bestaudio[abr<=${maxAudioKbps}]/bestaudio`
		: "bestaudio";

	if (job.mediaType === "audio") {
		if (job.audioFormat === "flac" || job.audioFormat === "wav") {
			const losslessSelector = maxAudioKbps
				? `bestaudio[acodec^=flac][abr<=${maxAudioKbps}]/bestaudio[acodec^=pcm][abr<=${maxAudioKbps}]/bestaudio[acodec^=flac]/bestaudio[acodec^=pcm]/bestaudio`
				: "bestaudio[acodec^=flac]/bestaudio[acodec^=pcm]/bestaudio";
			args.push(
				"--format",
				losslessSelector,
				"--extract-audio",
				"--audio-format",
				job.audioFormat,
				"--audio-quality",
				"0",
			);
		} else if (job.audioFormat === "m4a") {
			const m4aSelector = maxAudioKbps
				? `bestaudio[ext=m4a][abr<=${maxAudioKbps}]/bestaudio[abr<=${maxAudioKbps}]/bestaudio[ext=m4a]/bestaudio`
				: "bestaudio[ext=m4a]/bestaudio";
			args.push(
				"--format",
				m4aSelector,
				"--extract-audio",
				"--audio-format",
				"m4a",
				"--audio-quality",
				"0",
			);
		} else {
			// "auto": 元の音声ストリームをそのまま維持
			args.push("--format", audioSelector);
		}
	} else {
		const maxHeight = job.videoSpec.mode === "max" ? job.videoSpec.maxHeight : null;
		const format = maxHeight
			? `bestvideo[height<=${maxHeight}]+${audioSelector}/best[height<=${maxHeight}]/bestvideo+${audioSelector}/best`
			: `bestvideo+${audioSelector}/best`;
		args.push("--format", format);
	}

	args.push(job.url);
	return args;
}

function processOutputLine(job, line) {
	const trimmedLine = line.trim();
	const progressMatch = trimmedLine.match(/\b(\d{1,3}(?:\.\d+)?)%/);
	if (progressMatch) {
		job.progress = Math.min(99, Math.max(job.progress, Number(progressMatch[1])));
	}

	const outputPath = path.resolve(trimmedLine);
	if (
		outputPath.startsWith(`${job.outputDir}${path.sep}`) &&
		mediaExtensions.has(path.extname(outputPath).toLowerCase()) &&
		existsSync(outputPath) &&
		statSync(outputPath).isFile()
	) {
		job.outputPath = outputPath;
	}
}

function consumeOutput(job, stream, chunk) {
	stream.buffer += chunk.toString("utf8");
	for (const match of stream.buffer.matchAll(/\[download\]\s+(\d{1,3}(?:\.\d+)?)%/g)) {
		job.progress = Math.min(99, Math.max(job.progress, Number(match[1])));
	}
	const lines = stream.buffer.split(/\r\n|\n|\r/);
	stream.buffer = lines.pop() || "";
	for (const line of lines) processOutputLine(job, line);
	job.lastOutput = `${job.lastOutput}\n${chunk.toString("utf8")}`.slice(-3000);
}

function flushOutput(job, stream) {
	if (stream.buffer) processOutputLine(job, stream.buffer);
	stream.buffer = "";
}

async function findJobOutput(job) {
	if (
		job.outputPath &&
		mediaExtensions.has(path.extname(job.outputPath).toLowerCase()) &&
		existsSync(job.outputPath)
	) return job.outputPath;
	const entries = await readdir(job.outputDir, { withFileTypes: true }).catch(() => []);
	const candidates = await Promise.all(entries
		.filter((entry) => entry.isFile() && mediaExtensions.has(path.extname(entry.name).toLowerCase()))
		.map(async (entry) => {
			const filePath = path.join(job.outputDir, entry.name);
			return { filePath, modifiedAt: (await stat(filePath)).mtimeMs };
		}));
	candidates.sort((left, right) => right.modifiedAt - left.modifiedAt);
	return candidates[0]?.filePath || null;
}

async function moveOutputToDownloads(outputPath) {
	const parsedPath = path.parse(outputPath);
	let fileName = parsedPath.base;
	let destination = path.join(downloadsDir, fileName);
	let suffix = 1;
	while (existsSync(destination)) {
		fileName = `${parsedPath.name} (${suffix})${parsedPath.ext}`;
		destination = path.join(downloadsDir, fileName);
		suffix += 1;
	}
	await rename(outputPath, destination);
	return fileName;
}

function finishJob(job, status, error = null) {
	if (job.finished) return;
	job.finished = true;
	job.child = null;
	job.status = status;
	job.error = error;
	if (status === "complete") job.progress = 100;
	if (job.removeWhenFinished) jobs.delete(job.id);
	persistState();
	activeJobs = Math.max(0, activeJobs - 1);
	startPendingJobs();
}

function startJob(job) {
	activeJobs += 1;
	job.status = "downloading";
	persistState();
	mkdirSync(job.outputDir, { recursive: true });
	const child = spawn(ytDlpBin, buildYtDlpArgs(job), {
		cwd: downloadsDir,
		windowsHide: true,
	});
	job.child = child;
	const stdout = { buffer: "" };
	const stderr = { buffer: "" };
	child.stdout.on("data", (chunk) => consumeOutput(job, stdout, chunk));
	child.stderr.on("data", (chunk) => consumeOutput(job, stderr, chunk));
	child.on("error", (error) => {
		const message = error.code === "ENOENT"
			? "yt-dlpが見つかりません．インストール後にターミナルを再起動してください．"
			: "yt-dlpを起動できませんでした．";
		rm(job.outputDir, { recursive: true, force: true }).finally(() => finishJob(job, "failed", message));
	});
	child.on("close", async (code) => {
		if (job.finished) return;
		flushOutput(job, stdout);
		flushOutput(job, stderr);
		if (job.status === "cancelling") {
			await rm(job.outputDir, { recursive: true, force: true });
			finishJob(job, "cancelled");
		} else {
			const outputPath = await findJobOutput(job);
			if (outputPath) {
				try {
					job.fileName = await moveOutputToDownloads(outputPath);
					await rm(job.outputDir, { recursive: true, force: true });
					finishJob(job, "complete");
				} catch {
					finishJob(job, "failed", "完成ファイルをdownloadsフォルダーへ移動できませんでした．");
				}
			} else {
				await rm(job.outputDir, { recursive: true, force: true });
				const detail = job.lastOutput.trim().split(/\r?\n/).filter(Boolean).pop();
				finishJob(job, "failed", detail || (code === 0
					? "yt-dlpは終了しましたが，完成した動画・音声ファイルが見つかりませんでした．"
					: "ダウンロードに失敗しました．URLとyt-dlpの対応状況を確認してください．"));
			}
		}
	});
}

function startPendingJobs() {
	while (activeJobs < maxConcurrentJobs && pendingJobs.length > 0) {
		const job = pendingJobs.shift();
		if (job.status === "queued") startJob(job);
	}
}

async function cleanupDisconnectedClient(clientId, client) {
	if (
		client.activeDownloads > 0 ||
		Date.now() - client.lastSeenAt < clientTimeoutMs ||
		client.cleanedAt >= client.lastSeenAt
	) return;

	for (const job of jobs.values()) {
		if ((job.ownerId || job.clientId) !== clientId) continue;
		if (job.status === "queued") {
			const pendingIndex = pendingJobs.indexOf(job);
			if (pendingIndex !== -1) pendingJobs.splice(pendingIndex, 1);
			job.finished = true;
			job.status = "cancelled";
			job.error = "ブラウザとの接続が切断されたため，ダウンロードを中止しました．";
		} else if (job.status === "downloading" || job.status === "cancelling") {
			job.status = "cancelling";
			if (job.child) {
				job.child.kill();
			} else {
				job.finished = true;
				job.status = "cancelled";
				job.error = "ブラウザとの接続が切断されたため，ダウンロードを中止しました．";
			}
		} else if (job.status === "complete" && job.fileName) {
			if (path.basename(job.fileName) === job.fileName) {
				await rm(path.join(downloadsDir, job.fileName), { force: true });
			}
		}
		await rm(job.outputDir, { recursive: true, force: true });
	}

	client.cleanedAt = Date.now();
	await persistState();
}

function startClientCleanup() {
	const timer = setInterval(() => {
		for (const [clientId, client] of clients) {
			cleanupDisconnectedClient(clientId, client).catch((error) => {
				console.error(`切断されたブラウザのファイル削除に失敗しました (${clientId}):`, error);
			});
		}
	}, 15_000);
	timer.unref?.();
	return timer;
}

function checkBinary(command, args) {
	return new Promise((resolve) => {
		const child = spawn(command, args, { windowsHide: true });
		const timer = setTimeout(() => {
			child.kill();
			resolve(false);
		}, 15000);
		child.on("error", () => {
			clearTimeout(timer);
			resolve(false);
		});
		child.on("close", (code) => {
			clearTimeout(timer);
			resolve(code === 0);
		});
	});
}

async function getDependencies() {
	if (!dependencyCheck) {
		dependencyCheck = Promise.all([
			checkBinary(ytDlpBin, ["--version"]),
			checkBinary(ffmpegBin, ["-version"]),
		]).then(([ytDlp, ffmpeg]) => ({ ytDlp, ffmpeg }));
	}
	return dependencyCheck;
}

function serveStatic(pathname, response) {
	const entry = staticFiles.get(pathname);
	if (!entry) return false;
	const [fileName, contentType] = entry;
	response.writeHead(200, {
		"content-type": contentType,
		"cache-control": "no-cache",
		"x-content-type-options": "nosniff",
	});
	createReadStream(path.join(projectDir, fileName)).pipe(response);
	return true;
}

const server = createServer(async (request, response) => {
	response.locale = getRequestLocale(request);
	const requestUrl = new URL(request.url || "/", getRequestOrigin(request));
	const pathname = requestUrl.pathname;

	if (
		request.method === "POST" &&
		(pathname === "/api/auth/register" || pathname === "/api/auth/login")
	) {
		if (!isAllowedOrigin(request)) {
			sendJson(response, 403, { error: "このアプリからのリクエストのみ受け付けます．" });
			return;
		}
		if (!checkAuthRateLimit(request)) {
			sendJson(response, 429, { error: "認証の試行回数が上限に達しました．しばらく待ってから再度お試しください．" });
			return;
		}
		try {
			const body = await readJson(request);
			const username = typeof body.username === "string" ? body.username.trim() : "";
			const usernameKey = username.toLowerCase();
			const password = typeof body.password === "string" ? body.password : "";
			if (!/^[A-Za-z0-9_]{3,32}$/.test(username)) {
				throw Object.assign(new Error("ユーザー名は半角英数字と_の3〜32文字で入力してください．"), { statusCode: 400 });
			}
			const legacyClientId = getLegacyClientId(request);
			let account;
			if (pathname === "/api/auth/register") {
				if (password.length < 12 || Buffer.byteLength(password, "utf8") > 1024) {
					throw Object.assign(new Error("パスワードは12文字以上で入力してください．"), { statusCode: 400 });
				}
				if ([...accounts.values()].some((item) => item.usernameKey === usernameKey)) {
					sendJson(response, 409, { error: "このユーザー名はすでに使用されています．" });
					return;
				}
				const passwordData = await hashPassword(password);
				if ([...accounts.values()].some((item) => item.usernameKey === usernameKey)) {
					sendJson(response, 409, { error: "このユーザー名はすでに使用されています．" });
					return;
				}
				account = {
					id: randomUUID(),
					username,
					usernameKey,
					...passwordData,
					createdAt: new Date().toISOString(),
				};
				accounts.set(account.id, account);
				await persistAuthState();
				await claimLegacyJobs(account.id, legacyClientId);
			} else {
				const candidate = [...accounts.values()].find((item) => item.usernameKey === usernameKey);
				if (candidate && password.length <= 1024 && await passwordMatches(password, candidate)) {
					account = candidate;
				} else {
					await scrypt(password.slice(0, 1024), Buffer.alloc(16), 64);
					sendJson(response, 401, { error: "ユーザー名またはパスワードが正しくありません．" });
					return;
				}
				await claimLegacyJobs(account.id, legacyClientId);
			}

			recordClientHeartbeat(account.id);
			const session = createSession(account.id);
			await persistAuthState();
			response.setHeader("set-cookie", sessionCookie(session.token, Math.floor(sessionLifetimeMs / 1000)));
			sendJson(response, pathname.endsWith("/register") ? 201 : 200, {
				ok: true,
				user: { username: account.username },
			});
		} catch (error) {
			if (error.statusCode) {
				sendJson(response, error.statusCode, { error: error.message });
			} else {
				console.error("アカウント認証処理に失敗しました:", error);
				sendJson(response, 500, { error: "認証処理に失敗しました．" });
			}
		}
		return;
	}

	if (request.method === "GET" && pathname === "/api/auth/session") {
		const user = await getAuthenticatedUser(request);
		if (!user) {
			clearSessionCookie(response);
			sendJson(response, 200, { user: null });
		} else {
			sendJson(response, 200, { user: { username: user.username } });
		}
		return;
	}

	if (request.method === "POST" && pathname === "/api/auth/logout") {
		if (!isAllowedOrigin(request)) {
			sendJson(response, 403, { error: "このアプリからのリクエストのみ受け付けます．" });
			return;
		}
		const token = getSessionToken(request);
		if (token) {
			sessions.delete(hashSessionToken(token));
			await persistAuthState();
		}
		clearSessionCookie(response);
		sendJson(response, 200, { ok: true });
		return;
	}

	const protectedPath = pathname === "/api/heartbeat" ||
		pathname === "/api/jobs" ||
		pathname.startsWith("/api/jobs/") ||
		pathname === "/api/downloads" ||
		pathname === "/api/probe" ||
		pathname.startsWith("/downloads/");
	const user = protectedPath ? await getRequestUser(request) : null;
	if (protectedPath && !user) {
		clearSessionCookie(response);
		sendJson(response, 400, { error: "ブラウザーの識別情報を取得できませんでした．ページを再読み込みしてください．" });
		return;
	}

	if (request.method === "POST" && pathname === "/api/heartbeat") {
		if (!isAllowedOrigin(request)) {
			sendJson(response, 403, { error: "このアプリからのリクエストのみ受け付けます．" });
			return;
		}
		recordClientHeartbeat(user.id);
		sendJson(response, 200, { ok: true });
		return;
	}

	if (request.method === "GET" && pathname === "/api/jobs") {
		recordClientHeartbeat(user.id);
		sendJson(response, 200, {
			jobs: [...jobs.values()]
				.filter((job) => ownsJob(job, user))
				.map(publicJob),
		});
		return;
	}

	if (request.method === "GET" && (pathname === "/" || pathname === "/index.html" || pathname === "/api/health")) {
		triggerBackgroundUpdateOnAccess();
	}

	if (request.method === "GET" && pathname === "/api/health") {
		sendJson(response, 200, {
			ok: true,
			dependencies: await getDependencies(),
			ytDlpUpdate: lastUpdateStatus,
		});
		return;
	}

	if (request.method === "POST" && pathname === "/api/probe") {
		if (!isAllowedOrigin(request)) {
			sendJson(response, 403, { error: "このアプリからのリクエストのみ受け付けます．" });
			return;
		}

		try {
			recordClientHeartbeat(user.id);
			const body = await readJson(request);
			const url = validateMediaUrl(body.url);
			const info = await fetchMediaInfoJson(url);
			sendJson(response, 200, extractAvailableQualities(info));
		} catch (error) {
			sendJson(response, error.statusCode || 400, { error: error.message });
		}
		return;
	}

	if (request.method === "POST" && pathname === "/api/downloads") {
		if (!isAllowedOrigin(request)) {
			sendJson(response, 403, { error: "このアプリからのリクエストのみ受け付けます．" });
			return;
		}
		recordClientHeartbeat(user.id);

		try {
			const body = await readJson(request);
			if (!["video", "audio"].includes(body.mediaType)) {
				throw new Error("出力形式を選択してください．");
			}

			const url = validateMediaUrl(body.url);
			const audioFormat = body.mediaType === "audio"
				? normalizeAudioFormatInput(body.audioFormat)
				: "auto";
			const audioSpec = normalizeAudioQualityInput(body.audioQuality);
			const videoSpec = body.mediaType === "video"
				? normalizeVideoQualityInput(body.videoQuality)
				: { mode: "original", maxHeight: null };
			const title = typeof body.title === "string" ? body.title.slice(0, 500) : "";
			const analysis = normalizeSavedAnalysis(body.analysis, title);

			// 非可逆圧縮済みソースから .flac / .wav への変換を防止
			if (body.mediaType === "audio" && LOSSLESS_TARGET_FORMATS.has(audioFormat)) {
				const info = await fetchMediaInfoJson(url);
				if (!detectHasLosslessAudio(info)) {
					throw new Error(
						"元の音声が非可逆圧縮形式のため，.flac / .wav へ変換すると品質改善にならず非推奨です．.m4a または 自動 を選択してください．",
					);
				}
			}

			const id = randomUUID();
			const job = {
				id,
				ownerId: user.isGuest ? null : user.id,
				clientId: user.isGuest ? user.id : null,
				outputDir: path.join(downloadsDir, ".jobs", id),
				url,
				title,
				analysis,
				mediaType: body.mediaType,
				audioFormat,
				videoSpec,
				audioSpec,
				status: "queued",
				progress: 0,
				fileName: null,
				error: null,
				downloaded: false,
				lastOutput: "",
				child: null,
				finished: false,
			};
			jobs.set(job.id, job);
			await persistState();
			pendingJobs.push(job);
			startPendingJobs();
			sendJson(response, 202, publicJob(job));
		} catch (error) {
			sendJson(response, error.statusCode || 400, { error: error.message });
		}
		return;
	}

	const retryMatch = pathname.match(/^\/api\/jobs\/([\da-f-]+)\/retry$/i);
	if (retryMatch && request.method === "POST") {
		if (!isAllowedOrigin(request)) {
			sendJson(response, 403, { error: "このアプリからのリクエストのみ受け付けます．" });
			return;
		}
		const job = jobs.get(retryMatch[1]);
		if (!job || !ownsJob(job, user)) {
			sendJson(response, 404, { error: "ジョブが見つかりません．" });
			return;
		}
		if (job.status !== "complete") {
			sendJson(response, 409, { error: "完了したジョブのみ再取得できます．" });
			return;
		}
		if (
			job.fileName &&
			path.basename(job.fileName) === job.fileName &&
			existsSync(path.join(downloadsDir, job.fileName))
		) {
			sendJson(response, 409, { error: "ファイルはまだサーバーにあります．既存のダウンロードボタンをお使いください．" });
			return;
		}

		job.status = "queued";
		job.finished = false;
		try {
			await rm(job.outputDir, { recursive: true, force: true });
		} catch (error) {
			job.status = "complete";
			job.finished = true;
			sendJson(response, 500, { error: "再取得の準備に失敗しました．" });
			console.error("再取得用ファイルの準備に失敗しました:", error);
			return;
		}
		job.progress = 0;
		job.fileName = null;
		job.error = null;
		job.downloaded = false;
		job.lastOutput = "";
		job.outputPath = null;
		job.child = null;
		recordClientHeartbeat(user.id);
		await persistState();
		pendingJobs.push(job);
		startPendingJobs();
		sendJson(response, 202, publicJob(job));
		return;
	}

	const jobMatch = pathname.match(/^\/api\/jobs\/([\da-f-]+)$/i);
	if (jobMatch && request.method === "GET") {
		const job = jobs.get(jobMatch[1]);
		if (!job || !ownsJob(job, user)) {
			sendJson(response, 404, { error: "ジョブが見つかりません．" });
		} else {
			recordClientHeartbeat(user.id);
			sendJson(response, 200, publicJob(job));
		}
		return;
	}

	if (jobMatch && request.method === "DELETE") {
		if (!isAllowedOrigin(request)) {
			sendJson(response, 403, { error: "このアプリからのリクエストのみ受け付けます．" });
			return;
		}
		const job = jobs.get(jobMatch[1]);
		if (!job || !ownsJob(job, user)) {
			sendJson(response, 404, { error: "ジョブが見つかりません．" });
		} else if (job.status === "queued") {
			recordClientHeartbeat(user.id);
			const result = publicJob(job);
			job.status = "cancelled";
			job.finished = true;
			const pendingIndex = pendingJobs.indexOf(job);
			if (pendingIndex !== -1) pendingJobs.splice(pendingIndex, 1);
			jobs.delete(job.id);
			await persistState();
			sendJson(response, 200, result);
		} else if (job.status === "downloading" || job.status === "cancelling") {
			recordClientHeartbeat(user.id);
			job.removeWhenFinished = true;
			job.status = "cancelling";
			job.child?.kill();
			persistState();
			sendJson(response, 200, publicJob(job));
		} else {
			recordClientHeartbeat(user.id);
			const result = publicJob(job);
			if (job.status === "complete" && job.fileName) {
				await rm(path.join(downloadsDir, job.fileName), { force: true });
			}
			jobs.delete(job.id);
			await persistState();
			sendJson(response, 200, result);
		}
		return;
	}

	if (request.method === "GET" && pathname.startsWith("/downloads/")) {
		let fileName;
		try {
			fileName = decodeURIComponent(pathname.slice("/downloads/".length));
		} catch {
			response.writeHead(400).end();
			return;
		}
		const filePath = path.resolve(downloadsDir, fileName);
		const jobId = requestUrl.searchParams.get("jobId");
		const job = [...jobs.values()].find((item) =>
			item.id === jobId &&
			ownsJob(item, user) &&
			item.fileName === fileName &&
			item.status === "complete");
		if (
			!fileName ||
			path.basename(fileName) !== fileName ||
			!isDownloadPath(filePath) ||
			!job ||
			!existsSync(filePath) ||
			!statSync(filePath).isFile()
		) {
			response.writeHead(404).end();
			return;
		}
		recordClientHeartbeat(user.id);
		const client = clients.get(user.id);
		client.activeDownloads += 1;
		let downloadReleased = false;
		const releaseDownload = () => {
			if (downloadReleased || !client) return;
			downloadReleased = true;
			client.activeDownloads = Math.max(0, client.activeDownloads - 1);
		};
		const fallbackFileName = fileName
			.replace(/[^\x20-\x7E"\\]/g, "_")
			.replace(/["\\]/g, "\\$&");
		response.writeHead(200, {
			"content-type": "application/octet-stream",
			"content-length": statSync(filePath).size,
			"content-disposition": `attachment; filename="${fallbackFileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
			"x-content-type-options": "nosniff",
		});
		response.on("finish", () => {
			job.downloaded = true;
			releaseDownload();
			persistState();
		});
		response.on("close", releaseDownload);
		createReadStream(filePath).on("error", (error) => response.destroy(error)).pipe(response);
		return;
	}

	if (request.method === "GET" && serveStatic(pathname, response)) return;
	response.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Not found");
});

await restoreState();
await restoreAuthState();
startClientCleanup();
startPeriodicUpdateCheck();

server.listen(port, host, () => {
	console.log(`tQuickDL is running at http://${host}:${port}`);
	console.log(`Downloads are saved to ${downloadsDir}`);
});
