(function () {
  "use strict";

  const D = window.PRIVATE_REPORT_DATA;
  if (!D) return;

  const NS = "http://www.w3.org/2000/svg";
  const C = {
    ink: "#26333c",
    grid: "rgba(38,51,60,.13)",
    muted: "#879198",
    blue: "#7387a6",
    sage: "#7e9f95",
    sand: "#d5c19f",
    peach: "#d39879",
    plum: "#927c9c",
  };

  const fmt = (value) =>
    new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(
      Number.isFinite(Number(value)) ? Number(value) : 0
    );

  const esc = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");

  const tooltip = document.createElement("div");
  tooltip.className = "tooltip";
  document.body.appendChild(tooltip);

  function showTip(event, html) {
    tooltip.innerHTML = html;
    tooltip.style.left = `${Math.min(window.innerWidth - 290, event.clientX + 12)}px`;
    tooltip.style.top = `${Math.max(8, event.clientY - 48)}px`;
    tooltip.classList.add("visible");
  }

  function hideTip() {
    tooltip.classList.remove("visible");
  }

  function attachTip(node, html) {
    node.addEventListener("mouseenter", (event) => showTip(event, html));
    node.addEventListener("mousemove", (event) => showTip(event, html));
    node.addEventListener("mouseleave", hideTip);
  }

  function svg(tag, attrs = {}, text = null) {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (value !== null && value !== undefined) node.setAttribute(key, value);
    });
    if (text !== null) node.textContent = text;
    return node;
  }

  function addSvg(selector, viewBox) {
    const root = document.querySelector(selector);
    if (!root) return null;
    root.replaceChildren();
    const node = svg("svg", {
      viewBox,
      role: "img",
      "aria-label": root.dataset.label || "年度统计图",
      preserveAspectRatio: "xMidYMid meet",
    });
    root.appendChild(node);
    return node;
  }

  function axisMax(value) {
    if (!Number.isFinite(value) || value <= 0) return 4;
    const raw = value / 4;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const ratio = raw / magnitude;
    const nice = ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10;
    return nice * magnitude * 4;
  }

  function renderMonthly() {
    const root = addSvg("#monthly-chart", "0 0 900 330");
    if (!root) return;
    const entries = Object.entries(D.monthly).sort((a, b) =>
      a[0].localeCompare(b[0])
    );
    if (!entries.length) return;
    const W = 900;
    const H = 330;
    const m = { top: 24, right: 16, bottom: 42, left: 56 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;
    const max = Math.max(...entries.map(([, item]) => item.total), 1);
    const yMax = axisMax(max);
    const stepX = pw / entries.length;
    const barW = Math.min(46, stepX * 0.62);
    const y = (value) => m.top + ph - (value / yMax) * ph;

    for (let i = 0; i <= 4; i += 1) {
      const value = (yMax / 4) * i;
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
          {
            x: m.left - 9,
            y: y(value) + 4,
            "text-anchor": "end",
            fill: C.muted,
            "font-size": 9,
          },
          i === 0 ? "0" : fmt(value)
        )
      );
    }

    entries.forEach(([month, item], index) => {
      const cx = m.left + index * stepX + stepX / 2;
      const x = cx - barW / 2;
      let cursor = m.top + ph;
      [
        ["self", item.self, C.blue, D.labels.self],
        ["other", item.other, C.sage, D.labels.other],
        ["unknown", item.unknown, C.sand, "未归类"],
      ].forEach(([key, value, color, label]) => {
        if (!value) return;
        const height = (value / yMax) * ph;
        cursor -= height;
        const rect = svg("rect", {
          x,
          y: cursor,
          width: barW,
          height,
          rx: 4,
          fill: color,
        });
        attachTip(
          rect,
          `<strong>${esc(month)}</strong><br>${esc(label)}：${fmt(value)} 条<br>合计：${fmt(item.total)} 条`
        );
        root.appendChild(rect);
      });
      root.appendChild(
        svg(
          "text",
          {
            x: cx,
            y: H - 20,
            "text-anchor": "middle",
            fill: C.muted,
            "font-size": 9,
          },
          `${Number(month.slice(5))}月`
        )
      );
    });
  }

  function renderWeekly() {
    const root = addSvg("#weekly-chart", "0 0 900 240");
    if (!root) return;
    const keys = [
      ...new Set(
        ["all", "self", "other"].flatMap((side) =>
          Object.keys(D.weekly[side] || {})
        )
      ),
    ].sort();
    if (!keys.length) return;
    const W = 900;
    const H = 240;
    const m = { top: 20, right: 18, bottom: 28, left: 50 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;
    const series = [
      { key: "all", label: "全部", color: C.ink },
      { key: "self", label: D.labels.self, color: C.blue },
      { key: "other", label: D.labels.other, color: C.sage },
    ];
    const max = Math.max(
      ...series.flatMap((item) => keys.map((key) => D.weekly[item.key][key] || 0)),
      1
    );
    const y = (value) => m.top + ph - (value / max) * ph;
    const x = (index) => m.left + (index / Math.max(1, keys.length - 1)) * pw;
    [0, 0.5, 1].forEach((ratio) => {
      const yy = m.top + ph * (1 - ratio);
      root.appendChild(
        svg("line", { x1: m.left, x2: W - m.right, y1: yy, y2: yy, stroke: C.grid })
      );
      root.appendChild(
        svg(
          "text",
          { x: m.left - 8, y: yy + 4, "text-anchor": "end", fill: C.muted, "font-size": 9 },
          fmt(Math.round(max * ratio))
        )
      );
    });
    series.forEach((item) => {
      const points = keys.map(
        (key, index) => `${x(index)},${y(D.weekly[item.key][key] || 0)}`
      );
      root.appendChild(
        svg("polyline", {
          points: points.join(" "),
          fill: "none",
          stroke: item.color,
          "stroke-width": item.key === "all" ? 2.4 : 1.8,
          "stroke-linejoin": "round",
          "stroke-linecap": "round",
          opacity: item.key === "all" ? 0.9 : 0.82,
        })
      );
      keys.forEach((key, index) => {
        const dot = svg("circle", {
          cx: x(index),
          cy: y(D.weekly[item.key][key] || 0),
          r: 2.3,
          fill: item.color,
          stroke: "#fff",
          "stroke-width": 0.8,
        });
        attachTip(
          dot,
          `<strong>${esc(key)}</strong><br>${esc(item.label)}：${fmt(D.weekly[item.key][key] || 0)} 条`
        );
        root.appendChild(dot);
      });
    });
    keys.forEach((key, index) => {
      if (index % 5 === 0 || index === keys.length - 1) {
        root.appendChild(
          svg(
            "text",
            {
              x: x(index),
              y: H - 8,
              "text-anchor": "middle",
              fill: C.muted,
              "font-size": 8,
            },
            key.slice(-2)
          )
        );
      }
    });
  }

  function renderHourly() {
    const root = addSvg("#hour-chart", "0 0 900 300");
    if (!root) return;
    const W = 900;
    const H = 300;
    const m = { top: 20, right: 14, bottom: 38, left: 54 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;
    const max = Math.max(...D.hourly.all, 1);
    const yMax = axisMax(max);
    const stepX = pw / 24;
    const barW = stepX * 0.68;
    const y = (value) => m.top + ph - (value / yMax) * ph;
    for (let hour = 0; hour < 24; hour += 1) {
      const x = m.left + hour * stepX + (stepX - barW) / 2;
      let cursor = m.top + ph;
      [
        ["self", D.hourly.self[hour], C.blue, D.labels.self],
        ["other", D.hourly.other[hour], C.sage, D.labels.other],
        ["unknown", D.hourly.unknown[hour], C.sand, "未归类"],
      ].forEach(([key, value, color, label]) => {
        if (!value) return;
        const height = (value / yMax) * ph;
        cursor -= height;
        const rect = svg("rect", {
          x,
          y: cursor,
          width: barW,
          height,
          rx: 2,
          fill: color,
        });
        attachTip(
          rect,
          `<strong>${String(hour).padStart(2, "0")}:00</strong><br>${esc(label)}：${fmt(value)} 条`
        );
        root.appendChild(rect);
      });
      if (hour % 3 === 0) {
        root.appendChild(
          svg(
            "text",
            { x: x + barW / 2, y: H - 13, "text-anchor": "middle", fill: C.muted, "font-size": 8 },
            String(hour)
          )
        );
      }
    }
  }

  function renderWeekday() {
    const root = addSvg("#weekday-chart", "0 0 460 245");
    if (!root) return;
    const labels = ["日", "一", "二", "三", "四", "五", "六"];
    const W = 460;
    const H = 245;
    const m = { top: 18, right: 12, bottom: 34, left: 42 };
    const pw = W - m.left - m.right;
    const ph = H - m.top - m.bottom;
    const max = Math.max(...D.weekday.all, 1);
    const step = pw / 7;
    const barW = Math.min(34, step * 0.56);
    D.weekday.all.forEach((value, index) => {
      const height = (value / max) * ph;
      const x = m.left + index * step + (step - barW) / 2;
      const rect = svg("rect", {
        x,
        y: m.top + ph - height,
        width: barW,
        height,
        rx: 5,
        fill: index === 0 || index === 6 ? C.sage : C.blue,
      });
      attachTip(
        rect,
        `<strong>周${labels[index]}</strong><br>${fmt(value)} 条<br>${esc(D.labels.self)} ${fmt(D.weekday.self[index])} · ${esc(D.labels.other)} ${fmt(D.weekday.other[index])}`
      );
      root.appendChild(rect);
      root.appendChild(
        svg(
          "text",
          { x: x + barW / 2, y: H - 12, "text-anchor": "middle", fill: C.muted, "font-size": 9 },
          labels[index]
        )
      );
    });
  }

  function renderTypeBars() {
    const root = document.querySelector("#type-bars");
    if (!root) return;
    const labels = {
      text: "文本",
      image: "图片",
      voice: "语音",
      sticker: "表情",
      file: "文件",
      video: "视频",
      quote: "引用",
      call: "通话",
      redpacket: "红包",
      other: "其他",
    };
    const keys = [
      ...new Set([
        ...Object.keys(D.content.type_counts.self || {}),
        ...Object.keys(D.content.type_counts.other || {}),
      ]),
    ];
    const rows = keys
      .map((key) => ({
        key,
        label: labels[key] || key,
        self: D.content.type_counts.self[key] || 0,
        other: D.content.type_counts.other[key] || 0,
        total:
          (D.content.type_counts.self[key] || 0) +
          (D.content.type_counts.other[key] || 0),
      }))
      .sort((a, b) => b.total - a.total);
    const max = Math.max(...rows.map((row) => row.total), 1);
    root.innerHTML = rows.length
      ? rows
          .map(
            (row) => `
              <div class="bar-row">
                <span>${esc(row.label)}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${(
                  (row.total / max) *
                  100
                ).toFixed(1)}%"></div></div>
                <span>${fmt(row.total)}</span>
              </div>`
          )
          .join("")
      : '<div class="empty">没有内容块记录。</div>';
  }

  function initCalendarTips() {
    document.querySelectorAll(".calendar-day[data-total]").forEach((cell) => {
      attachTip(
        cell,
        `<strong>${esc(cell.dataset.date)}</strong><br>${fmt(
          cell.dataset.total
        )} 条<br>${esc(D.labels.self)} ${fmt(cell.dataset.self)} · ${esc(
          D.labels.other
        )} ${fmt(cell.dataset.other)}`
      );
    });
  }

  function initLightbox() {
    const lightbox = document.querySelector("#lightbox");
    const content = document.querySelector("#lightbox-content");
    if (!lightbox || !content) return;
    const close = () => lightbox.classList.remove("open");
    document.querySelectorAll("[data-lightbox]").forEach((card) => {
      card.addEventListener("click", () => {
        content.innerHTML = `
          <img src="${esc(card.dataset.src)}" alt="${esc(card.dataset.title)}">
          <h3>${esc(card.dataset.title)}</h3>
          <p>${esc(card.dataset.caption || "")}</p>`;
        lightbox.classList.add("open");
      });
    });
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) close();
    });
    document.querySelectorAll("[data-close]").forEach((button) => {
      button.addEventListener("click", close);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
  }

  renderMonthly();
  renderWeekly();
  renderHourly();
  renderWeekday();
  renderTypeBars();
  initCalendarTips();
  initLightbox();
})();
