import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { readdir, rename, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { isIP } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const projectDir = path.dirname(fileURLToPath(import.meta.url));
const downloadsDir = path.join(projectDir, "downloads");
const host = "0.0.0.0";
const port = Number(process.env.PORT || 3000);
const maxBodyBytes = 16 * 1024;
const maxConcurrentJobs = 2;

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
const pendingJobs = [];
const staticFiles = new Map([
	["/", ["index.html", "text/html; charset=utf-8"]],
	["/index.html", ["index.html", "text/html; charset=utf-8"]],
	["/index.js", ["index.js", "text/javascript; charset=utf-8"]],
	["/style.css", ["style.css", "text/css; charset=utf-8"]],
]);

mkdirSync(downloadsDir, { recursive: true });

let activeJobs = 0;
let dependencyCheck;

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
	response.end(JSON.stringify(data));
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

function publicJob(job) {
	return {
		id: job.id,
		status: job.status,
		progress: job.progress,
		fileName: job.fileName,
		error: job.error,
		downloadUrl: job.status === "complete" && job.fileName
			? `/downloads/${encodeURIComponent(job.fileName)}`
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
	if (job.outputPath && existsSync(job.outputPath)) return job.outputPath;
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
	activeJobs = Math.max(0, activeJobs - 1);
	startPendingJobs();
}

function startJob(job) {
	activeJobs += 1;
	job.status = "downloading";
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
	const requestUrl = new URL(request.url || "/", getRequestOrigin(request));
	const pathname = requestUrl.pathname;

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
				outputDir: path.join(downloadsDir, ".jobs", id),
				url,
				mediaType: body.mediaType,
				audioFormat,
				videoSpec,
				audioSpec,
				status: "queued",
				progress: 0,
				fileName: null,
				error: null,
				lastOutput: "",
				child: null,
				finished: false,
			};
			jobs.set(job.id, job);
			pendingJobs.push(job);
			startPendingJobs();
			sendJson(response, 202, publicJob(job));
		} catch (error) {
			sendJson(response, error.statusCode || 400, { error: error.message });
		}
		return;
	}

	const jobMatch = pathname.match(/^\/api\/jobs\/([\da-f-]+)$/i);
	if (jobMatch && request.method === "GET") {
		const job = jobs.get(jobMatch[1]);
		if (!job) {
			sendJson(response, 404, { error: "ジョブが見つかりません．" });
		} else {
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
		if (!job) {
			sendJson(response, 404, { error: "ジョブが見つかりません．" });
		} else if (job.status === "queued") {
			job.status = "cancelled";
			pendingJobs.splice(pendingJobs.indexOf(job), 1);
			sendJson(response, 200, publicJob(job));
		} else if (job.status === "downloading") {
			job.status = "cancelling";
			job.child?.kill();
			sendJson(response, 200, publicJob(job));
		} else {
			sendJson(response, 409, { error: "このジョブはキャンセルできません．" });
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
		if (
			!fileName ||
			path.basename(fileName) !== fileName ||
			!isDownloadPath(filePath) ||
			!existsSync(filePath) ||
			!statSync(filePath).isFile()
		) {
			response.writeHead(404).end();
			return;
		}
		response.writeHead(200, {
			"content-type": "application/octet-stream",
			"content-length": statSync(filePath).size,
			"content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
			"x-content-type-options": "nosniff",
		});
		createReadStream(filePath).pipe(response);
		return;
	}

	if (request.method === "GET" && serveStatic(pathname, response)) return;
	response.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Not found");
});

startPeriodicUpdateCheck();

server.listen(port, host, () => {
	console.log(`tQuickDL is running at http://${host}:${port}`);
	console.log(`Downloads are saved to ${downloadsDir}`);
});
