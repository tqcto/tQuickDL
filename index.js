const mediaForm = document.querySelector("#media-form");
const mediaUrlInput = document.querySelector("#media-url");
const probeButton = document.querySelector("#probe-button");
const probeButtonLabel = document.querySelector("#probe-button-label");
const mediaMeta = document.querySelector("#media-meta");
const formMessage = document.querySelector("#form-message");
const queueItems = document.querySelector("#queue-items");
const queueEmpty = document.querySelector("#queue-empty");
const queueTotal = document.querySelector("#queue-total");
const navCount = document.querySelector("#nav-count");
const videoSearchInput = document.querySelector("#video-search");
const searchButton = document.querySelector("#search-button");
const outputKind = document.querySelector("#output-kind");
const audioFormatSelect = document.querySelector("#audio-format");
const videoQualityField = document.querySelector("#video-quality-field");
const videoQuality = document.querySelector("#video-quality");
const videoMaxHeightInput = document.querySelector("#video-max-height");
const audioQuality = document.querySelector("#audio-quality");
const audioMaxKbpsInput = document.querySelector("#audio-max-kbps");

const queuedUrls = new Set();
let lastProbedUrl = "";
let probedTitle = "";
let probedHasLosslessAudio = false;
let isAnalyzed = false;

function showMessage(message, isSuccess = false) {
	formMessage.textContent = message;
	formMessage.classList.toggle("is-success", isSuccess);
}

function buildAudioFormatOptions(hasLosslessAudio) {
	const options = [
		{ value: "auto", label: "自動（元形式を維持）" },
		{ value: "m4a", label: ".m4a（AAC / M4A）" },
	];
	if (hasLosslessAudio) {
		options.push(
			{ value: "flac", label: ".flac（可逆圧縮）" },
			{ value: "wav", label: ".wav（非圧縮・可逆）" },
		);
	} else {
		options.push(
			{ value: "flac", label: ".flac（非可逆ソースのため選択不可）", disabled: true },
			{ value: "wav", label: ".wav（非可逆ソースのため選択不可）", disabled: true },
		);
	}
	return options;
}

function refreshAudioFormatOptions() {
	if (!isAnalyzed) {
		audioFormatSelect.replaceChildren();
		const opt = document.createElement("option");
		opt.value = "auto";
		opt.textContent = "先に「動画の解析」を実行してください";
		audioFormatSelect.appendChild(opt);
		audioFormatSelect.disabled = true;
		return;
	}

	const isAudioMode = outputKind.value === "audio";
	const previousValue = audioFormatSelect.value;
	const options = buildAudioFormatOptions(probedHasLosslessAudio);

	audioFormatSelect.replaceChildren();
	for (const opt of options) {
		const optionEl = document.createElement("option");
		optionEl.value = opt.value;
		optionEl.textContent = opt.label;
		optionEl.disabled = Boolean(opt.disabled);
		audioFormatSelect.appendChild(optionEl);
	}

	audioFormatSelect.disabled = !isAudioMode;

	const matched = [...audioFormatSelect.options].find((o) => o.value === previousValue && !o.disabled);
	if (matched) {
		audioFormatSelect.value = matched.value;
	} else {
		audioFormatSelect.value = "auto";
	}
}

function setQualityControlsEnabled(enabled) {
	isAnalyzed = enabled;
	videoQuality.disabled = !enabled;
	videoMaxHeightInput.disabled = !enabled;
	audioQuality.disabled = !enabled;
	audioMaxKbpsInput.disabled = !enabled;
	refreshAudioFormatOptions();
}

function resetQualityControls() {
	lastProbedUrl = "";
	probedTitle = "";
	probedHasLosslessAudio = false;
	mediaMeta.hidden = true;
	mediaMeta.textContent = "";

	videoQuality.replaceChildren();
	const defaultVideoOpt = document.createElement("option");
	defaultVideoOpt.value = "original";
	defaultVideoOpt.textContent = "先に「動画の解析」を実行してください";
	videoQuality.appendChild(defaultVideoOpt);
	videoMaxHeightInput.value = "";

	audioQuality.replaceChildren();
	const defaultAudioOpt = document.createElement("option");
	defaultAudioOpt.value = "best";
	defaultAudioOpt.textContent = "先に「動画の解析」を実行してください";
	audioQuality.appendChild(defaultAudioOpt);
	audioMaxKbpsInput.value = "";

	setQualityControlsEnabled(false);
}

function getFileName(url, title = "") {
	if (title) {
		return title.length > 48 ? `${title.slice(0, 45)}...` : title;
	}
	const rawLast = decodeURIComponent(url.pathname.split("/").pop() || "");
	const videoId = url.searchParams.get("v");
	const base = rawLast && rawLast !== "watch" ? rawLast : (videoId || url.hostname);
	return base.length > 48 ? `${base.slice(0, 45)}...` : base;
}

function getExtensionBadge(fileName, mediaType, selectedAudioFormat = "auto") {
	const match = fileName.match(/\.([a-z0-9]{2,5})$/i);
	if (match) return match[1].toUpperCase();
	if (mediaType === "audio" && selectedAudioFormat !== "auto") {
		return selectedAudioFormat.toUpperCase();
	}
	return mediaType === "audio" ? "AUDIO" : "MP4";
}

function updateQueueCount() {
	const count = queueItems.children.length;
	queueTotal.textContent = String(count);
	navCount.textContent = String(count);
	queueEmpty.hidden = count > 0;
}

function populateSelectOptions(selectEl, options, fallbackOptions) {
	const previousValue = selectEl.value;
	const list = Array.isArray(options) && options.length > 0 ? options : fallbackOptions;
	selectEl.replaceChildren();

	for (const opt of list) {
		const optionEl = document.createElement("option");
		optionEl.value = String(opt.value);
		optionEl.textContent = opt.label;
		selectEl.appendChild(optionEl);
	}

	if ([...selectEl.options].some((o) => o.value === previousValue)) {
		selectEl.value = previousValue;
	} else if (selectEl.options.length > 0) {
		selectEl.selectedIndex = 0;
	}
}

function formatDuration(seconds) {
	if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return "";
	const total = Math.floor(seconds);
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
	return `${m}:${String(s).padStart(2, "0")}`;
}

async function analyzeMedia(rawUrl) {
	const trimmed = rawUrl.trim();
	if (!trimmed) {
		showMessage("解析する動画のURLを入力してください。");
		mediaUrlInput.focus();
		return;
	}

	let parsedUrl;
	try {
		parsedUrl = new URL(trimmed);
	} catch {
		showMessage("有効な動画のURLを入力してください。");
		mediaUrlInput.focus();
		return;
	}

	if (!(["http:", "https:"].includes(parsedUrl.protocol)) || parsedUrl.username || parsedUrl.password) {
		showMessage("HTTPまたはHTTPSの動画URLを入力してください。");
		mediaUrlInput.focus();
		return;
	}

	probeButton.disabled = true;
	probeButtonLabel.textContent = "解析中...";
	showMessage("");

	try {
		const response = await fetch("/api/probe", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ url: parsedUrl.href }),
		});
		const data = await response.json();
		if (!response.ok) {
			throw new Error(data.error || "動画の解析に失敗しました。");
		}

		lastProbedUrl = parsedUrl.href;
		probedTitle = data.title || "";
		probedHasLosslessAudio = Boolean(data.hasLosslessAudio);

		populateSelectOptions(videoQuality, data.videoOptions, [
			{ value: "original", label: "最高画質（上限なし）" },
		]);
		populateSelectOptions(audioQuality, data.audioOptions, [
			{ value: "best", label: "最高音質（上限なし）" },
		]);

		setQualityControlsEnabled(true);

		const parts = [];
		if (data.title) parts.push(data.title);
		const durationText = formatDuration(data.duration);
		if (durationText) parts.push(`(${durationText})`);
		parts.push(probedHasLosslessAudio ? "[可逆音声あり]" : "[非可逆音声ソース]");
		mediaMeta.textContent = parts.length > 0
			? `解析完了: ${parts.join(" ")}`
			: "解析が完了しました。品質を選択できます。";
		mediaMeta.hidden = false;

		if (outputKind.value === "audio" && !probedHasLosslessAudio) {
			showMessage("解析完了（非可逆音声のみのため、.flac/.wavへの変換は抑止されます。.m4a または 自動 を選択してください）。", true);
		} else {
			showMessage("動画の解析が完了しました。形式と品質を選択してキューに追加できます。", true);
		}
	} catch (error) {
		resetQualityControls();
		showMessage(error.message, false);
	} finally {
		probeButton.disabled = false;
		probeButtonLabel.textContent = "動画の解析";
	}
}

function getEffectiveVideoQuality() {
	const custom = videoMaxHeightInput.value.trim();
	return custom !== "" ? custom : videoQuality.value;
}

function getEffectiveAudioQuality() {
	const custom = audioMaxKbpsInput.value.trim();
	return custom !== "" ? custom : audioQuality.value;
}

function getEffectiveAudioFormat() {
	if (outputKind.value !== "audio" || !isAnalyzed) return "auto";
	return audioFormatSelect.value || "auto";
}

function formatQualitySummary(mediaType, selectedAudioFormat, selectedVideo, selectedAudio) {
	const audioText = selectedAudio === "best" ? "最高音質" : `上限 ${selectedAudio}kbps`;
	if (mediaType === "audio") {
		const fmtLabel = selectedAudioFormat === "auto" ? "自動" : `.${selectedAudioFormat}`;
		return `音声(${fmtLabel}) · ${audioText}`;
	}
	const videoText = selectedVideo === "original" ? "最高画質" : `上限 ${selectedVideo}p`;
	return `動画 ${videoText} · 音声 ${audioText}`;
}

function addQueueItem(url, mediaType, selectedAudioFormat, selectedVideoQuality, selectedAudioQuality, title = "") {
	const fileName = getFileName(url, title);
	const row = document.createElement("div");
	row.className = "queue-row";
	row.setAttribute("role", "row");

	const fileCell = document.createElement("div");
	fileCell.className = "file-cell";
	fileCell.setAttribute("role", "cell");
	const icon = document.createElement("span");
	icon.className = "file-type-icon";
	icon.textContent = getExtensionBadge(fileName, mediaType, selectedAudioFormat);
	const details = document.createElement("span");
	details.className = "file-details";
	const name = document.createElement("strong");
	name.textContent = fileName;
	const source = document.createElement("span");
	source.textContent = url.hostname;
	details.append(name, source);
	fileCell.append(icon, details);
	const downloadLink = document.createElement("a");
	downloadLink.className = "download-link";
	downloadLink.textContent = "ダウンロード";
	downloadLink.setAttribute("download", "");
	downloadLink.hidden = true;
	details.append(downloadLink);

	const formatCell = document.createElement("span");
	formatCell.className = "file-format";
	formatCell.setAttribute("role", "cell");
	formatCell.textContent = formatQualitySummary(mediaType, selectedAudioFormat, selectedVideoQuality, selectedAudioQuality);

	const statusCell = document.createElement("span");
	statusCell.setAttribute("role", "cell");
	statusCell.className = "state-cell";
	const status = document.createElement("span");
	status.className = "file-status";
	const statusDot = document.createElement("span");
	const statusLabel = document.createElement("span");
	statusLabel.textContent = "待機中";
	status.append(statusDot, statusLabel);
	const progress = document.createElement("progress");
	progress.className = "job-progress";
	progress.max = 100;
	progress.value = 0;
	progress.setAttribute("aria-label", `${fileName}のダウンロード進捗`);
	statusCell.append(status, progress);

	const actionCell = document.createElement("span");
	actionCell.setAttribute("role", "cell");
	const removeButton = document.createElement("button");
	removeButton.className = "remove-button";
	removeButton.type = "button";
	removeButton.setAttribute("aria-label", `${fileName}をキューから削除`);
	removeButton.textContent = "×";
	actionCell.append(removeButton);

	const item = {
		row,
		icon,
		name,
		mediaType,
		selectedAudioFormat,
		status,
		statusLabel,
		progress,
		downloadLink,
		removeButton,
		jobId: null,
		pollTimer: null,
		state: "queued",
	};
	removeButton.addEventListener("click", async () => {
		if (["queued", "downloading", "cancelling"].includes(item.state) && item.jobId) {
			try {
				await fetch(`/api/jobs/${item.jobId}`, { method: "DELETE" });
			} catch {
				showMessage("キャンセルの通信に失敗しました。", false);
			}
		}
		if (item.pollTimer) clearTimeout(item.pollTimer);
		queuedUrls.delete(url.href);
		row.remove();
		updateQueueCount();
	});

	row.append(fileCell, formatCell, statusCell, actionCell);
	queueItems.prepend(row);
	queuedUrls.add(url.href);
	updateQueueCount();
	return item;
}

function updateQueueItem(item, job) {
	item.state = job.status;
	if (job.fileName) {
		item.name.textContent = job.fileName;
		item.icon.textContent = getExtensionBadge(job.fileName, item.mediaType, item.selectedAudioFormat);
		item.downloadLink.setAttribute("download", job.fileName);
	}
	const statusLabels = {
		queued: "待機中",
		downloading: `取得中 ${Math.floor(job.progress || 0)}%`,
		cancelling: "キャンセル中",
		cancelled: "キャンセル済み",
		complete: "完了",
		failed: "失敗",
	};
	item.statusLabel.textContent = statusLabels[job.status] || job.status;
	item.status.classList.toggle("is-failed", job.status === "failed");
	item.status.classList.toggle("is-complete", job.status === "complete");
	item.progress.value = job.progress || 0;
	item.progress.hidden = !["queued", "downloading", "cancelling"].includes(job.status);
	item.downloadLink.hidden = !job.downloadUrl;
	if (job.downloadUrl) item.downloadLink.href = job.downloadUrl;
	item.removeButton.setAttribute(
		"aria-label",
		["queued", "downloading", "cancelling"].includes(job.status)
			? "ダウンロードをキャンセル"
			: "キューから削除",
	);
	if (job.error) showMessage(job.error, false);
}

async function pollJob(item) {
	if (!item.row.isConnected || !item.jobId) return;
	try {
		const response = await fetch(`/api/jobs/${item.jobId}`);
		const job = await response.json();
		if (!response.ok) throw new Error(job.error || "ジョブの状態を取得できませんでした。");
		updateQueueItem(item, job);
		if (["complete", "failed", "cancelled"].includes(job.status)) return;
		item.pollTimer = setTimeout(() => pollJob(item), 1000);
	} catch (error) {
		updateQueueItem(item, { status: "failed", error: error.message, progress: 0 });
	}
}

async function startDownload(item, url, selectedAudioFormat, selectedVideoQuality, selectedAudioQuality) {
	try {
		const response = await fetch("/api/downloads", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				url: url.href,
				mediaType: outputKind.value,
				audioFormat: selectedAudioFormat,
				videoQuality: selectedVideoQuality,
				audioQuality: selectedAudioQuality,
			}),
		});
		const job = await response.json();
		if (!response.ok) throw new Error(job.error || "ダウンロードを開始できませんでした。");
		item.jobId = job.id;
		updateQueueItem(item, job);
		pollJob(item);
	} catch (error) {
		updateQueueItem(item, { status: "failed", error: error.message, progress: 0 });
	}
}

async function checkServer() {
	try {
		const response = await fetch("/api/health");
		if (!response.ok) throw new Error();
		const { dependencies } = await response.json();
		const missing = [];
		if (!dependencies.ytDlp) missing.push("yt-dlp");
		if (!dependencies.ffmpeg) missing.push("FFmpeg");
		if (missing.length) showMessage(`${missing.join("と")}が見つかりません。インストール後にターミナルを再起動してください。`);
	} catch {
		showMessage("node server.jsでNodeサーバーを起動してから利用してください。");
	}
}

function updateQualityOptions() {
	videoQualityField.hidden = outputKind.value === "audio";
	refreshAudioFormatOptions();
}

function searchVideos(event) {
	const query = videoSearchInput.value.trim();
	if (!query) {
		event.preventDefault();
		showMessage("検索キーワードを入力してください。");
		videoSearchInput.focus();
		return;
	}

	updateSearchLink();
	showMessage("検索結果を別タブで開きました。見つけた動画のURLを下の欄に貼り付けてください。", true);
}

function updateSearchLink() {
	const searchUrl = new URL("https://www.youtube.com/results");
	searchUrl.searchParams.set("search_query", videoSearchInput.value.trim());
	searchButton.href = searchUrl.href;
}

outputKind.addEventListener("change", updateQualityOptions);
updateQualityOptions();
setQualityControlsEnabled(false);

probeButton.addEventListener("click", () => {
	analyzeMedia(mediaUrlInput.value);
});

mediaUrlInput.addEventListener("input", () => {
	const raw = mediaUrlInput.value.trim();
	if (isAnalyzed && raw !== lastProbedUrl) {
		resetQualityControls();
	}
});

mediaUrlInput.addEventListener("keydown", (event) => {
	if (event.key === "Enter") {
		event.preventDefault();
		analyzeMedia(mediaUrlInput.value);
	}
});

searchButton.addEventListener("click", (event) => {
	searchVideos(event);
});
videoSearchInput.addEventListener("input", updateSearchLink);
videoSearchInput.addEventListener("keydown", (event) => {
	if (event.key === "Enter") {
		event.preventDefault();
		searchButton.click();
	}
});

mediaForm.addEventListener("submit", (event) => {
	event.preventDefault();
	showMessage("");

	let url;
	try {
		url = new URL(mediaUrlInput.value.trim());
	} catch {
		showMessage("有効な動画ファイルのURLを入力してください。");
		mediaUrlInput.focus();
		return;
	}

	if (!(["http:", "https:"].includes(url.protocol)) || url.username || url.password) {
		showMessage("HTTPまたはHTTPSの動画URLを入力してください。");
		mediaUrlInput.focus();
		return;
	}

	if (!isAnalyzed || url.href !== lastProbedUrl) {
		showMessage("先に「動画の解析」を実行してからキューに追加してください。");
		probeButton.focus();
		return;
	}

	const selectedAudioFormat = getEffectiveAudioFormat();
	if (outputKind.value === "audio" && (selectedAudioFormat === "flac" || selectedAudioFormat === "wav") && !probedHasLosslessAudio) {
		showMessage("非可逆圧縮済みの音声ソースは .flac / .wav へ変換できません。.m4a または 自動 を選択してください。");
		audioFormatSelect.focus();
		return;
	}

	if (queuedUrls.has(url.href)) {
		showMessage("このURLはすでにキューにあります。");
		return;
	}

	const selectedVideoQuality = getEffectiveVideoQuality();
	const selectedAudioQuality = getEffectiveAudioQuality();

	const item = addQueueItem(
		url,
		outputKind.value,
		selectedAudioFormat,
		selectedVideoQuality,
		selectedAudioQuality,
		probedTitle,
	);
	showMessage("ダウンロードをキューに追加しました。", true);
	startDownload(item, url, selectedAudioFormat, selectedVideoQuality, selectedAudioQuality);
	document.querySelector("#queue").scrollIntoView({ behavior: "smooth", block: "nearest" });
});

checkServer();