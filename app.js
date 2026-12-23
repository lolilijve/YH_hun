(() => {
  "use strict";

  /* ==========================================================================
     订婚展示页 · 配置区
     想换名字、日期、地点、故事、流程或示例祝福，只改这里即可。
     修改后保存，刷新页面就能看到。
     ========================================================================== */

  const CONFIG = {
    groom: "予安",
    bride: "知夏",

    // 建议保留时区，方便“记进日历”和倒计时计算。
    date: "2026-12-28T18:18:00+08:00",
    timeZone: "Asia/Shanghai",
    lunar: "丙午年 · 冬月",

    venue: "杭州 · 湖畔宴会厅",
    address: "杭州市上城区湖滨路 88 号 3 楼",

    // 用于计算“一起走过多少天”，只写日期即可。
    togetherSince: "2021-05-20",

    // 故事卡片。tone 可选：paper / red / gold / green；date 里的 {date} 会自动替换成喜宴日期。
    story: [
      {
        date: "2021.05.20",
        title: "半颗橘子",
        text: "朋友的生日局上，你坐在角落剥橘子，顺手分了我一半。那是我吃过最甜的一瓣。",
        stamp: "初见",
        tone: "paper",
      },
      {
        date: "2022.03.14",
        title: "凌晨两点的消息",
        text: "加班到很晚，你发来一句「到家了吗」。我盯着屏幕，笑了很久。",
        stamp: "心动",
        tone: "gold",
      },
      {
        date: "2024.10.02",
        title: "同一屋檐",
        text: "我们搬进同一个屋檐，为一只猫叫什么名字争论了一整周，最后它叫「橘子」。",
        stamp: "决定",
        tone: "green",
      },
      {
        date: "{date}",
        title: "以后都写在一起",
        text: "你说：「要不，把以后都写在一起吧。」我说：「好。」",
        stamp: "订婚",
        tone: "red",
      },
    ],

    // 当日流程。
    schedule: [
      { time: "17:30", title: "签到入席", note: "先吃颗糖，把喜气揣进口袋" },
      { time: "18:18", title: "订婚仪式", note: "重点环节，记得看我们" },
      { time: "18:48", title: "正式开席", note: "筷子别客气，吃好喝好" },
      { time: "19:30", title: "互动游戏", note: "赢了有奖，输了……罚酒" },
      { time: "20:30", title: "切蛋糕", note: "甜的部分，一起分担" },
      { time: "21:00", title: "自由合影", note: "把今晚装进相册" },
    ],

    // 祝福墙开头的示例祝福。清空数组后，祝福墙会显示空状态。
    sampleWishes: [
      { name: "阿柚", message: "祝你们把日子过成糖，甜到掉牙！" },
      { name: "隔壁桌的小王", message: "从今天起，吃饭有人抢最后一只虾，回家有人留一盏灯。" },
      { name: "远道而来的朋友", message: "愿你们年年有今日，岁岁有今朝，吵完架还记得给对方留门。" },
    ],
  };

  /* ==========================================================================
     小工具
     ========================================================================== */

  const DAY_MS = 24 * 60 * 60 * 1000;
  const MAX_WISH_NAME = 20;
  const MAX_WISH_MESSAGE = 90;
  const MAX_STORED_WISHES = 60;
  const WISH_STORAGE_KEY = "yu-hun-engagement-wishes-v1";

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

  /* ==========================================================================
     日期：所有日期都按配置的时区来算，避免跨时区时显示少一天
     ========================================================================== */

  let timeZone = CONFIG.timeZone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format();
  } catch (error) {
    timeZone = "Asia/Shanghai";
    console.warn("timeZone 无法识别，已改用 Asia/Shanghai。", error);
  }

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

  const rawEventDate = new Date(CONFIG.date);
  const eventDateIsValid = !Number.isNaN(rawEventDate.getTime());
  const eventDate = eventDateIsValid ? rawEventDate : new Date();

  if (!eventDateIsValid) {
    console.warn("CONFIG.date 不是有效日期，页面已改用当前时间展示，请检查配置。");
  }

  const eventParts = getZonedParts(eventDate, timeZone);
  const dateInfo = {
    year: eventParts.year,
    month: eventParts.month,
    day: eventParts.day,
    dot: `${eventParts.year}.${pad2(eventParts.month)}.${pad2(eventParts.day)}`,
    cn: `${eventParts.year}年${eventParts.month}月${eventParts.day}日`,
    weekday: getWeekdayCN(eventDate, timeZone),
    time: `${pad2(eventParts.hour)}:${pad2(eventParts.minute)}`,
    serial: `${eventParts.year}${pad2(eventParts.month)}${pad2(eventParts.day)}`,
  };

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
    const tilts = [-1.5, 1.2, -0.9, 1.45];
    const story = Array.isArray(CONFIG.story) ? CONFIG.story : [];
    const fragment = document.createDocumentFragment();

    story.forEach((item, index) => {
      const tone = tones.includes(item.tone) ? item.tone : tones[index % tones.length];
      const date = String(item.date ?? "").replace("{date}", dateInfo.dot);
      const li = document.createElement("li");
      li.className = `story-card story-card--${tone}`;
      li.style.setProperty("--tilt", `${tilts[index % tilts.length]}deg`);
      li.innerHTML = `
        <div class="story-card__top">
          <span class="story-card__no">${String(index + 1).padStart(2, "0")}</span>
          <span class="story-card__date">${escapeHTML(date)}</span>
        </div>
        <h3 class="story-card__title">${escapeHTML(item.title)}</h3>
        <p class="story-card__text">${escapeHTML(item.text)}</p>
        <span class="story-card__stamp">${escapeHTML(item.stamp)}</span>
      `;
      fragment.appendChild(li);
    });

    list.replaceChildren(fragment);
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
     祝福墙
     ========================================================================== */

  function loadStoredWishes() {
    try {
      const raw = window.localStorage.getItem(WISH_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];

      return parsed
        .filter((item) => item && typeof item.name === "string" && typeof item.message === "string")
        .map((item, index) => ({
          id: typeof item.id === "string" && item.id ? item.id : `wish-${index}-${Date.now()}`,
          name: item.name.trim().slice(0, MAX_WISH_NAME),
          message: item.message.trim().slice(0, MAX_WISH_MESSAGE),
          at: typeof item.at === "string" ? item.at : "",
        }))
        .filter((item) => item.message)
        .slice(-MAX_STORED_WISHES);
    } catch (error) {
      console.warn("读取本地祝福失败，本次页面将只显示内存中的祝福。", error);
      return [];
    }
  }

  function initWishes(fireConfetti) {
    const form = $("[data-wish-form]");
    const list = $("[data-wish-list]");
    const emptyState = $("[data-wish-empty]");
    const total = $("[data-wish-total]");
    const count = $("[data-wish-count]");
    const nameInput = form ? form.elements.namedItem("name") : null;
    const messageInput = form ? form.elements.namedItem("message") : null;

    const seedWishes = (Array.isArray(CONFIG.sampleWishes) ? CONFIG.sampleWishes : [])
      .map((item, index) => ({
        id: `seed-${index}`,
        name: String(item?.name ?? "匿名").trim().slice(0, MAX_WISH_NAME) || "匿名",
        message: String(item?.message ?? "").trim().slice(0, MAX_WISH_MESSAGE),
      }))
      .filter((item) => item.message);

    let storedWishes = loadStoredWishes();

    const NOTE_STYLES = [
      { bg: "#fff9ec", tape: "rgba(242, 179, 61, 0.78)" },
      { bg: "#fbe6c0", tape: "rgba(198, 35, 26, 0.5)" },
      { bg: "#e6efe1", tape: "rgba(34, 107, 90, 0.5)" },
      { bg: "#f8dcd6", tape: "rgba(242, 179, 61, 0.78)" },
    ];
    const NOTE_TILTS = [-1.3, 1.1, -0.7, 1.5, -1.0, 0.8];

    function persistWishes() {
      try {
        window.localStorage.setItem(WISH_STORAGE_KEY, JSON.stringify(storedWishes));
        return true;
      } catch (error) {
        console.warn("保存祝福失败，刷新后本次新增的祝福会消失。", error);
        return false;
      }
    }

    function renderWishes(newWishId = null) {
      if (!list) return;

      const wishes = storedWishes
        .slice()
        .reverse()
        .map((wish) => ({ ...wish, isStored: true }))
        .concat(seedWishes);

      const fragment = document.createDocumentFragment();

      wishes.forEach((wish, index) => {
        const style = NOTE_STYLES[index % NOTE_STYLES.length];
        const li = document.createElement("li");
        li.className = "wish-note";
        li.style.setProperty("--note-bg", style.bg);
        li.style.setProperty("--tape", style.tape);
        li.style.setProperty("--tilt", `${NOTE_TILTS[index % NOTE_TILTS.length]}deg`);
        if (wish.id === newWishId) li.classList.add("is-new");

        const text = document.createElement("p");
        text.className = "wish-note__text";
        text.textContent = wish.message;

        const meta = document.createElement("div");
        meta.className = "wish-note__meta";

        const name = document.createElement("span");
        name.className = "wish-note__name";
        name.textContent = wish.name;

        const seal = document.createElement("span");
        seal.className = "wish-note__seal";
        seal.setAttribute("aria-hidden", "true");
        seal.textContent = "喜";

        meta.append(name, seal);
        li.append(text, meta);
        fragment.appendChild(li);
      });

      list.replaceChildren(fragment);

      if (emptyState) emptyState.hidden = wishes.length > 0;
      if (total) total.textContent = String(wishes.length);
    }

    function updateCount() {
      if (!count || !messageInput) return;
      count.textContent = String(messageInput.value.length);
    }

    function setFieldError(fieldName, message) {
      if (!form) return;
      const errorElement = $(`[data-error-for="${fieldName}"]`, form);
      const input = form.elements.namedItem(fieldName);
      if (!errorElement || !input) return;

      errorElement.textContent = message;
      errorElement.hidden = !message;

      if (message) {
        input.setAttribute("aria-invalid", "true");
      } else {
        input.removeAttribute("aria-invalid");
      }
    }

    renderWishes();
    updateCount();

    if (!form || !nameInput || !messageInput) return;

    nameInput.addEventListener("input", () => setFieldError("name", ""));
    messageInput.addEventListener("input", () => {
      setFieldError("message", "");
      updateCount();
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      const name = nameInput.value.trim();
      const message = messageInput.value.trim();
      let firstInvalid = null;

      setFieldError("name", name ? "" : "先留个称呼吧。");
      setFieldError("message", message ? "" : "还没写祝福呢。");

      if (!name) firstInvalid = nameInput;
      if (!message) firstInvalid = firstInvalid || messageInput;

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      const wish = {
        id: `wish-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.slice(0, MAX_WISH_NAME),
        message: message.slice(0, MAX_WISH_MESSAGE),
        at: new Date().toISOString(),
      };

      storedWishes.push(wish);
      if (storedWishes.length > MAX_STORED_WISHES) {
        storedWishes = storedWishes.slice(-MAX_STORED_WISHES);
      }

      const saved = persistWishes();
      renderWishes(wish.id);

      form.reset();
      updateCount();

      if (typeof fireConfetti === "function") fireConfetti(44);
      showToast(
        saved ? "祝福已贴上墙，谢谢你！" : "祝福已贴上墙；浏览器没让保存，刷新后会消失。",
        saved ? 3000 : 4600,
      );
    });
  }

  /* ==========================================================================
     日历与地址
     ========================================================================== */

  function escapeIcsText(value) {
    return String(value ?? "")
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  }

  function formatIcsDate(date) {
    return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  }

  function initActions() {
    const calendarButton = $("[data-add-calendar]");
    const copyButton = $("[data-copy-address]");

    if (calendarButton) {
      calendarButton.addEventListener("click", () => {
        if (!eventDateIsValid) {
          showToast("日期格式好像不对，请检查 app.js 里的 date。", 4200);
          return;
        }

        try {
          const start = new Date(CONFIG.date);
          const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
          const lines = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//YuHun Engagement//CN",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            "BEGIN:VEVENT",
            `UID:yu-hun-${dateInfo.serial}@local`,
            `DTSTAMP:${formatIcsDate(new Date())}`,
            `DTSTART:${formatIcsDate(start)}`,
            `DTEND:${formatIcsDate(end)}`,
            `SUMMARY:${escapeIcsText(`${getGroom()} & ${getBride()}的订婚喜宴`)}`,
            `LOCATION:${escapeIcsText(`${CONFIG.venue}，${CONFIG.address}`)}`,
            `DESCRIPTION:${escapeIcsText("我们订婚啦，欢迎来吃席！")}`,
            "END:VEVENT",
            "END:VCALENDAR",
          ];

          const blob = new Blob([`${lines.join("\r\n")}\r\n`], { type: "text/calendar;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `engagement-${dateInfo.serial}.ics`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
          showToast("日历文件已下载，打开就能添加。");
        } catch (error) {
          console.warn("生成日历文件失败。", error);
          showToast("日历生成失败了，请稍后再试。", 3600);
        }
      });
    }

    if (copyButton) {
      copyButton.addEventListener("click", async () => {
        const text = `${CONFIG.venue}，${CONFIG.address}`;

        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            showToast("地址已复制，可以发给同行的人啦。");
            return;
          }
        } catch (error) {
          // 剪贴板 API 可能被浏览器拦截，继续用下面的降级方案。
        }

        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.top = "0";
        textarea.style.left = "-9999px";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        textarea.setSelectionRange(0, textarea.value.length);

        let copied = false;
        try {
          copied = document.execCommand("copy");
        } catch (error) {
          copied = false;
        }
        textarea.remove();

        if (copied) {
          showToast("地址已复制，可以发给同行的人啦。");
        } else {
          showToast(`复制没成功，请手动复制：${text}`, 5200);
        }
      });
    }
  }

  /* ==========================================================================
     启动
     ========================================================================== */

  function init() {
    bindContent();
    renderStory();
    renderSchedule();
    updateCountdown();
    fitTicketNames();

    initHeader();
    initReveal();

    const confetti = initConfetti();
    initActions();
    initWishes(confetti.fire);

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
  }

  init();
})();
