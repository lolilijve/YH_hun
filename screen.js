(() => {
  "use strict";

  /* ==========================================================================
     订婚大屏 · 红幕放映厅
     文字读取 config.json，照片清单读取 photos/photos.json。
     ========================================================================== */

  const DESIGN_WIDTH = 1920;
  const DESIGN_HEIGHT = 1080;
  const CONFIG_URL = "./config.json";
  const PHOTO_LIST_URL = "./photos/photos.json";
  const REQUIRED_CONFIG_FIELDS = ["groom", "bride", "date", "venue"];
  const PHOTO_INTERVAL = 7000;
  const QUOTE_INTERVAL = 11000;
  const QUOTE_FADE = 320;
  const PHOTO_FADE = 1600;
  const PHOTO_FADE_GUARD = 1900;
  const PHOTO_TRANSITION_CLASSES = ["photo-enter-fade", "photo-enter-blinds", "photo-enter-page"];
  const IDLE_DELAY = 2000;
  const QUOTE_PUNCTUATION = "，。；！？、：";
  const RING_CIRCUMFERENCE = 314.16;
  const PETAL_COUNT = 16;
  const PETAL_COLORS = ["#f6c7c1", "#f2b3ae", "#f8e0c5", "#e9b768", "#eda17f"];

  const DEFAULT_STORY_QUOTES = [
    "不是一时兴起，是想了很久，还是你。",
    "风吹过四季，抬望眼，依然是你。",
    "这一程并排，下一程，还是想和你并肩。",
    "我们慢慢走，把寻常日子走成四季，把四季走成余生。",
    "人海万千，偏偏与你同路；岁月漫长，幸好与你并肩。",
    "往后山高水长，身边是你，归途也是你。",
    "你是我平淡日子里的星光，也是我漫长余生的归途。",
    "愿朝暮与年岁并往，身边始终是你。",
    "春天会来，花会再开，而我身边，一直有你。",
    "人间烟火万千，我最想共度的，是你。",
  ];

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const els = {
    screen: $("[data-screen]"),
    frame: $("[data-frame]"),
    names: $("[data-names]"),
    brandYear: $("[data-brand-year]"),
    ringProgress: $("[data-ring-progress]"),
    ringCount: $("[data-ring-count]"),
    petals: $("[data-petals]"),
    quote: $("[data-quote]"),
    photoEmpty: $("[data-photo-empty]"),
    venue: $("[data-venue]"),
    date: $("[data-date]"),
    status: $("[data-status]"),
    error: $("[data-error]"),
    errorTitle: $("[data-error-title]"),
    errorMessage: $("[data-error-message]"),
    errorHint: $("[data-error-hint]"),
  };

  const photoLayers = [$("[data-photo-a]"), $("[data-photo-b]")];

  let config = null;
  let photos = [];
  let quotes = [];
  let activeLayer = 0;
  let photoIndex = -1;
  let photoReady = false;
  let photoBusy = false;
  let quoteIndex = -1;
  let quoteSwitching = false;
  let quoteFadeTimer = 0;
  let paused = false;
  let photoTimer = 0;
  let photoFadeTimer = 0;
  let ringAnimation = null;
  let photoTransitionCursor = 0;
  let quoteTimer = 0;
  let idleTimer = 0;

  /* ==========================================================================
     工具与配置
     ========================================================================== */

  function fitFrame() {
    const scale = Math.min(window.innerWidth / DESIGN_WIDTH, window.innerHeight / DESIGN_HEIGHT);
    const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
    document.documentElement.style.setProperty("--screen-scale", String(safeScale));
  }

  function formatDate(rawValue, timeZone) {
    const raw = String(rawValue ?? "").trim();
    const direct = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    if (direct) return `${direct[1]}.${direct[2]}.${direct[3]}`;

    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) {
      throw new Error("config.json 的 date 格式无法识别，请使用带时区的 ISO 格式，例如 2027-04-24T18:00:00+08:00。");
    }

    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = {};
    formatter.formatToParts(date).forEach((part) => {
      if (part.type !== "literal") parts[part.type] = part.value;
    });
    return `${parts.year}.${parts.month}.${parts.day}`;
  }

  function normalizeQuotes(value) {
    if (!Array.isArray(value)) return [];
    return value
      .map((item) => (typeof item === "string" ? item.replace(/\s+/g, " ").trim() : ""))
      .filter(Boolean);
  }

  function validateConfig(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("config.json 的内容必须是一个 JSON 对象。");
    }

    const missing = REQUIRED_CONFIG_FIELDS.filter(
      (field) => typeof data[field] !== "string" || !data[field].trim(),
    );
    if (missing.length) {
      throw new Error(`config.json 缺少必填字段：${missing.join("、")}。`);
    }

    const configuredQuotes = normalizeQuotes(data.storyQuotes);
    return {
      ...data,
      groom: data.groom.trim(),
      bride: data.bride.trim(),
      venue: data.venue.trim(),
      dateText: formatDate(data.date, data.timeZone),
      quotes: configuredQuotes.length >= 2 ? configuredQuotes : DEFAULT_STORY_QUOTES,
    };
  }

  async function loadConfig() {
    let response;
    try {
      response = await fetch(CONFIG_URL, { cache: "no-store" });
    } catch (error) {
      throw new Error("无法读取 config.json：请确认它和 screen.html 在同一目录，并通过本地服务器访问本页，不要直接双击打开。");
    }

    if (!response.ok) {
      throw new Error(`读取 config.json 失败（HTTP ${response.status}）。`);
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error("config.json 不是有效的 JSON，请检查逗号、引号和括号。");
    }

    return validateConfig(data);
  }

  function applyIdentity() {
    document.title = `${config.groom} & ${config.bride} · 订婚大屏`;

    const amp = document.createElement("span");
    amp.className = "amp";
    amp.textContent = "&";
    els.names.replaceChildren(document.createTextNode(config.groom), amp, document.createTextNode(config.bride));

    if (els.brandYear) els.brandYear.textContent = config.dateText.slice(0, 4);
    els.venue.textContent = config.venue;
    els.date.textContent = config.dateText;
  }

  function createPetals() {
    if (!els.petals || prefersReducedMotion.matches) return;

    const fragment = document.createDocumentFragment();
    for (let index = 0; index < PETAL_COUNT; index += 1) {
      const petal = document.createElement("span");
      const duration = 16 + Math.random() * 14;
      // 用 vmin 让花瓣相对于屏幕等比放大，在 4K/小屏上都能保持存在感。
      const size = 2.4 + Math.random() * 2;

      petal.className = "petal";
      petal.style.setProperty("--petal-x", `${(Math.random() * 100).toFixed(2)}%`);
      petal.style.setProperty("--petal-size", `${size.toFixed(2)}vmin`);
      petal.style.setProperty("--petal-duration", `${duration.toFixed(2)}s`);
      petal.style.setProperty("--petal-delay", `${(-Math.random() * duration).toFixed(2)}s`);
      petal.style.setProperty("--petal-drift", `${((Math.random() * 2 - 1) * 16).toFixed(2)}vw`);
      petal.style.setProperty("--petal-spin", `${(180 + Math.random() * 420).toFixed(0)}deg`);
      petal.style.setProperty("--petal-opacity", (0.5 + Math.random() * 0.34).toFixed(2));
      petal.style.setProperty("--petal-color", PETAL_COLORS[index % PETAL_COLORS.length]);
      fragment.appendChild(petal);
    }

    els.petals.replaceChildren(fragment);
  }

  function showError(error) {
    if (els.frame) els.frame.hidden = true;
    if (els.error) els.error.hidden = false;

    const message = error instanceof Error && error.message ? error.message : "未知错误";
    if (els.errorTitle) els.errorTitle.textContent = "大屏暂时打不开";
    if (els.errorMessage) els.errorMessage.textContent = message;
    if (els.errorHint) {
      els.errorHint.textContent =
        "请在项目目录运行 python -m http.server 8765 --bind 127.0.0.1，然后打开 http://127.0.0.1:8765/screen.html。";
    }
    document.title = "大屏暂时打不开 · 订婚大屏";
    console.error("初始化大屏失败。", error);
  }

  /* ==========================================================================
     照片
     ========================================================================== */

  function photoUrl(relativePath) {
    return `photos/${relativePath
      .split("/")
      .filter(Boolean)
      .map(encodeURIComponent)
      .join("/")}`;
  }

  async function loadPhotoManifest() {
    try {
      const response = await fetch(PHOTO_LIST_URL, { cache: "no-store" });
      if (!response.ok) return [];
      const data = await response.json();
      const list = Array.isArray(data) ? data : data && Array.isArray(data.photos) ? data.photos : [];
      return list
        .filter((item) => typeof item === "string" && item.trim())
        .map((item) => item.trim());
    } catch (error) {
      return [];
    }
  }

  function preloadImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`无法加载照片：${url}`));
      image.src = url;
    });
  }

  function resetPhotoLayer(layer) {
    layer.classList.remove("is-visible", "is-incoming", ...PHOTO_TRANSITION_CLASSES);
  }

  function updatePhotoMeta() {
    const total = photos.length;
    const shown = photoReady && photoIndex >= 0 ? photoIndex + 1 : 0;
    const pad = (value) => String(value).padStart(2, "0");

    if (els.ringCount) {
      els.ringCount.textContent = total ? `${pad(shown)} / ${pad(total)}` : "00 / 00";
    }
    if (els.ringProgress && !total) {
      els.ringProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
    }
  }

  function showPhotoEmpty() {
    window.clearTimeout(photoFadeTimer);
    photoFadeTimer = 0;
    if (ringAnimation) {
      ringAnimation.cancel();
      ringAnimation = null;
    }
    photoLayers.forEach(resetPhotoLayer);
    els.photoEmpty.hidden = false;
    updatePhotoMeta();
  }

  async function showPhotoAt(index) {
    if (!photos.length) return false;

    const safeIndex = ((index % photos.length) + photos.length) % photos.length;
    let image;
    try {
      image = await preloadImage(photoUrl(photos[safeIndex]));
    } catch (error) {
      return false;
    }

    const isInitial = !photoReady;
    const nextLayerIndex = isInitial ? 0 : 1 - activeLayer;
    const oldLayer = isInitial ? null : photoLayers[activeLayer];
    const nextLayer = photoLayers[nextLayerIndex];

    resetPhotoLayer(nextLayer);
    nextLayer.src = image.src;
    nextLayer.alt = `订婚照片 ${safeIndex + 1}`;
    nextLayer.style.objectPosition = image.naturalWidth < image.naturalHeight ? "50% 32%" : "50% 45%";

    try {
      await nextLayer.decode();
    } catch (error) {
      /* 已经加载过但无法 decode 的图片仍可直接显示。 */
    }

    void nextLayer.offsetWidth;
    window.clearTimeout(photoFadeTimer);
    photoFadeTimer = 0;

    if (oldLayer) {
      const transitionClass = PHOTO_TRANSITION_CLASSES[photoTransitionCursor];
      photoTransitionCursor = (photoTransitionCursor + 1) % PHOTO_TRANSITION_CLASSES.length;

      /* 新图覆盖在旧图之上切换；旧图保持不透明，避免过渡中途变暗。 */
      nextLayer.classList.add(transitionClass, "is-incoming", "is-visible");
      photoFadeTimer = window.setTimeout(() => {
        oldLayer.classList.remove("is-visible");
        nextLayer.classList.remove("is-incoming", transitionClass);
        photoFadeTimer = 0;
      }, PHOTO_FADE);
    } else {
      nextLayer.classList.add("is-visible");
    }

    activeLayer = nextLayerIndex;
    photoIndex = safeIndex;
    photoReady = true;
    els.photoEmpty.hidden = true;
    updatePhotoMeta();
    return true;
  }

  async function initialisePhotos() {
    if (!photos.length) {
      showPhotoEmpty();
      return;
    }

    for (let index = 0; index < photos.length; index += 1) {
      if (await showPhotoAt(index)) return;
    }
    showPhotoEmpty();
  }

  async function advancePhoto(direction = 1) {
    if (!photoReady || photoBusy || photos.length < 2) return;

    photoBusy = true;
    try {
      for (let step = 1; step < photos.length; step += 1) {
        const candidate = ((photoIndex + direction * step) % photos.length + photos.length) % photos.length;
        if (await showPhotoAt(candidate)) {
          await new Promise((resolve) => window.setTimeout(resolve, PHOTO_FADE_GUARD));
          return;
        }
      }
    } finally {
      photoBusy = false;
    }
  }

  /* ==========================================================================
     情话
     ========================================================================== */

  function splitQuote(rawText) {
    const text = String(rawText ?? "").replace(/\s+/g, " ").trim();
    const chars = Array.from(text);
    const length = chars.length;

    if (length <= 10) return text ? [text] : [];

    const target = length / 2;
    const tolerance = Math.max(2, Math.floor(length * 0.12));
    const punctuationPositions = [];

    chars.forEach((char, index) => {
      if (QUOTE_PUNCTUATION.includes(char) && index + 1 < length) {
        punctuationPositions.push(index + 1);
      }
    });

    let cut = Math.round(target);
    const near = punctuationPositions.filter((position) => Math.abs(position - target) <= tolerance);
    if (near.length) {
      near.sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
      cut = near[0];
    }

    cut = Math.max(2, Math.min(length - 2, cut));
    return [chars.slice(0, cut).join(""), chars.slice(cut).join("")];
  }

  function renderQuote(index) {
    const safeIndex = ((index % quotes.length) + quotes.length) % quotes.length;
    const columns = splitQuote(quotes[safeIndex]);

    const fragment = document.createDocumentFragment();

    columns.forEach((column, columnIndex) => {
      const span = document.createElement("span");
      span.className = `screen-quote__col${columnIndex % 2 === 0 ? " screen-quote__col--gold" : ""}`;
      span.textContent = column;
      fragment.appendChild(span);
    });

    els.quote.replaceChildren(fragment);

    const baseSize = 52;
    const maxHeight = 900;
    let fittedSize = baseSize;
    let tallest = 0;

    els.quote.style.setProperty("--quote-size", `${baseSize}px`);
    tallest = Math.max(...Array.from(els.quote.children, (column) => column.offsetHeight), 0);

    /* 按实际排版高度收字号，避免不同机器上的字体度量差异。 */
    for (let pass = 0; pass < 2 && tallest > maxHeight; pass += 1) {
      fittedSize = Math.max(6, fittedSize * (maxHeight / tallest));
      els.quote.style.setProperty("--quote-size", `${fittedSize.toFixed(2)}px`);
      tallest = Math.max(...Array.from(els.quote.children, (column) => column.offsetHeight), 0);
    }

    quoteIndex = safeIndex;
  }

  function advanceQuote() {
    if (quotes.length < 2 || quoteSwitching) return;

    const nextIndex = (quoteIndex + 1) % quotes.length;
    if (prefersReducedMotion.matches) {
      renderQuote(nextIndex);
      return;
    }

    quoteSwitching = true;
    els.quote.classList.add("is-leaving");
    window.clearTimeout(quoteFadeTimer);
    quoteFadeTimer = window.setTimeout(() => {
      renderQuote(nextIndex);
      els.quote.classList.remove("is-leaving");
      quoteSwitching = false;
    }, QUOTE_FADE);
  }

  /* ==========================================================================
     播放与操作
     ========================================================================== */

  function clearPhotoTimer() {
    window.clearInterval(photoTimer);
    photoTimer = 0;
  }

  function clearQuoteTimer() {
    window.clearInterval(quoteTimer);
    quoteTimer = 0;
  }

  function startPhotoCountdown() {
    if (!els.ringProgress) return;

    if (ringAnimation) {
      ringAnimation.cancel();
      ringAnimation = null;
    }

    if (prefersReducedMotion.matches || paused || !photoReady || photos.length < 2) {
      els.ringProgress.style.strokeDashoffset = String(photos.length ? 0 : RING_CIRCUMFERENCE);
      return;
    }

    els.ringProgress.style.strokeDashoffset = "0";
    ringAnimation = els.ringProgress.animate(
      [{ strokeDashoffset: 0 }, { strokeDashoffset: RING_CIRCUMFERENCE }],
      { duration: PHOTO_INTERVAL, easing: "linear", fill: "forwards" },
    );
  }

  function pausePhotoCountdown() {
    if (ringAnimation && ringAnimation.playState === "running") ringAnimation.pause();
  }

  function startPhotoTimer() {
    clearPhotoTimer();
    if (paused || !photoReady || photos.length < 2) return;
    photoTimer = window.setInterval(() => {
      startPhotoCountdown();
      advancePhoto(1);
    }, PHOTO_INTERVAL);
    startPhotoCountdown();
  }

  function startQuoteTimer() {
    clearQuoteTimer();
    if (paused || quotes.length < 2) return;
    quoteTimer = window.setInterval(advanceQuote, QUOTE_INTERVAL);
  }

  function startTimers() {
    startPhotoTimer();
    startQuoteTimer();
  }

  function stopTimers() {
    clearPhotoTimer();
    clearQuoteTimer();
  }

  function announce(message) {
    if (els.status) els.status.textContent = message;
  }

  function setPaused(nextPaused) {
    paused = nextPaused;
    if (els.screen) els.screen.dataset.paused = paused ? "true" : "false";

    if (paused) {
      stopTimers();
      pausePhotoCountdown();
    } else {
      startTimers();
    }
    announce(paused ? "已暂停自动播放" : "继续自动播放");
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      /* 浏览器拒绝全屏时保持当前画面继续播放。 */
    }
  }

  async function manualPhoto(direction) {
    await advancePhoto(direction);
    startPhotoTimer();
  }

  function onKeyDown(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;

    if (event.key === " " || event.key === "Spacebar") {
      event.preventDefault();
      setPaused(!paused);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      manualPhoto(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      manualPhoto(-1);
    } else if (event.key === "f" || event.key === "F") {
      event.preventDefault();
      toggleFullscreen();
    }
  }

  function wakeCursor() {
    if (!els.screen) return;
    els.screen.classList.remove("is-idle");
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      els.screen.classList.add("is-idle");
    }, IDLE_DELAY);
  }

  function bindControls() {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointermove", wakeCursor, { passive: true });
    window.addEventListener("pointerdown", wakeCursor, { passive: true });
    window.addEventListener("wheel", wakeCursor, { passive: true });
  }

  /* ==========================================================================
     启动
     ========================================================================== */

  async function init() {
    fitFrame();
    window.addEventListener("resize", fitFrame, { passive: true });

    let loadedConfig;
    try {
      loadedConfig = await loadConfig();
    } catch (error) {
      showError(error);
      return;
    }

    config = loadedConfig;
    quotes = config.quotes;
    applyIdentity();
    renderQuote(0);
    createPetals();

    photos = await loadPhotoManifest();
    await initialisePhotos();

    if (els.screen) els.screen.dataset.paused = "false";
    bindControls();
    startTimers();
    wakeCursor();
  }

  init().catch((error) => {
    showError(error);
  });
})();
