(function () {
  "use strict";

  const DATA = window.GROUP_REPORT_DATA;
  if (!DATA) return;

  const NS = "http://www.w3.org/2000/svg";
  const C = {
    ink: "#17162b",
    faint: "#77758a",
    grid: "rgba(23,22,43,0.13)",
    human: "#a8e527",
    bot: "#ff6464",
    system: "#b9b6c6",
    indigo: "#4f5dff",
    coral: "#ff6464",
    violet: "#8d5cff",
    yellow: "#ffd84a",
    aqua: "#35c9c1",
  };

  const fmt = (value) =>
    new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(value);

  const compact = (value) =>
    value >= 10000 ? `${fmt(value / 10000)}万` : fmt(value);

  const escapeHtml = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");

  function axisScale(maxValue, divisions = 4) {
    if (!Number.isFinite(maxValue) || maxValue <= 0) return divisions;
    const rawStep = maxValue / divisions;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const ratio = rawStep / magnitude;
    const niceRatio = ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10;
    return niceRatio * magnitude * divisions;
  }

  function showEmpty(selector, message) {
    const container = document.querySelector(selector);
    if (!container) return;
    container.replaceChildren();
    const note = document.createElement("div");
    note.className = "empty-state";
    note.textContent = message;
    container.appendChild(note);
  }

  function svg(tag, attrs = {}, text = null) {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value !== null && value !== undefined) node.setAttribute(key, String(value));
    }
    if (text !== null) node.textContent = text;
    return node;
  }

  function addSvg(selector, viewBox) {
    const container = document.querySelector(selector);
    if (!container) return null;
    container.replaceChildren();
    const root = svg("svg", {
      viewBox,
      role: "img",
      "aria-label": container.dataset.ariaLabel || "数据图表",
      preserveAspectRatio: "xMidYMid meet",
    });
    container.appendChild(root);
    return root;
  }

  const tooltip = document.createElement("div");
  tooltip.className = "chart-tooltip";
  document.body.appendChild(tooltip);

  function showTip(event, html) {
    tooltip.innerHTML = html;
    tooltip.style.left = `${event.clientX}px`;
    tooltip.style.top = `${event.clientY}px`;
    tooltip.classList.add("is-visible");
  }

  function attachTip(node, html) {
    node.addEventListener("mouseenter", (event) => showTip(event, html));
    node.addEventListener("mousemove", (event) => {
      tooltip.style.left = `${event.clientX}px`;
      tooltip.style.top = `${event.clientY}px`;
    });
    node.addEventListener("mouseleave", () => tooltip.classList.remove("is-visible"));
  }

  function renderMonthly() {
    const root = addSvg("#monthly-chart", "0 0 900 345");
    if (!root) return;
    const entries = Object.entries(DATA.monthly).sort((a, b) =>
      a[0].localeCompare(b[0])
    );
    const W = 900;
    const H = 345;
    const m = { top: 26, right: 18, bottom: 50, left: 58 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;
    const max = Math.max(...entries.map(([, v]) => v.total), 1);
    const yMax = axisScale(max, 4);
    const step = yMax / 4;
    const y = (v) => m.top + ph - (v / yMax) * ph;
    const xStep = pw / entries.length;
    const barW = Math.min(43, xStep * 0.6);

    for (let i = 0; i <= 4; i += 1) {
      const value = i * step;
      root.appendChild(
        svg("line", {
          x1: m.left,
          x2: W - m.right,
          y1: y(value),
          y2: y(value),
          stroke: C.grid,
        })
      );
      root.appendChild(
        svg(
          "text",
          { x: m.left - 10, y: y(value) + 4, "text-anchor": "end", fill: C.faint, "font-size": 10 },
          i === 0 ? "0" : compact(value)
        )
      );
    }

    entries.forEach(([month, item], index) => {
      const cx = m.left + index * xStep + xStep / 2;
      const x = cx - barW / 2;
      let cursor = m.top + ph;
      [
        ["human", item.human, C.human, "群友"],
        ["bot", item.bot, C.bot, "机器人"],
        ["system", item.system, C.system, "系统"],
      ].forEach(([key, value, color, label]) => {
        if (!value) return;
        const h = (value / yMax) * ph;
        cursor -= h;
        const rect = svg("rect", {
          x,
          y: cursor,
          width: barW,
          height: h,
          rx: 3,
          fill: color,
          stroke: C.ink,
          "stroke-width": 0.7,
        });
        attachTip(
          rect,
          `<strong>${month}</strong><br>${label}：${fmt(value)} 条<br>合计：${fmt(item.total)} 条`
        );
        root.appendChild(rect);
      });
      root.appendChild(
        svg(
          "text",
          {
            x: cx,
            y: y(item.total) - 6,
            "text-anchor": "middle",
            fill: C.ink,
            "font-size": 9,
            "font-weight": 800,
          },
          fmt(item.total)
        )
      );
      root.appendChild(
        svg(
          "text",
          { x: cx, y: H - 25, "text-anchor": "middle", fill: C.faint, "font-size": 10 },
          `${Number(month.slice(5))}月`
        )
      );
      if (month === DATA.meta.partial_month) {
        root.appendChild(
          svg(
            "text",
            { x: cx, y: H - 9, "text-anchor": "middle", fill: C.faint, "font-size": 8 },
            `至${Number(DATA.meta.coverage_end.slice(8, 10))}日`
          )
        );
      }
    });
  }

  function renderWeekly() {
    const root = addSvg("#weekly-chart", "0 0 900 190");
    if (!root) return;
    const entries = Object.entries(DATA.weekly_human).sort((a, b) =>
      a[0].localeCompare(b[0])
    );
    if (!entries.length) {
      root.parentElement.textContent = "所选年份没有群友文字时间线。";
      return;
    }
    const W = 900;
    const H = 190;
    const m = { top: 18, right: 14, bottom: 30, left: 46 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;
    const max = Math.max(...entries.map(([, v]) => v), 1);
    const x = (i) => m.left + (i / Math.max(1, entries.length - 1)) * pw;
    const y = (v) => m.top + ph - (v / max) * ph;
    [0, 0.5, 1].forEach((r) => {
      const yy = m.top + ph * (1 - r);
      root.appendChild(svg("line", { x1: m.left, x2: W - m.right, y1: yy, y2: yy, stroke: C.grid }));
      root.appendChild(
        svg(
          "text",
          { x: m.left - 8, y: yy + 4, "text-anchor": "end", fill: C.faint, "font-size": 9 },
          fmt(Math.round(max * r))
        )
      );
    });
    const pts = entries.map(([, v], i) => `${x(i)},${y(v)}`);
    root.appendChild(
      svg("path", {
        d: `M ${m.left},${m.top + ph} L ${pts.join(" L ")} L ${W - m.right},${m.top + ph} Z`,
        fill: "rgba(79,93,255,0.13)",
      })
    );
    root.appendChild(
      svg("polyline", {
        points: pts.join(" "),
        fill: "none",
        stroke: C.indigo,
        "stroke-width": 2.6,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
      })
    );
    entries.forEach(([week, value], i) => {
      const dot = svg("circle", {
        cx: x(i),
        cy: y(value),
        r: i === entries.length - 1 ? 4 : 2.3,
        fill: i === entries.length - 1 ? C.coral : C.indigo,
        stroke: "#fff",
        "stroke-width": 1.2,
      });
      attachTip(dot, `<strong>${week}</strong><br>群友 ${fmt(value)} 条`);
      root.appendChild(dot);
      if (i % 5 === 0 || i === entries.length - 1) {
        root.appendChild(
          svg(
            "text",
            { x: x(i), y: H - 10, "text-anchor": "middle", fill: C.faint, "font-size": 8 },
            week.slice(-2)
          )
        );
      }
    });
  }

  function renderHourly() {
    const root = addSvg("#hour-chart", "0 0 900 315");
    if (!root) return;
    const peakHour = DATA.hourly.human.some((value) => value > 0)
      ? DATA.hourly.human.indexOf(Math.max(...DATA.hourly.human))
      : DATA.hourly.all.indexOf(Math.max(...DATA.hourly.all));
    const peakCount =
      DATA.hourly.human[peakHour] > 0
        ? DATA.hourly.human[peakHour]
        : DATA.hourly.all[peakHour];
    const W = 900;
    const H = 315;
    const m = { top: 35, right: 20, bottom: 44, left: 58 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;
    const max = Math.max(...DATA.hourly.all, 1);
    const yMax = axisScale(max, 4);
    const xStep = pw / 24;
    const barW = xStep * 0.68;
    const y = (v) => m.top + ph - (v / yMax) * ph;
    for (let i = 0; i <= 4; i += 1) {
      const value = (yMax / 4) * i;
      root.appendChild(
        svg("line", { x1: m.left, x2: W - m.right, y1: y(value), y2: y(value), stroke: C.grid })
      );
      root.appendChild(
        svg(
          "text",
          { x: m.left - 9, y: y(value) + 4, "text-anchor": "end", fill: C.faint, "font-size": 9 },
          i === 0 ? "0" : compact(value)
        )
      );
    }
    for (let hour = 0; hour < 24; hour += 1) {
      const x = m.left + hour * xStep + (xStep - barW) / 2;
      let cursor = m.top + ph;
      [
        ["human", DATA.hourly.human[hour], C.human, "群友"],
        ["bot", DATA.hourly.bot[hour], C.bot, "机器人"],
        ["system", DATA.hourly.system[hour], C.system, "系统"],
      ].forEach(([key, value, color, label]) => {
        if (!value) return;
        const h = (value / yMax) * ph;
        cursor -= h;
        const rect = svg("rect", {
          x,
          y: cursor,
          width: barW,
          height: h,
          rx: 3,
          fill: color,
          stroke: hour === peakHour ? C.ink : "none",
          "stroke-width": hour === peakHour ? 2 : 0,
        });
        attachTip(
          rect,
          `<strong>${String(hour).padStart(2, "0")}:00</strong><br>${label}：${fmt(
            value
          )} 条<br>合计：${fmt(DATA.hourly.all[hour])} 条`
        );
        root.appendChild(rect);
      });
      if (hour % 3 === 0 || hour === peakHour) {
        root.appendChild(
          svg(
            "text",
            {
              x: m.left + hour * xStep + xStep / 2,
              y: H - 20,
              "text-anchor": "middle",
              fill: hour === peakHour ? C.coral : C.faint,
              "font-size": 9,
              "font-weight": hour === peakHour ? 900 : 400,
            },
            `${hour}`
          )
        );
      }
    }
    if (peakCount > 0) {
      root.appendChild(
        svg(
          "text",
          {
            x: m.left + peakHour * xStep + xStep / 2,
            y: Math.max(14, y(peakCount) - 10),
            "text-anchor": "middle",
            fill: C.coral,
            "font-size": 10,
            "font-weight": 900,
          },
          `${String(peakHour).padStart(2, "0")}:00 · ${fmt(peakCount)} 条`
        )
      );
    }
  }

  function renderWeekday() {
    const root = addSvg("#weekday-chart", "0 0 460 245");
    if (!root) return;
    const labels = ["日", "一", "二", "三", "四", "五", "六"];
    const values = DATA.weekday.human;
    const W = 460;
    const H = 245;
    const m = { top: 20, right: 12, bottom: 38, left: 42 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;
    const max = Math.max(...values, 1);
    const step = pw / 7;
    const barW = Math.min(34, step * 0.58);
    values.forEach((value, index) => {
      const h = (value / max) * ph;
      const x = m.left + index * step + (step - barW) / 2;
      const yy = m.top + ph - h;
      const rect = svg("rect", {
        x,
        y: yy,
        width: barW,
        height: h,
        rx: 5,
        fill: index === 0 ? C.coral : index === 3 ? C.indigo : C.human,
        stroke: C.ink,
        "stroke-width": 1,
      });
      attachTip(rect, `<strong>周${labels[index]}</strong><br>群友 ${fmt(value)} 条`);
      root.appendChild(rect);
      root.appendChild(
        svg(
          "text",
          { x: x + barW / 2, y: H - 16, "text-anchor": "middle", fill: C.faint, "font-size": 9 },
          labels[index]
        )
      );
    });
  }

  function renderTopicTrend() {
    const root = addSvg("#topic-trend-chart", "0 0 900 360");
    if (!root) return;
    const topics = DATA.topics.items.slice(0, 6);
    const months = Object.keys(DATA.monthly).sort();
    if (!topics.length || !months.length) {
      root.parentElement.textContent = "还没有可绘制的主题。可在配置中补充 topics。";
      return;
    }
    const colors = [C.indigo, C.coral, "#91c91b", C.yellow, C.violet, C.aqua];
    const W = 900;
    const H = 360;
    const m = { top: 20, right: 18, bottom: 64, left: 48 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;
    const max = Math.max(
      ...topics.flatMap((topic) => Object.values(topic.by_month || {})),
      1
    );
    const yMax = axisScale(max, 4);
    const x = (i) =>
      m.left + (i / Math.max(1, months.length - 1)) * pw;
    const y = (v) => m.top + ph - (v / yMax) * ph;
    for (let i = 0; i <= 4; i += 1) {
      const value = (yMax / 4) * i;
      root.appendChild(
        svg("line", { x1: m.left, x2: W - m.right, y1: y(value), y2: y(value), stroke: C.grid })
      );
      root.appendChild(
        svg(
          "text",
          { x: m.left - 8, y: y(value) + 4, "text-anchor": "end", fill: C.faint, "font-size": 9 },
          fmt(value)
        )
      );
    }
    months.forEach((month, i) => {
      root.appendChild(
        svg(
          "text",
          { x: x(i), y: H - 43, "text-anchor": "middle", fill: C.faint, "font-size": 9 },
          `${Number(month.slice(5))}月`
        )
      );
    });
    topics.forEach((topic, ti) => {
      const pts = months.map(
        (month, i) => `${x(i)},${y(topic.by_month[month] || 0)}`
      );
      root.appendChild(
        svg("polyline", {
          points: pts.join(" "),
          fill: "none",
          stroke: colors[ti],
          "stroke-width": 2.4,
          "stroke-linejoin": "round",
          "stroke-linecap": "round",
        })
      );
      months.forEach((month, i) => {
        const dot = svg("circle", {
          cx: x(i),
          cy: y(topic.by_month[month] || 0),
          r: 2.8,
          fill: colors[ti],
          stroke: "#fff",
          "stroke-width": 1,
        });
        attachTip(
          dot,
          `<strong>${escapeHtml(topic.topic)}</strong><br>${month}：${fmt(
            topic.by_month[month] || 0
          )} 条`
        );
        root.appendChild(dot);
      });
    });
    topics.forEach((topic, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      const lx = m.left + col * 265;
      const ly = H - 16 + row * 16;
      root.appendChild(
        svg("line", {
          x1: lx,
          x2: lx + 18,
          y1: ly - 3,
          y2: ly - 3,
          stroke: colors[index],
          "stroke-width": 3,
          "stroke-linecap": "round",
        })
      );
      root.appendChild(
        svg("text", { x: lx + 24, y: ly, fill: C.faint, "font-size": 9 }, topic.topic)
      );
    });
  }

  function makeBars(selector, items, options) {
    const root = document.querySelector(selector);
    if (!root) return;
    root.replaceChildren();
    const max = Math.max(...items.map((item) => item.value), 1);
    items.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = options.rowClass;
      const name = document.createElement("span");
      name.className = options.nameClass;
      name.textContent = item.label;
      const track = document.createElement("div");
      track.className = options.trackClass;
      const fill = document.createElement("div");
      fill.className = options.fillClass;
      fill.style.width = `${(item.value / max) * 100}%`;
      fill.style.opacity = String(Math.max(0.62, 1 - index * 0.025));
      track.appendChild(fill);
      const value = document.createElement("span");
      value.className = options.valueClass;
      value.textContent = item.display || fmt(item.value);
      row.append(name, track, value);
      root.appendChild(row);
    });
  }

  function renderMemberBars() {
    makeBars(
      "#member-bars",
      DATA.memberProfiles.slice(0, 12).map((member) => ({
        label: member.display_name,
        value: member.message_records,
        display: `${member.share_of_human_messages_percent}%`,
      })),
      {
        rowClass: "voice-row",
        nameClass: "voice-name",
        trackClass: "voice-track",
        fillClass: "voice-fill",
        valueClass: "voice-value",
      }
    );
  }

  function renderSampleBars() {
    const strata = DATA.images.sampleCategories.strata || [];
    for (const [selector, stratum] of [
      [
        "#sample-top-bars",
        strata[0] || { label: "图片样本", total: 0, counts: {} },
      ],
      [
        "#sample-random-bars",
        strata[1] || { label: "另一组图片样本", total: 0, counts: {} },
      ],
    ]) {
      const root = document.querySelector(selector);
      if (!root) continue;
      root.replaceChildren();
      const names = DATA.images.sampleCategories.category_names;
      const entries = Object.entries(stratum.counts).sort((a, b) => b[1] - a[1]);
      if (!entries.length) {
        showEmpty(selector, "没有预分类的图片样本。");
        continue;
      }
      const max = entries[0][1] || 1;
      entries.forEach(([code, count]) => {
        const row = document.createElement("div");
        row.className = "sample-row";
        const label = document.createElement("span");
        label.className = "sample-label";
        label.textContent = `${code} · ${names[code] || code}`;
        const track = document.createElement("div");
        track.className = "sample-track";
        const fill = document.createElement("div");
        fill.className = "sample-fill";
        fill.style.width = `${(count / max) * 100}%`;
        track.appendChild(fill);
        const value = document.createElement("span");
        value.className = "sample-value";
        value.textContent = `${count} · ${((count / Math.max(1, stratum.total)) * 100).toFixed(1)}%`;
        row.append(label, track, value);
        root.appendChild(row);
      });
    }
  }

  function renderVoiceAndBotBars() {
    makeBars(
      "#human-voice-bars",
      DATA.audio.human.by_member.map((member) => ({
        label: member.display_name,
        value: member.parts,
        display: `${member.parts} 条`,
      })),
      {
        rowClass: "voice-row",
        nameClass: "voice-name",
        trackClass: "voice-track",
        fillClass: "voice-fill",
        valueClass: "voice-value",
      }
    );
    makeBars(
      "#bot-bars",
      DATA.botMembers.slice(0, 12).map((bot) => ({
        label: bot.display_name,
        value: bot.message_records,
        display: fmt(bot.message_records),
      })),
      {
        rowClass: "bot-row",
        nameClass: "bot-name",
        trackClass: "bot-track",
        fillClass: "bot-fill",
        valueClass: "bot-value",
      }
    );
  }

  function initCalendarTips() {
    document.querySelectorAll(".calendar-day[data-count]").forEach((cell) => {
      attachTip(
        cell,
        `<strong>${cell.dataset.date}</strong><br>群友 ${fmt(
          Number(cell.dataset.count)
        )} 条`
      );
    });
  }

  function initLightbox() {
    const lightbox = document.querySelector("#lightbox");
    const inner = document.querySelector("#lightbox-content");
    if (!lightbox || !inner) return;
    const close = () => lightbox.classList.remove("is-open");
    document.querySelectorAll("[data-lightbox-image]").forEach((card) => {
      card.addEventListener("click", () => {
        inner.innerHTML = `
        <img src="${escapeHtml(card.dataset.imageSrc)}" alt="${escapeHtml(card.dataset.imageTitle)}">
          <h3>${escapeHtml(card.dataset.imageTitle)}</h3>
          <p>${escapeHtml(card.dataset.imageCaption)}</p>
          <p style="margin-top:8px"><strong>${escapeHtml(card.dataset.imageRefs)}</strong></p>`;
        lightbox.classList.add("is-open");
      });
    });
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) close();
    });
    document.querySelectorAll("[data-close-lightbox]").forEach((button) => {
      button.addEventListener("click", close);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
  }

  function initRandomMemory() {
    const button = document.querySelector("#random-memory-btn");
    const lightbox = document.querySelector("#lightbox");
    const inner = document.querySelector("#lightbox-content");
    if (!button || !lightbox || !inner) return;
    button.addEventListener("click", () => {
      const pool = [
        ...DATA.moments.map((moment) => ({
          type: "名场面",
          title: moment.title,
          body: moment.note,
          quote: moment.messages[0]?.text || "",
          meta: `${moment.date} · ${moment.badge}`,
        })),
        ...DATA.memberProfiles.map((member) => ({
          type: "群友画像",
          title: `${member.display_name} · ${member.title}`,
          body: member.summary,
          quote: member.signature_phrase || "",
          meta: `${fmt(member.message_records)} 条 · ${member.active_days} 个活跃日`,
        })),
        ...DATA.hotPhrases.map((phrase) => ({
          type: "年度热梗",
          title: `「${phrase.phrase}」`,
          body: `被 ${phrase.distinct_members} 位群友使用，共出现 ${phrase.count} 次。`,
          quote: phrase.example.text,
          meta: `${phrase.first_time.slice(0, 10)} — ${phrase.last_time.slice(0, 10)}`,
        })),
      ];
      if (!pool.length) {
        inner.innerHTML =
          '<h3>还没有可抽取的片段</h3><p>先在配置中加入 moments 或精选图片，再回来试试。</p>';
        lightbox.classList.add("is-open");
        return;
      }
      const pick = pool[Math.floor(Math.random() * pool.length)];
      inner.innerHTML = `
        <div style="font-size:11px;font-weight:900;color:#4f5dff;letter-spacing:.08em">随机抽取 · ${escapeHtml(pick.type)}</div>
        <h3 style="margin-top:8px">${escapeHtml(pick.title)}</h3>
        <p style="font-size:14px;line-height:1.8">${escapeHtml(pick.body)}</p>
        ${pick.quote ? `<blockquote style="margin:14px 0 0;padding:12px 14px;border-left:5px solid #4f5dff;background:#fff9ed;font-weight:800">${escapeHtml(pick.quote)}</blockquote>` : ""}
        <p style="margin-top:10px;color:#77758a">${escapeHtml(pick.meta)}</p>`;
      lightbox.classList.add("is-open");
    });
  }

  function initMonthChips() {
    document.querySelectorAll(".month-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const detail = document.querySelector(`#month-${chip.dataset.month}`);
        if (!detail) return;
        detail.open = true;
        detail.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }

  function initScrollUi() {
    const progress = document.querySelector(".progress-bar");
    const links = [...document.querySelectorAll(".site-nav a")];
    const sections = [...document.querySelectorAll("section[id], footer[id]")];
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progress) progress.style.width = `${max > 0 ? (window.scrollY / max) * 100 : 0}%`;
      let current = sections[0]?.id || "";
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= window.innerHeight * 0.34) {
          current = section.id;
        }
      }
      links.forEach((link) =>
        link.classList.toggle("is-active", link.getAttribute("href") === `#${current}`)
      );
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  function initReveal() {
    const nodes = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) {
      nodes.forEach((node) => node.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06 }
    );
    nodes.forEach((node) => observer.observe(node));
  }

  renderMonthly();
  renderWeekly();
  renderHourly();
  renderWeekday();
  renderTopicTrend();
  renderMemberBars();
  renderSampleBars();
  renderVoiceAndBotBars();
  initCalendarTips();
  initLightbox();
  initRandomMemory();
  initMonthChips();
  initScrollUi();
  initReveal();

  window.addEventListener("beforeprint", () => {
    document.querySelectorAll(".reveal").forEach((node) => node.classList.add("is-visible"));
    document.querySelectorAll("details").forEach((detail) => {
      if (detail.classList.contains("month-detail")) detail.open = true;
    });
    tooltip.classList.remove("is-visible");
  });
})();
