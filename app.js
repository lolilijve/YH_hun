(() => {
  "use strict";

  /* ==========================================================================
     订婚展示页 · 配置
     姓名、日期、地点、故事、流程和喜签签文都在 config.json 中。
     修改 config.json 后刷新页面即可，不用改这个文件。
     ========================================================================== */

  const CONFIG_URL = "./config.json";
  const REQUIRED_CONFIG_FIELDS = ["groom", "bride", "date", "timeZone", "venue", "address"];
  let CONFIG = null;
  let timeZone = "Asia/Shanghai";
  let dateInfo = null;

  /* ==========================================================================
     小工具
     ========================================================================== */

  const DAY_MS = 24 * 60 * 60 * 1000;
  const WEEKDAY_CN = {
    Sun: "星期日",
    Mon: "星期一",
    Tue: "星期二",
    Wed: "星期三",
    Thu: "星期四",
    Fri: "星期五",
    Sat: "星期六",
  };

  const HTML_ESCAPES = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
  const pad2 = (number) => String(number).padStart(2, "0");
  const randomBetween = (min, max) => min + Math.random() * (max - min);
  const pick = (items) => items[Math.floor(Math.random() * items.length)];

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const DEFAULT_FORTUNES = [
    { title: "宜 撒糖", text: "把甜的话，今天多说几遍。" },
    { title: "宜 拥抱", text: "见面的第一件事，先抱一下。" },
    { title: "宜 大胆", text: "想说的话，别留到下一次。" },
    { title: "宜 合照", text: "今天多拍几张，以后慢慢翻。" },
    { title: "宜 吃好", text: "喜宴的菜，喜欢就多夹一筷。" },
    { title: "宜 慢一点", text: "好日子不用赶，慢慢走才长久。" },
    { title: "宜 表白", text: "当着大家的面，再说一次喜欢。" },
    { title: "宜 好运", text: "抽到这张，今天的好事算你一份。" },
  ];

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

  function validateConfig(config) {
    if (!config || typeof config !== "object" || Array.isArray(config)) {
      throw new Error("config.json 的内容必须是一个 JSON 对象。");
    }

    const missing = REQUIRED_CONFIG_FIELDS.filter(
      (field) => typeof config[field] !== "string" || !config[field].trim(),
    );
    if (missing.length) {
      throw new Error(`config.json 缺少必填字段：${missing.join("、")}。`);
    }

    return config;
  }

  async function loadConfig() {
    let response;
    try {
      response = await fetch(CONFIG_URL, { cache: "no-store" });
    } catch (error) {
      throw new Error("无法读取 config.json：请确认它和 index.html 在同一目录，并通过 HTTP 地址访问页面。");
    }

    if (!response.ok) {
      throw new Error(`读取 config.json 失败（HTTP ${response.status}）。`);
    }

    let config;
    try {
      config = await response.json();
    } catch (error) {
      throw new Error("config.json 不是有效的 JSON，请检查逗号、引号和括号。");
    }

    return validateConfig(config);
  }

  /* ==========================================================================
     日期：所有日期都按配置的时区来算，避免跨时区时显示少一天
     ========================================================================== */

  function getZonedParts(date, zone) {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const parts = {};
    formatter.formatToParts(date).forEach((part) => {
      if (part.type !== "literal") parts[part.type] = part.value;
    });
    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
      hour: Number(parts.hour),
      minute: Number(parts.minute),
    };
  }

  function getWeekdayCN(date, zone) {
    try {
      const shortName = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short" }).format(date);
      return WEEKDAY_CN[shortName] || "";
    } catch (error) {
      return "";
    }
  }

  function parseYmd(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ""));
    if (!match) return null;
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
    };
  }

  function applyConfig(config) {
    CONFIG = config;

    timeZone = CONFIG.timeZone;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone }).format();
    } catch (error) {
      timeZone = "Asia/Shanghai";
      console.warn("config.json 里的 timeZone 无法识别，已改用 Asia/Shanghai。", error);
    }

    const rawEventDate = new Date(CONFIG.date);
    const eventDateIsValid = !Number.isNaN(rawEventDate.getTime());
    const eventDate = eventDateIsValid ? rawEventDate : new Date();

    if (!eventDateIsValid) {
      console.warn("config.json 里的 date 不是有效日期，页面已改用当前时间展示，请检查配置。");
    }

    const eventParts = getZonedParts(eventDate, timeZone);
    dateInfo = {
      year: eventParts.year,
      month: eventParts.month,
      day: eventParts.day,
      dot: `${eventParts.year}.${pad2(eventParts.month)}.${pad2(eventParts.day)}`,
      cn: `${eventParts.year}年${eventParts.month}月${eventParts.day}日`,
      weekday: getWeekdayCN(eventDate, timeZone),
      time: `${pad2(eventParts.hour)}:${pad2(eventParts.minute)}`,
      serial: `${eventParts.year}${pad2(eventParts.month)}${pad2(eventParts.day)}`,
    };
  }

  function getTodayParts() {
    return getZonedParts(new Date(), timeZone);
  }

  function getTogetherDays() {
    const since = parseYmd(CONFIG.togetherSince);
    if (!since) return null;
    const today = getTodayParts();
    const start = Date.UTC(since.year, since.month - 1, since.day);
    const end = Date.UTC(today.year, today.month - 1, today.day);
    return Math.max(0, Math.round((end - start) / DAY_MS));
  }

  /* ==========================================================================
     文案绑定
     ========================================================================== */

  const getGroom = () => String(CONFIG.groom ?? "");
  const getBride = () => String(CONFIG.bride ?? "");

  function bindContent() {
    const bindings = {
      groom: getGroom(),
      bride: getBride(),
      dateDot: dateInfo.dot,
      dateCn: dateInfo.cn,
      weekday: dateInfo.weekday,
      time: dateInfo.time,
      lunar: CONFIG.lunar,
      venue: CONFIG.venue,
      address: CONFIG.address,
      serial: dateInfo.serial,
      year: String(dateInfo.year),
    };

    Object.entries(bindings).forEach(([key, value]) => {
      $$(`[data-bind="${key}"]`).forEach((element) => {
        element.textContent = String(value ?? "");
      });
    });

    const togetherDays = getTogetherDays();
    $$('[data-bind="daysTogether"]').forEach((element) => {
      element.textContent = togetherDays === null ? "—" : String(togetherDays);
    });

    document.title = `${getGroom()} & ${getBride()}的订婚喜宴 · ${dateInfo.dot}`;
    const description = document.querySelector('meta[name="description"]');
    if (description) {
      description.setAttribute("content", `${getGroom()}与${getBride()}的订婚喜宴，${dateInfo.dot}，欢迎来吃席。`);
    }
  }

  function fitTicketNames() {
    const names = $(".ticket__names");
    if (!names) return;

    names.classList.remove("is-long");
    names.style.removeProperty("font-size");

    const available = names.clientWidth;
    if (names.scrollWidth <= available + 1) return;

    names.classList.add("is-long");
    if (names.scrollWidth <= available + 1) return;

    // 名字特别长时（比如两个五字名），在缩小一档后再逐步收窄字号，直到放得下。
    const currentSize = Number.parseFloat(window.getComputedStyle(names).fontSize) || 16;
    let low = 10;
    let high = currentSize;
    for (let step = 0; step < 14; step += 1) {
      const middle = (low + high) / 2;
      names.style.fontSize = `${middle}px`;
      if (names.scrollWidth > available + 1) {
        high = middle;
      } else {
        low = middle;
      }
    }
    names.style.fontSize = `${Math.floor(low * 10) / 10}px`;
  }

  /* ==========================================================================
     倒计时
     ========================================================================== */

  function updateTogetherDays() {
    const togetherDays = getTogetherDays();
    $$('[data-bind="daysTogether"]').forEach((element) => {
      element.textContent = togetherDays === null ? "—" : String(togetherDays);
    });
  }

  function updateCountdown() {
    const countdown = $("[data-countdown]");
    if (!countdown) return;

    const today = getTodayParts();
    const todayUtc = Date.UTC(today.year, today.month - 1, today.day);
    const eventUtc = Date.UTC(dateInfo.year, dateInfo.month - 1, dateInfo.day);
    const diffDays = Math.round((eventUtc - todayUtc) / DAY_MS);
    const isUpcoming = diffDays > 0;

    let label;
    let num;
    let unit;
    let sub;
    let state;
    let ariaLabel;

    if (isUpcoming) {
      label = "距离喜事还有";
      num = String(diffDays).padStart(2, "0");
      unit = "天";
      sub = "DAYS TO GO";
      state = "upcoming";
      ariaLabel = `距离订婚喜宴还有 ${diffDays} 天`;
    } else if (diffDays === 0) {
      label = "就是今天";
      num = "囍";
      unit = "宜订婚";
      sub = "TODAY";
      state = "today";
      ariaLabel = "订婚喜宴就是今天";
    } else {
      label = "喜事已至";
      num = "囍";
      unit = "谢谢你来";
      sub = "LOVE FOREVER";
      state = "past";
      ariaLabel = "订婚喜事已至，谢谢你来";
    }

    const setText = (selector, text) => {
      const element = $(selector, countdown);
      if (element) element.textContent = text;
    };

    setText("[data-countdown-label]", label);
    setText("[data-countdown-num]", num);
    setText("[data-countdown-unit]", unit);
    setText("[data-countdown-sub]", sub);
    countdown.dataset.state = state;
    countdown.classList.toggle("is-wide", isUpcoming && diffDays > 99);
    countdown.setAttribute("aria-label", ariaLabel);
  }

  /* ==========================================================================
     故事与流程
     ========================================================================== */

  function renderStory() {
    const list = $("[data-story-list]");
    if (!list) return;

    const tones = ["paper", "red", "gold", "green"];
    const story = Array.isArray(CONFIG.story) ? CONFIG.story : [];
    const fragment = document.createDocumentFragment();

    story.forEach((item, index) => {
      const tone = tones.includes(item.tone) ? item.tone : tones[index % tones.length];
      const date = String(item.date ?? "").replace("{date}", dateInfo.dot);
      const li = document.createElement("li");
      li.className = `story-card story-card--${tone}`;
      li.tabIndex = 0;
      li.innerHTML = `
        <div class="story-card__surface">
          <div class="story-card__body">
            <div class="story-card__top">
              <span class="story-card__no">${String(index + 1).padStart(2, "0")}</span>
              <span class="story-card__date">${escapeHTML(date)}</span>
            </div>
            <h3 class="story-card__title">${escapeHTML(item.title)}</h3>
            <p class="story-card__text">${escapeHTML(item.text)}</p>
          </div>
          <div class="story-card__stub">
            <span class="story-card__stamp">${escapeHTML(item.stamp)}</span>
            <span class="story-card__barcode" aria-hidden="true"></span>
            <span class="story-card__stub-note" aria-hidden="true">ADMIT ONE</span>
          </div>
        </div>
      `;
      fragment.appendChild(li);
    });

    list.replaceChildren(fragment);
  }

  function initStoryCards() {
    const list = $("[data-story-list]");
    if (!list) return;

    const cards = () => $$(".story-card", list);
    const closeAll = () => cards().forEach((card) => card.classList.remove("is-active"));

    const toggle = (card) => {
      const isActive = card.classList.contains("is-active");
      closeAll();
      if (!isActive) card.classList.add("is-active");
    };

    list.addEventListener("click", (event) => {
      const card = event.target.closest(".story-card");
      if (!card || !list.contains(card)) return;
      toggle(card);
    });

    list.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const card = event.target.closest(".story-card");
      if (!card || !list.contains(card)) return;
      event.preventDefault();
      toggle(card);
    });

    document.addEventListener("click", (event) => {
      if (!event.target.closest(".story-card")) closeAll();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeAll();
    });
  }

  function normalizeStoryQuotes(value) {
    const items = (Array.isArray(value) ? value : [])
      .map((item) => String(item ?? "").trim())
      .filter(Boolean)
      .slice(0, 24);
    return items.length >= 2 ? items : DEFAULT_STORY_QUOTES;
  }

  function initStoryQuote() {
    const button = $("[data-story-quote]");
    if (!button) return;

    const text = $("[data-story-quote-text]", button);
    const status = $("[data-story-quote-status]");
    if (!text) return;

    const quotes = normalizeStoryQuotes(CONFIG.storyQuotes);
    let index = 0;

    function showQuote(nextIndex, announce) {
      index = nextIndex;
      const quote = quotes[index];
      text.textContent = quote;
      button.setAttribute("aria-label", `换一句情话，当前：${quote}`);
      if (announce && status) status.textContent = `换了一句：${quote}`;
    }

    showQuote(0, false);
    button.addEventListener("click", () => {
      showQuote((index + 1) % quotes.length, true);
    });
  }

  function renderSchedule() {
    const list = $("[data-schedule-list]");
    if (!list) return;

    const schedule = Array.isArray(CONFIG.schedule) ? CONFIG.schedule : [];
    const fragment = document.createDocumentFragment();

    schedule.forEach((item) => {
      const li = document.createElement("li");
      li.className = "schedule__item";
      li.innerHTML = `
        <time class="schedule__time">${escapeHTML(item.time)}</time>
        <div>
          <span class="schedule__name">${escapeHTML(item.title)}</span>
          <span class="schedule__desc">${escapeHTML(item.note)}</span>
        </div>
      `;
      fragment.appendChild(li);
    });

    list.replaceChildren(fragment);
  }

  /* ==========================================================================
     滚动出现
     ========================================================================== */

  function initReveal() {
    const elements = $$(".reveal");
    if (!elements.length) return;

    if (!("IntersectionObserver" in window) || prefersReducedMotion.matches) {
      elements.forEach((element) => element.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -8% 0px" },
    );

    elements.forEach((element) => observer.observe(element));
  }

  /* ==========================================================================
     顶部导航状态
     ========================================================================== */

  function initHeader() {
    const header = $("[data-header]");
    if (!header) return;

    const update = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 32);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
  }

  /* ==========================================================================
     提示条
     ========================================================================== */

  let toastTimer = 0;

  function showToast(message, duration = 3000) {
    const toast = document.getElementById("toast");
    if (!toast) return;

    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, duration);
  }

  /* ==========================================================================
     彩纸
     ========================================================================== */

  function initConfetti() {
    const canvas = document.getElementById("confetti");
    if (!canvas) return { fire: () => {} };

    const ctx = canvas.getContext("2d");
    if (!ctx) return { fire: () => {} };

    const TAU = Math.PI * 2;
    const MAX_PARTICLES = 520;
    const COLORS = ["#f2b33d", "#fffaee", "#e3412f", "#226b5a", "#efa39e", "#c6231a", "#d8931e"];
    const TEXT_COLORS = ["#f2b33d", "#fffaee", "#e3412f", "#226b5a"];
    const TEXTS = ["囍", "喜", "♥", "✦"];

    let particles = [];
    let rafId = 0;
    let lastTime = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = 1;

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function addParticle(index, total) {
      const fromLeft = index % 2 === 0;
      const originX = fromLeft ? -width * 0.02 : width * 1.02;
      const originY = height * randomBetween(0.72, 0.9);
      const angle = fromLeft ? randomBetween(-1.12, -0.72) : randomBetween(-2.42, -2.02);
      const speedScale = Math.max(0.55, Math.min(1.1, height / 900));
      const speed = randomBetween(520, 1080) * speedScale;

      const roll = Math.random();
      let shape;
      if (roll < 0.46) shape = "rect";
      else if (roll < 0.63) shape = "strip";
      else if (roll < 0.75) shape = "circle";
      else shape = "text";

      const isText = shape === "text";
      particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: randomBetween(760, 1050),
        drag: randomBetween(0.985, 0.992),
        w: isText ? randomBetween(20, 34) : randomBetween(6, 12),
        h: isText ? randomBetween(20, 34) : randomBetween(10, 18),
        color: isText ? pick(TEXT_COLORS) : pick(COLORS),
        shape,
        text: isText ? pick(TEXTS) : "",
        rot: randomBetween(0, TAU),
        vrot: randomBetween(-9, 9),
        flip: randomBetween(0, TAU),
        vflip: randomBetween(-10, 10),
        life: 0,
        ttl: randomBetween(2.8, 4.8),
        opacity: randomBetween(0.84, 1),
      });
    }

    function drawParticle(particle) {
      const fade = Math.min(1, (particle.ttl - particle.life) / 0.7);
      if (fade <= 0) return;

      ctx.save();
      ctx.globalAlpha = Math.max(0, fade) * particle.opacity;
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.rot);
      ctx.fillStyle = particle.color;

      if (particle.shape === "rect") {
        ctx.scale(1, Math.cos(particle.flip));
        ctx.fillRect(-particle.w / 2, -particle.h / 2, particle.w, particle.h);
      } else if (particle.shape === "strip") {
        ctx.scale(Math.cos(particle.flip), 1);
        ctx.fillRect(-particle.w / 2, -particle.h * 1.9, particle.w, particle.h * 3.8);
      } else if (particle.shape === "circle") {
        ctx.beginPath();
        ctx.arc(0, 0, particle.w * 0.36, 0, TAU);
        ctx.fill();
      } else {
        ctx.font = `700 ${particle.w}px "STKaiti", "KaiTi", "Kaiti SC", serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(particle.text, 0, 0);
      }

      ctx.restore();
    }

    function tick(now) {
      if (!lastTime) lastTime = now;
      const dt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      const nextParticles = [];
      particles.forEach((particle) => {
        particle.life += dt;
        const drag = Math.pow(particle.drag, dt * 60);
        particle.vx *= drag;
        particle.vy = particle.vy * drag + particle.gravity * dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.rot += particle.vrot * dt;
        particle.flip += particle.vflip * dt;

        if (particle.life < particle.ttl && particle.y < height + 80) {
          nextParticles.push(particle);
          drawParticle(particle);
        }
      });

      particles = nextParticles;

      if (particles.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
        lastTime = 0;
        ctx.clearRect(0, 0, width, height);
      }
    }

    function fire(count = 80) {
      if (prefersReducedMotion.matches) return;

      const available = Math.max(0, MAX_PARTICLES - particles.length);
      const total = Math.min(count, available);
      if (total <= 0) return;

      for (let index = 0; index < total; index += 1) {
        addParticle(index, total);
      }

      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    resize();
    window.addEventListener("resize", resize, { passive: true });

    $$("[data-confetti]").forEach((button) => {
      button.addEventListener("click", () => {
        if (prefersReducedMotion.matches) {
          showToast("已关闭动态效果，喜气照收不误。", 2200);
          return;
        }
        fire(90);
      });
    });

    const autoFire = () => {
      if (prefersReducedMotion.matches) return;
      window.setTimeout(() => fire(80), 700);
    };

    if (document.readyState === "complete") {
      autoFire();
    } else {
      window.addEventListener("load", autoFire, { once: true });
    }

    return { fire };
  }

  /* ==========================================================================
     抽喜签
     ========================================================================== */

  function normalizeFortunes(value) {
    const items = (Array.isArray(value) ? value : [])
      .map((item) => ({
        title: String(item?.title ?? "").trim(),
        text: String(item?.text ?? "").trim(),
      }))
      .filter((item) => item.title && item.text)
      .slice(0, 32);
    return items.length ? items : DEFAULT_FORTUNES;
  }

  function initFortune() {
    const card = $("[data-fortune-card]");
    if (!card) return;

    const title = $("[data-fortune-title]");
    const text = $("[data-fortune-text]");
    const number = $("[data-fortune-number]");
    const status = $("[data-fortune-status]");
    const fortunes = normalizeFortunes(CONFIG.fortunes);
    let currentIndex = -1;
    let revealed = false;
    let dealTimer = 0;

    function setLabel() {
      card.setAttribute("aria-label", revealed ? "再抽一张喜签" : "抽一张喜签");
    }

    function drawFortune() {
      const total = fortunes.length;
      let nextIndex = 0;
      if (total > 1) {
        if (currentIndex < 0) {
          nextIndex = Math.floor(Math.random() * total);
        } else {
          nextIndex = Math.floor(Math.random() * (total - 1));
          if (nextIndex >= currentIndex) nextIndex += 1;
        }
      }
      currentIndex = nextIndex;
      const fortune = fortunes[nextIndex];

      if (title) title.textContent = fortune.title;
      if (text) text.textContent = fortune.text;
      if (number) number.textContent = `No. ${pad2(nextIndex + 1)}`;

      if (!revealed) {
        revealed = true;
        card.classList.add("is-revealed");
      } else if (!prefersReducedMotion.matches) {
        card.classList.remove("is-dealing");
        void card.offsetWidth;
        card.classList.add("is-dealing");
        window.clearTimeout(dealTimer);
        dealTimer = window.setTimeout(() => card.classList.remove("is-dealing"), 500);
      }

      setLabel();
      if (status) status.textContent = `抽到：${fortune.title}。${fortune.text}`;
    }

    setLabel();
    card.addEventListener("click", drawFortune);
  }

  /* ==========================================================================
     票根盖喜章
     ========================================================================== */

  function initTicketStamp(fireConfetti) {
    const seal = $("[data-ticket-seal]");
    if (!seal) return;

    const ticket = seal.closest(".ticket");
    const status = $("[data-ticket-stamp-status]");
    if (!ticket) return;

    let stampTimer = 0;
    let stampCount = 0;

    seal.addEventListener("click", () => {
      stampCount += 1;
      ticket.classList.remove("is-stamping");
      void ticket.offsetWidth;
      ticket.classList.add("is-stamping");

      window.clearTimeout(stampTimer);
      stampTimer = window.setTimeout(
        () => ticket.classList.remove("is-stamping"),
        prefersReducedMotion.matches ? 1600 : 2400,
      );

      if (status) status.textContent = `喜章已盖好，第 ${stampCount} 枚。`;
      if (typeof fireConfetti === "function") fireConfetti(30);
    });
  }

  /* ==========================================================================
     启动
     ========================================================================== */

  function showConfigError(error) {
    const notice = $("[data-config-notice]");
    const title = $("[data-config-title]");
    const text = $("[data-config-text]");
    const hint = $("[data-config-hint]");
    const message = error instanceof Error && error.message ? error.message : "未知错误";

    document.documentElement.classList.add("config-pending");
    if (notice) {
      notice.hidden = false;
      notice.dataset.state = "error";
      notice.setAttribute("role", "alert");
    }
    document.title = "配置加载失败 · 订婚喜宴";
    if (title) title.textContent = "配置加载失败";
    if (text) text.textContent = message;
    if (hint) hint.hidden = false;
  }

  async function init() {
    try {
      const config = await loadConfig();
      applyConfig(config);

      bindContent();
      renderStory();
      initStoryCards();
      initStoryQuote();
      renderSchedule();
      updateCountdown();
      fitTicketNames();

      initHeader();
      initReveal();

      const confetti = initConfetti();
      initFortune();
      initTicketStamp(confetti.fire);

      window.setInterval(() => {
        updateCountdown();
        updateTogetherDays();
      }, 30000);

      window.addEventListener("resize", fitTicketNames, { passive: true });
      if (document.readyState === "complete") {
        fitTicketNames();
      } else {
        window.addEventListener("load", fitTicketNames, { once: true });
      }
    } catch (error) {
      console.error("初始化订婚页失败。", error);
      showConfigError(error);
      return;
    }

    const notice = $("[data-config-notice]");
    if (notice) notice.hidden = true;
    document.documentElement.classList.remove("config-pending");
  }

  init();
})();
