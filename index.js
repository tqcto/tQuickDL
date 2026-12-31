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
const authScreen = document.querySelector("#auth-screen");
const appShell = document.querySelector("#app-shell");
const authForm = document.querySelector("#auth-form");
const authUsernameInput = document.querySelector("#auth-username");
const authPasswordInput = document.querySelector("#auth-password");
const authMessage = document.querySelector("#auth-message");
const authSubmit = document.querySelector("#auth-submit");
const authSwitch = document.querySelector("#auth-switch");
const authClose = document.querySelector("#auth-close");
const accountUsername = document.querySelector("#account-username");
const accountLabel = document.querySelector("#account-label");
const accountButton = document.querySelector("#account-button");
const logoutButton = document.querySelector("#logout-button");
const queueHistoryLabel = document.querySelector("#queue-history-label");

const locale = /^ja(?:-|$)/i.test(navigator.language || "") ? "ja" : "en";
const messages = {
	ja: {
		"app.title": "tQuickDL",
		"auth.intro": "ログインすると，どのデバイスからも自分のキューにアクセスできます．",
		"auth.username": "ユーザー名",
		"auth.password": "パスワード",
		"auth.login": "ログイン",
		"auth.register": "アカウント作成",
		"auth.switchLogin": "ログインに戻る",
		"auth.switchRegister": "アカウントを作成",
		"auth.note": "パスワードはハッシュ化して保存され，ログイン状態はCookieに30日間保存されます．信頼できるLAN以外ではHTTPSを利用してください．",
		"auth.close": "閉じる",
		"account.signedIn": "ログイン中",
		"account.login": "ログイン",
		"account.logout": "ログアウト",
		"nav.label": "メインナビゲーション",
		"nav.add": "動画を追加",
		"nav.queue": "キュー",
		"section.add": "動画の検索と追加",
		"section.add.step": "動画を追加",
		"search.label": "動画を検索",
		"search.placeholder": "動画タイトルやキーワード",
		"search.button": "検索",
		"search.aria": "YouTubeで検索",
		"or": "または",
		"url.label": "動画のURL",
		"url.placeholder": "動画・音声のURLを貼り付け",
		"probe.button": "動画の解析",
		"output.kind": "出力形式",
		"output.video": "動画",
		"output.audio": "音声のみ",
		"audio.format": "音声ファイル形式",
		"video.quality": "動画の品質（上限優先）",
		"video.max.placeholder": "任意の上限高さ (例: 1440)",
		"video.max.aria": "任意の動画解像度上限(px)",
		"audio.quality": "音声の品質（上限優先）",
		"audio.max.placeholder": "任意の上限kbps (例: 256)",
		"audio.max.aria": "任意の音声ビットレート上限(kbps)",
		"queue.add": "キューに追加",
		"queue.section": "追加キュー",
		"queue.table": "追加キュー",
		"queue.file": "ファイル",
		"queue.settings": "出力設定",
		"queue.status": "状態",
		"queue.actions": "操作",
		"queue.empty": "キューは空です",
		"queue.empty.hint": "動画のURLを追加すると，ここに表示されます．",
		"queue.history.guest": "このブラウザーの履歴",
		"queue.history.account": "アカウントの履歴",
		"audio.auto": "自動（元形式を維持）",
		"audio.m4a": ".m4a（AAC / M4A）",
		"audio.flac": ".flac（可逆圧縮）",
		"audio.wav": ".wav（非圧縮・可逆）",
		"audio.flac.disabled": ".flac（非可逆ソースのため選択不可）",
		"audio.wav.disabled": ".wav（非可逆ソースのため選択不可）",
		"probe.required": "先に「動画の解析」を実行してください",
		"video.best": "最高画質（上限なし）",
		"audio.best": "最高音質（上限なし）",
		"probe.empty": "解析する動画のURLを入力してください．",
		"url.invalid": "有効な動画のURLを入力してください．",
		"url.http": "HTTPまたはHTTPSの動画URLを入力してください．",
		"probe.running": "解析中...",
		"probe.failed": "動画の解析に失敗しました．",
		"probe.done": "解析が完了しました．品質を選択できます．",
		"probe.lossless": "解析完了（可逆音声あり）",
		"probe.lossy": "解析完了（非可逆音声のみのため，.flac/.wavへの変換は抑止されます．.m4a または 自動 を選択してください）．",
		"probe.success": "動画の解析が完了しました．形式と品質を選択してキューに追加できます．",
		"probe.losslessBadge": "[可逆音声あり]",
		"probe.lossyBadge": "[非可逆音声ソース]",
		"probe.completePrefix": "解析完了: ",
		"quality.audio.best": "最高音質",
		"quality.video.best": "最高画質",
		"format.audio.auto": "自動",
		"format.audio.only": "音声のみ",
		"quality.audio.limit": "上限 {quality}kbps",
		"quality.video.limit": "上限 {quality}p",
		"quality.summary.audio": "音声({format}) · {quality}",
		"quality.summary.video": "動画 {video} · 音声 {audio}",
		"analysis.title": "解析結果",
		"button.download": "ダウンロード",
		"button.redownload": "再ダウンロード",
		"status.queued": "待機中",
		"status.downloading": "取得中 {progress}%",
		"status.cancelling": "キャンセル中",
		"status.cancelled": "キャンセル済み",
		"status.complete": "完了",
		"status.failed": "失敗",
		"status.deleted": "ファイル削除済み",
		"detail.url": "URL: {value}",
		"detail.title": "タイトル: {value}",
		"detail.output": "出力形式: {value}",
		"detail.outputAudio": "音声のみ ({format})",
		"detail.settings": "選択設定: {value}",
		"detail.length": "長さ: {value}",
		"detail.lossless": "可逆音声: {value}",
		"detail.yes": "あり",
		"detail.no": "なし",
		"detail.videoOptions": "動画候補: {value}",
		"detail.audioOptions": "音声候補: {value}",
		"detail.oldHistory": "この旧履歴には解析候補の一覧が保存されていません．保存済みの出力設定で再取得できます．",
		"detail.unknown": "不明",
		"remove.cancel": "ダウンロードをキャンセル",
		"remove.delete": "キューから削除",
		"aria.progress": "{file}のダウンロード進捗",
		"error.queueDelete": "キューの削除に失敗しました．",
		"error.jobStatus": "ジョブの状態を取得できませんでした．",
		"error.startDownload": "ダウンロードを開始できませんでした．",
		"error.connection": "サーバーとの接続を確認できませんでした．",
		"error.restore": "キュー履歴を復元できませんでした．",
		"error.login": "ログインできませんでした．",
		"error.logout": "ログアウトできませんでした．",
		"error.serverStart": "サーバーに接続できません．node server.jsでサーバーを起動してください．",
		"error.dependencies": "{items}が見つかりません．インストール後にターミナルを再起動してください．",
		"error.server": "node server.jsでサーバーを起動してから利用してください．",
		"search.empty": "検索キーワードを入力してください．",
		"search.opened": "検索結果を別タブで開きました．見つけた動画のURLを下の欄に貼り付けてください．",
		"url.mediaInvalid": "有効な動画ファイルのURLを入力してください．",
		"queue.probeFirst": "先に「動画の解析」を実行してからキューに追加してください．",
		"error.lossyConversion": "非可逆圧縮済みの音声ソースは .flac / .wav へ変換できません．.m4a または 自動 を選択してください．",
		"queue.duplicate": "このURLはすでにキューにあります．",
		"queue.added": "ダウンロードをキューに追加しました．",
		"auth.expired": "ログインの有効期限が切れました．ブラウザーのキューを表示しています．",
		"auth.passwordHelp": "ユーザー名は半角英数字と_の3〜32文字，パスワードは12文字以上です．",
		"search.youtube": "検索",
		"duration.unknown": "不明",
		"extension.audio": "音声",
	},
	en: {
		"app.title": "tQuickDL",
		"auth.intro": "Sign in to access your queue from any device.",
		"auth.username": "Username",
		"auth.password": "Password",
		"auth.login": "Sign in",
		"auth.register": "Create account",
		"auth.switchLogin": "Back to sign in",
		"auth.switchRegister": "Create an account",
		"auth.note": "Passwords are stored as hashes. Your sign-in cookie lasts 30 days. Use HTTPS outside a trusted LAN.",
		"auth.close": "Close",
		"account.signedIn": "Signed in as",
		"account.login": "Sign in",
		"account.logout": "Sign out",
		"nav.label": "Main navigation",
		"nav.add": "Add media",
		"nav.queue": "Queue",
		"section.add": "Search and add media",
		"section.add.step": "Add media",
		"search.label": "Search videos",
		"search.placeholder": "Video title or keywords",
		"search.button": "Search",
		"search.youtube": "Search YouTube",
		"search.aria": "Search YouTube",
		"or": "or",
		"url.label": "Media URL",
		"url.placeholder": "Paste a video or audio URL",
		"probe.button": "Analyze media",
		"output.kind": "Output type",
		"output.video": "Video",
		"output.audio": "Audio only",
		"audio.format": "Audio format",
		"video.quality": "Video quality (maximum)",
		"video.max.placeholder": "Optional maximum height (e.g. 1440)",
		"video.max.aria": "Optional maximum video height (px)",
		"audio.quality": "Audio quality (maximum)",
		"audio.max.placeholder": "Optional maximum bitrate (e.g. 256 kbps)",
		"audio.max.aria": "Optional maximum audio bitrate (kbps)",
		"queue.add": "Add to queue",
		"queue.section": "Download queue",
		"queue.table": "Download queue",
		"queue.file": "File",
		"queue.settings": "Output settings",
		"queue.status": "Status",
		"queue.actions": "Actions",
		"queue.empty": "The queue is empty",
		"queue.empty.hint": "Add a media URL to see it here.",
		"queue.history.guest": "This browser's history",
		"queue.history.account": "Account history",
		"audio.auto": "Auto (keep source format)",
		"audio.m4a": ".m4a (AAC / M4A)",
		"audio.flac": ".flac (lossless)",
		"audio.wav": ".wav (uncompressed, lossless)",
		"audio.flac.disabled": ".flac (unavailable for lossy sources)",
		"audio.wav.disabled": ".wav (unavailable for lossy sources)",
		"probe.required": "Run Analyze media first",
		"video.best": "Best video quality (no limit)",
		"audio.best": "Best audio quality (no limit)",
		"probe.empty": "Enter a media URL to analyze.",
		"url.invalid": "Enter a valid media URL.",
		"url.http": "Enter an HTTP or HTTPS media URL.",
		"probe.running": "Analyzing...",
		"probe.failed": "Media analysis failed.",
		"probe.done": "Analysis complete. You can choose a quality.",
		"probe.lossless": "Analysis complete (lossless audio available)",
		"probe.lossy": "Analysis complete. The source audio is lossy, so conversion to .flac/.wav is disabled. Choose .m4a or Auto.",
		"probe.success": "Analysis complete. Choose a format and quality, then add it to the queue.",
		"probe.losslessBadge": "[Lossless audio available]",
		"probe.lossyBadge": "[Lossy audio source]",
		"probe.completePrefix": "Analysis complete: ",
		"quality.audio.best": "Best audio quality",
		"quality.video.best": "Best video quality",
		"format.audio.auto": "Auto",
		"format.audio.only": "Audio only",
		"quality.audio.limit": "Up to {quality} kbps",
		"quality.video.limit": "Up to {quality}p",
		"quality.summary.audio": "Audio ({format}) · {quality}",
		"quality.summary.video": "Video {video} · Audio {audio}",
		"analysis.title": "Analysis details",
		"button.download": "Download",
		"button.redownload": "Download again",
		"status.queued": "Queued",
		"status.downloading": "Downloading {progress}%",
		"status.cancelling": "Cancelling",
		"status.cancelled": "Cancelled",
		"status.complete": "Complete",
		"status.failed": "Failed",
		"status.deleted": "File deleted",
		"detail.url": "URL: {value}",
		"detail.title": "Title: {value}",
		"detail.output": "Output: {value}",
		"detail.outputAudio": "Audio only ({format})",
		"detail.settings": "Selected settings: {value}",
		"detail.length": "Duration: {value}",
		"detail.lossless": "Lossless audio: {value}",
		"detail.yes": "Yes",
		"detail.no": "No",
		"detail.videoOptions": "Video options: {value}",
		"detail.audioOptions": "Audio options: {value}",
		"detail.oldHistory": "This older history entry has no saved analysis options. It can be downloaded again with its saved output settings.",
		"detail.unknown": "Unknown",
		"remove.cancel": "Cancel download",
		"remove.delete": "Remove from queue",
		"aria.progress": "Download progress for {file}",
		"error.queueDelete": "Could not remove the item from the queue.",
		"error.jobStatus": "Could not retrieve the job status.",
		"error.startDownload": "Could not start the download.",
		"error.connection": "Could not connect to the server.",
		"error.restore": "Could not restore queue history.",
		"error.login": "Could not sign in.",
		"error.logout": "Could not sign out.",
		"error.serverStart": "Could not connect to the server. Start it with node server.js.",
		"error.dependencies": "Missing {items}. Install them and restart the terminal.",
		"error.server": "Start the server with node server.js before using the app.",
		"search.empty": "Enter a search term.",
		"search.opened": "Search results opened in a new tab. Paste the media URL into the field below.",
		"url.mediaInvalid": "Enter a valid media URL.",
		"queue.probeFirst": "Analyze the media before adding it to the queue.",
		"error.lossyConversion": "Lossy source audio cannot be converted to .flac or .wav. Choose .m4a or Auto.",
		"queue.duplicate": "This URL is already in the queue.",
		"queue.added": "Added to the download queue.",
		"auth.expired": "Your sign-in expired. Showing this browser's queue.",
		"auth.passwordHelp": "Username: 3–32 letters, numbers, or underscores. Password: at least 12 characters.",
		"duration.unknown": "Unknown",
		"extension.audio": "AUDIO",
	},
};
function t(key, values = {}) {
	return (messages[locale][key] || key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
}

document.documentElement.lang = locale;
document.title = t("app.title");
document.querySelectorAll("[data-i18n]").forEach((element) => {
	element.textContent = t(element.dataset.i18n);
});
document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
	element.placeholder = t(element.dataset.i18nPlaceholder);
});
document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
	element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
});

const queuedUrls = new Set();
const clientIdKey = "tquickdl-client-id";
let legacyClientId = null;
function createClientId() {
	if (crypto.randomUUID) return crypto.randomUUID();
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6] & 0x0f) | 0x40;
	bytes[8] = (bytes[8] & 0x3f) | 0x80;
	const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
try {
	const storedClientId = localStorage.getItem(clientIdKey);
	if (/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(storedClientId || "")) {
		legacyClientId = storedClientId.toLowerCase();
	} else {
		legacyClientId = createClientId();
		localStorage.setItem(clientIdKey, legacyClientId);
	}
} catch (error) {
	console.warn("旧キュー識別子を読み込めませんでした:", error);
	legacyClientId ||= createClientId();
}
try {
	document.cookie = `tquickdl-legacy-client-id=${legacyClientId}; Max-Age=31536000; Path=/; SameSite=Strict${location.protocol === "https:" ? "; Secure" : ""}`;
} catch (error) {
	console.warn("ブラウザー識別Cookieを設定できませんでした:", error);
}
let currentUser = null;
let heartbeatTimer = null;
let authMode = "login";
let lastProbedUrl = "";
let probedTitle = "";
let probedHasLosslessAudio = false;
let probedAnalysis = null;
let isAnalyzed = false;

function apiFetch(url, options = {}) {
	const headers = new Headers(options.headers || {});
	headers.set("x-legacy-client-id", legacyClientId);
	headers.set("x-ui-language", locale);
	return fetch(url, { ...options, headers });
}

function showMessage(message, isSuccess = false) {
	formMessage.textContent = message;
	formMessage.classList.toggle("is-success", isSuccess);
}

function buildAudioFormatOptions(hasLosslessAudio) {
	const options = [
		{ value: "auto", label: t("audio.auto") },
		{ value: "m4a", label: t("audio.m4a") },
	];
	if (hasLosslessAudio) {
		options.push(
			{ value: "flac", label: t("audio.flac") },
			{ value: "wav", label: t("audio.wav") },
		);
	} else {
		options.push(
			{ value: "flac", label: t("audio.flac.disabled"), disabled: true },
			{ value: "wav", label: t("audio.wav.disabled"), disabled: true },
		);
	}
	return options;
}

function refreshAudioFormatOptions() {
	if (!isAnalyzed) {
		audioFormatSelect.replaceChildren();
		const opt = document.createElement("option");
		opt.value = "auto";
		opt.textContent = t("probe.required");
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
	probedAnalysis = null;
	mediaMeta.hidden = true;
	mediaMeta.textContent = "";

	videoQuality.replaceChildren();
	const defaultVideoOpt = document.createElement("option");
	defaultVideoOpt.value = "original";
	defaultVideoOpt.textContent = t("probe.required");
	videoQuality.appendChild(defaultVideoOpt);
	videoMaxHeightInput.value = "";

	audioQuality.replaceChildren();
	const defaultAudioOpt = document.createElement("option");
	defaultAudioOpt.value = "best";
	defaultAudioOpt.textContent = t("probe.required");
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
	return mediaType === "audio" ? t("extension.audio") : "MP4";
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
		showMessage(t("probe.empty"));
		mediaUrlInput.focus();
		return;
	}

	let parsedUrl;
	try {
		parsedUrl = new URL(trimmed);
	} catch {
		showMessage(t("url.invalid"));
		mediaUrlInput.focus();
		return;
	}

	if (!(["http:", "https:"].includes(parsedUrl.protocol)) || parsedUrl.username || parsedUrl.password) {
		showMessage(t("url.http"));
		mediaUrlInput.focus();
		return;
	}

	probeButton.disabled = true;
	probeButtonLabel.textContent = t("probe.running");
	showMessage("");

	try {
		const response = await apiFetch("/api/probe", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ url: parsedUrl.href }),
		});
		const data = await response.json();
		if (response.status === 401) {
			handleExpiredSession();
			return;
		}
		if (!response.ok) {
			throw new Error(data.error || t("probe.failed"));
		}

		lastProbedUrl = parsedUrl.href;
		probedTitle = data.title || "";
		probedHasLosslessAudio = Boolean(data.hasLosslessAudio);
		probedAnalysis = {
			title: data.title || "",
			duration: typeof data.duration === "number" ? data.duration : null,
			hasLosslessAudio: probedHasLosslessAudio,
			videoOptions: Array.isArray(data.videoOptions) ? data.videoOptions : [],
			audioOptions: Array.isArray(data.audioOptions) ? data.audioOptions : [],
		};

		populateSelectOptions(videoQuality, data.videoOptions, [
			{ value: "original", label: t("video.best") },
		]);
		populateSelectOptions(audioQuality, data.audioOptions, [
			{ value: "best", label: t("audio.best") },
		]);

		setQualityControlsEnabled(true);

		const parts = [];
		if (data.title) parts.push(data.title);
		const durationText = formatDuration(data.duration);
		if (durationText) parts.push(`(${durationText})`);
		parts.push(probedHasLosslessAudio ? t("probe.losslessBadge") : t("probe.lossyBadge"));
		mediaMeta.textContent = parts.length > 0
			? `${t("probe.completePrefix")}${parts.join(" ")}`
			: t("probe.done");
		mediaMeta.hidden = false;

		if (outputKind.value === "audio" && !probedHasLosslessAudio) {
			showMessage(t("probe.lossy"), true);
		} else {
			showMessage(t("probe.success"), true);
		}
	} catch (error) {
		resetQualityControls();
		showMessage(error.message, false);
	} finally {
		probeButton.disabled = false;
		probeButtonLabel.textContent = t("probe.button");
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
	const audioText = selectedAudio === "best"
		? t("quality.audio.best")
		: t("quality.audio.limit", { quality: selectedAudio });
	if (mediaType === "audio") {
		const fmtLabel = selectedAudioFormat === "auto" ? t("format.audio.auto") : `.${selectedAudioFormat}`;
		return t("quality.summary.audio", { format: fmtLabel, quality: audioText });
	}
	const videoText = selectedVideo === "original"
		? t("quality.video.best")
		: t("quality.video.limit", { quality: selectedVideo });
	return t("quality.summary.video", { video: videoText, audio: audioText });
}

function addQueueItem(url, mediaType, selectedAudioFormat, selectedVideoQuality, selectedAudioQuality, title = "", jobId = null) {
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
	const details = document.createElement("div");
	details.className = "file-details";
	const name = document.createElement("strong");
	name.textContent = fileName;
	const source = document.createElement("span");
	source.textContent = url.hostname;
	details.append(name, source);
	const analysisDetails = document.createElement("details");
	analysisDetails.className = "analysis-details";
	const analysisSummary = document.createElement("summary");
	analysisSummary.textContent = t("analysis.title");
	const analysisBody = document.createElement("div");
	analysisDetails.append(analysisSummary, analysisBody);
	details.append(analysisDetails);
	fileCell.append(icon, details);
	const downloadLink = document.createElement("button");
	downloadLink.className = "download-link";
	downloadLink.type = "button";
	downloadLink.textContent = t("button.download");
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
	statusLabel.textContent = t("status.queued");
	status.append(statusDot, statusLabel);
	const progress = document.createElement("progress");
	progress.className = "job-progress";
	progress.max = 100;
	progress.value = 0;
	progress.setAttribute("aria-label", t("aria.progress", { file: fileName }));
	statusCell.append(status, progress);

	const actionCell = document.createElement("span");
	actionCell.setAttribute("role", "cell");
	const removeButton = document.createElement("button");
	removeButton.className = "remove-button";
	removeButton.type = "button";
	removeButton.setAttribute("aria-label", `${fileName}: ${t("remove.delete")}`);
	removeButton.textContent = "×";
	actionCell.append(removeButton);

	const item = {
		row,
		icon,
		name,
		mediaType,
		selectedAudioFormat,
		selectedVideoQuality,
		selectedAudioQuality,
		url: url.href,
		status,
		statusLabel,
		progress,
		downloadLink,
		analysisBody,
		analysisDetails,
		removeButton,
		jobId,
		downloadUrl: null,
		requeueConfig: null,
		pollTimer: null,
		state: "queued",
	};
	downloadLink.addEventListener("click", async () => {
		if (item.downloadUrl) {
			const browserDownload = document.createElement("a");
			browserDownload.href = item.downloadUrl;
			browserDownload.download = item.name.textContent;
			browserDownload.hidden = true;
			document.body.appendChild(browserDownload);
			browserDownload.click();
			browserDownload.remove();
			item.downloadLink.textContent = t("button.redownload");
			return;
		}
		if (item.state === "complete" && item.requeueConfig) {
			item.downloadLink.disabled = true;
			await startDownload(item, item.requeueConfig, true);
			item.downloadLink.disabled = false;
		}
	});
	removeButton.addEventListener("click", async () => {
		if (item.jobId) {
			try {
				const response = await apiFetch(`/api/jobs/${item.jobId}`, {
					method: "DELETE",
				});
				if (response.status === 401) {
					handleExpiredSession();
					return;
				}
				if (!response.ok) throw new Error(t("error.queueDelete"));
			} catch {
				showMessage(t("error.queueDelete"), false);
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
	item.downloadUrl = job.downloadUrl || null;
	item.downloaded = Boolean(job.downloaded);
	if (job.fileName) {
		item.name.textContent = job.fileName;
		item.icon.textContent = getExtensionBadge(job.fileName, item.mediaType, item.selectedAudioFormat);
	}
	item.requeueConfig = {
		url: job.url || item.url,
		title: job.title || item.name.textContent,
		analysis: job.analysis || null,
		mediaType: job.mediaType || item.mediaType,
		audioFormat: job.audioFormat || item.selectedAudioFormat,
		videoQuality: job.videoSpec?.mode === "max" ? String(job.videoSpec.maxHeight) : "original",
		audioQuality: job.audioSpec?.mode === "max" ? String(job.audioSpec.maxKbps) : "best",
	};
	item.analysisBody.replaceChildren();
	const savedInformation = [
		t("detail.url", { value: job.url || item.url }),
		t("detail.title", { value: job.title || item.name.textContent }),
		t("detail.output", {
			value: item.mediaType === "audio"
				? t("detail.outputAudio", { format: item.selectedAudioFormat })
				: t("output.video"),
		}),
		t("detail.settings", {
			value: formatQualitySummary(item.mediaType, item.selectedAudioFormat, item.selectedVideoQuality, item.selectedAudioQuality),
		}),
	];
	if (job.analysis) {
		savedInformation.push(
			t("detail.length", { value: formatDuration(job.analysis.duration) || t("detail.unknown") }),
			t("detail.lossless", { value: job.analysis.hasLosslessAudio ? t("detail.yes") : t("detail.no") }),
			t("detail.videoOptions", { value: (job.analysis.videoOptions || []).map((option) => option.label).join(", ") || t("detail.no") }),
			t("detail.audioOptions", { value: (job.analysis.audioOptions || []).map((option) => option.label).join(", ") || t("detail.no") }),
		);
	} else {
		savedInformation.push(t("detail.oldHistory"));
	}
	for (const line of savedInformation) {
		const detailLine = document.createElement("p");
		detailLine.textContent = line;
		item.analysisBody.appendChild(detailLine);
	}
	const statusLabels = {
		queued: t("status.queued"),
		downloading: t("status.downloading", { progress: Math.floor(job.progress || 0) }),
		cancelling: t("status.cancelling"),
		cancelled: t("status.cancelled"),
		complete: t("status.complete"),
		failed: t("status.failed"),
	};
	item.statusLabel.textContent = job.status === "complete" && !job.downloadUrl
		? t("status.deleted")
		: (statusLabels[job.status] || job.status);
	item.status.classList.toggle("is-failed", job.status === "failed");
	item.status.classList.toggle("is-complete", job.status === "complete");
	item.progress.value = job.progress || 0;
	item.progress.hidden = !["queued", "downloading", "cancelling"].includes(job.status);
	item.downloadLink.hidden = !job.downloadUrl && job.status !== "complete";
	item.analysisDetails.open = job.status === "complete" && !job.downloadUrl;
	item.downloadLink.textContent = job.status === "complete" && !job.downloadUrl
		? t("button.redownload")
		: (job.downloaded ? t("button.redownload") : t("button.download"));
	item.downloadLink.setAttribute("aria-label", item.downloadLink.textContent);
	item.removeButton.setAttribute(
		"aria-label",
		["queued", "downloading", "cancelling"].includes(job.status)
			? t("remove.cancel")
			: t("remove.delete"),
	);
	if (job.error) showMessage(job.error, false);
}

function handleExpiredSession() {
	if (!currentUser) return;
	currentUser = null;
	if (heartbeatTimer) clearInterval(heartbeatTimer);
	heartbeatTimer = null;
	clearQueue();
	accountLabel.hidden = true;
	accountUsername.hidden = true;
	accountButton.hidden = false;
	logoutButton.hidden = true;
	queueHistoryLabel.textContent = t("queue.history.guest");
	authScreen.hidden = true;
	appShell.hidden = false;
	showMessage(t("auth.expired"));
	restoreQueue();
}

async function pollJob(item) {
	if (!item.row.isConnected || !item.jobId) return;
	try {
		const response = await apiFetch(`/api/jobs/${item.jobId}`);
		const job = await response.json();
		if (response.status === 401) {
			handleExpiredSession();
			return;
		}
		if (!response.ok) throw new Error(job.error || t("error.jobStatus"));
		updateQueueItem(item, job);
		if (["complete", "failed", "cancelled"].includes(job.status)) return;
		item.pollTimer = setTimeout(() => pollJob(item), 1000);
	} catch (error) {
		updateQueueItem(item, { status: "failed", error: error.message, progress: 0 });
	}
}

async function startDownload(item, configuration, retryExisting = false) {
	try {
		const response = await apiFetch(
			retryExisting ? `/api/jobs/${item.jobId}/retry` : "/api/downloads",
			{
				method: "POST",
				headers: retryExisting ? {} : { "content-type": "application/json" },
				body: retryExisting ? undefined : JSON.stringify({
					url: configuration.url,
					title: configuration.title,
					analysis: configuration.analysis,
					mediaType: configuration.mediaType,
					audioFormat: configuration.audioFormat,
					videoQuality: configuration.videoQuality,
					audioQuality: configuration.audioQuality,
				}),
			},
		);
		const job = await response.json();
		if (response.status === 401) {
			handleExpiredSession();
			return;
		}
		if (!response.ok) throw new Error(job.error || t("error.startDownload"));
		item.jobId = job.id;
		updateQueueItem(item, job);
		pollJob(item);
	} catch (error) {
		updateQueueItem(item, { status: "failed", error: error.message, progress: 0 });
	}
}

async function restoreQueue() {
	try {
		const heartbeatResponse = await apiFetch("/api/heartbeat", { method: "POST" });
		if (heartbeatResponse.status === 401) {
			handleExpiredSession();
			return;
		}
		if (!heartbeatResponse.ok) throw new Error(t("error.connection"));
		const response = await apiFetch("/api/jobs");
		const data = await response.json();
		if (response.status === 401) {
			handleExpiredSession();
			return;
		}
		if (!response.ok) throw new Error(data.error || t("error.restore"));
		for (const job of data.jobs) {
			const url = new URL(job.url);
			const videoQualityValue = job.videoSpec?.mode === "max"
				? String(job.videoSpec.maxHeight)
				: "original";
			const audioQualityValue = job.audioSpec?.mode === "max"
				? String(job.audioSpec.maxKbps)
				: "best";
			const item = addQueueItem(
				url,
				job.mediaType,
				job.audioFormat || "auto",
				videoQualityValue,
				audioQualityValue,
				job.title || "",
				job.id,
			);
			updateQueueItem(item, job);
			if (["queued", "downloading", "cancelling"].includes(job.status)) pollJob(item);
		}
	} catch (error) {
		showMessage(error.message, false);
	}
}

function showAuthMessage(message) {
	authMessage.textContent = message;
}

function setAuthMode(mode) {
	authMode = mode;
	const isRegistration = mode === "register";
	document.querySelector("#auth-title").textContent = isRegistration ? t("auth.register") : t("auth.login");
	authSubmit.textContent = isRegistration ? t("auth.register") : t("auth.login");
	authPasswordInput.autocomplete = isRegistration ? "new-password" : "current-password";
	authPasswordInput.minLength = isRegistration ? 12 : 1;
	authSwitch.textContent = isRegistration ? t("auth.switchLogin") : t("auth.switchRegister");
	showAuthMessage(isRegistration ? t("auth.passwordHelp") : "");
}

function clearQueue() {
	queueItems.replaceChildren();
	queuedUrls.clear();
	updateQueueCount();
}

async function enterApp(user) {
	clearQueue();
	currentUser = user;
	accountUsername.textContent = user?.username || "";
	accountLabel.hidden = !user;
	accountUsername.hidden = !user;
	accountButton.hidden = Boolean(user);
	logoutButton.hidden = !user;
	queueHistoryLabel.textContent = user ? t("queue.history.account") : t("queue.history.guest");
	authScreen.hidden = true;
	appShell.hidden = false;
	showAuthMessage("");
	await Promise.all([checkServer(), restoreQueue()]);
	if (!heartbeatTimer) {
		heartbeatTimer = setInterval(async () => {
			const response = await apiFetch("/api/heartbeat", { method: "POST" }).catch(() => null);
			if (response?.status === 401) handleExpiredSession();
		}, 20_000);
	}
}

authForm.addEventListener("submit", async (event) => {
	event.preventDefault();
	authSubmit.disabled = true;
	showAuthMessage("");
	try {
		const response = await apiFetch(`/api/auth/${authMode}`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				username: authUsernameInput.value,
				password: authPasswordInput.value,
			}),
		});
		const data = await response.json();
		if (!response.ok) throw new Error(data.error || t("error.login"));
		authPasswordInput.value = "";
		await enterApp(data.user);
	} catch (error) {
		showAuthMessage(error.message);
	} finally {
		authSubmit.disabled = false;
	}
});

authSwitch.addEventListener("click", () => {
	setAuthMode(authMode === "login" ? "register" : "login");
});

function closeAuth() {
	authScreen.hidden = true;
	authPasswordInput.value = "";
	accountButton.focus();
}

accountButton.addEventListener("click", () => {
	setAuthMode("login");
	authScreen.hidden = false;
	authUsernameInput.focus();
});
authClose.addEventListener("click", closeAuth);
authScreen.addEventListener("click", (event) => {
	if (event.target === authScreen) closeAuth();
});
document.addEventListener("keydown", (event) => {
	if (event.key === "Escape" && !authScreen.hidden) closeAuth();
});

logoutButton.addEventListener("click", async () => {
	try {
		const response = await apiFetch("/api/auth/logout", { method: "POST" });
		if (!response.ok) throw new Error(t("error.logout"));
	} catch (error) {
		showMessage(error.message, false);
		return;
	}
	currentUser = null;
	if (heartbeatTimer) clearInterval(heartbeatTimer);
	heartbeatTimer = null;
	await enterApp(null);
});

async function initializeApp() {
	try {
		const response = await apiFetch("/api/auth/session");
		const data = await response.json();
		await enterApp(response.ok ? data.user : null);
	} catch (error) {
		await enterApp(null);
		showMessage(t("error.serverStart"));
	}
}

async function checkServer() {
	try {
		const response = await apiFetch("/api/health");
		if (!response.ok) throw new Error();
		const { dependencies } = await response.json();
		const missing = [];
		if (!dependencies.ytDlp) missing.push("yt-dlp");
		if (!dependencies.ffmpeg) missing.push("FFmpeg");
		if (missing.length) {
			const missingItems = missing.length > 1
				? missing.join(locale === "ja" ? "と" : " and ")
				: missing[0];
			showMessage(t("error.dependencies", { items: missingItems }));
		}
	} catch {
		showMessage(t("error.server"));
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
		showMessage(t("search.empty"));
		videoSearchInput.focus();
		return;
	}

	updateSearchLink();
	showMessage(t("search.opened"), true);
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
		showMessage(t("url.mediaInvalid"));
		mediaUrlInput.focus();
		return;
	}

	if (!(["http:", "https:"].includes(url.protocol)) || url.username || url.password) {
		showMessage(t("url.http"));
		mediaUrlInput.focus();
		return;
	}

	if (!isAnalyzed || url.href !== lastProbedUrl) {
		showMessage(t("queue.probeFirst"));
		probeButton.focus();
		return;
	}

	const selectedAudioFormat = getEffectiveAudioFormat();
	if (outputKind.value === "audio" && (selectedAudioFormat === "flac" || selectedAudioFormat === "wav") && !probedHasLosslessAudio) {
		showMessage(t("error.lossyConversion"));
		audioFormatSelect.focus();
		return;
	}

	if (queuedUrls.has(url.href)) {
		showMessage(t("queue.duplicate"));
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
	showMessage(t("queue.added"), true);
	startDownload(item, {
		url: url.href,
		title: probedTitle,
		analysis: probedAnalysis,
		mediaType: outputKind.value,
		audioFormat: selectedAudioFormat,
		videoQuality: selectedVideoQuality,
		audioQuality: selectedAudioQuality,
	});
	document.querySelector("#queue").scrollIntoView({ behavior: "smooth", block: "nearest" });
});

setAuthMode("login");
initializeApp();