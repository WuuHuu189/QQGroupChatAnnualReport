"use strict";

const fs = require("fs");
const path = require("path");

const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

const fmt = (value) =>
  new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(
    Number.isFinite(Number(value)) ? Number(value) : 0
  );

const pct = (part, whole, digits = 1) =>
  whole ? ((part / whole) * 100).toFixed(digits) : "0";

const dateOnly = (value) => String(value || "").slice(0, 10);
const timeOnly = (value) => String(value || "").slice(11, 19);

function normalizeReportData(input) {
  const data = input || {};
  const emptyHourly = {
    human: Array(24).fill(0),
    bot: Array(24).fill(0),
    system: Array(24).fill(0),
    all: Array(24).fill(0),
  };
  data.report_year = Number(data.report_year || 2026);
  data.group_name = data.group_name || "群聊年度报告";
  data.theme_sentence =
    data.theme_sentence || `${data.report_year} 年，群里的日常都留在这里。`;
  data.meta = data.meta || {};
  data.meta.report_year = Number(data.meta.report_year || data.report_year);
  data.meta.group_name = data.meta.group_name || data.group_name;
  data.meta.coverage_start = data.meta.coverage_start || "1970-01-01 00:00:00";
  data.meta.coverage_end = data.meta.coverage_end || data.meta.coverage_start;
  data.meta.covered_days = Number(data.meta.covered_days || 1);
  data.metadata = { ...data.meta, ...(data.metadata || {}) };
  data.overview_2026 = data.overview_2026 || {};
  data.memberSummary = data.memberSummary || {};
  data.memberProfiles = Array.isArray(data.memberProfiles) ? data.memberProfiles : [];
  data.lowSampleHumans = Array.isArray(data.lowSampleHumans)
    ? data.lowSampleHumans
    : [];
  data.botMembers = Array.isArray(data.botMembers) ? data.botMembers : [];
  data.monthly = data.monthly || {};
  data.timeline = Array.isArray(data.timeline) ? data.timeline : [];
  data.weekly_human = data.weekly_human || {};
  data.hourly = data.hourly || emptyHourly;
  for (const key of Object.keys(emptyHourly)) {
    if (!Array.isArray(data.hourly[key]) || data.hourly[key].length !== 24) {
      data.hourly[key] = Array(24).fill(0);
    }
  }
  data.weekday = data.weekday || {
    human: Array(7).fill(0),
    bot: Array(7).fill(0),
    system: Array(7).fill(0),
    all: Array(7).fill(0),
  };
  if (!Array.isArray(data.weekday.human) || data.weekday.human.length !== 7) {
    data.weekday.human = Array(7).fill(0);
  }
  data.calendar = data.calendar || {};
  data.top_human_days = Array.isArray(data.top_human_days)
    ? data.top_human_days
    : [];
  data.contentPartsHuman = data.contentPartsHuman || {};
  data.primaryTypesHuman = data.primaryTypesHuman || {};
  data.interaction = data.interaction || { repeat_event_count: 0 };
  data.topics = data.topics || {};
  data.topics.summary = data.topics.summary || {};
  data.topics.items = Array.isArray(data.topics.items) ? data.topics.items : [];
  for (const topic of data.topics.items) {
    topic.by_month = topic.by_month || {};
    topic.top_keywords = Array.isArray(topic.top_keywords)
      ? topic.top_keywords
      : [];
  }
  data.hotPhrases = Array.isArray(data.hotPhrases) ? data.hotPhrases : [];
  data.hotCommands = Array.isArray(data.hotCommands) ? data.hotCommands : [];
  data.moments = Array.isArray(data.moments) ? data.moments : [];
  data.images = data.images || {};
  data.images.referenceStats = data.images.referenceStats || {};
  data.images.fileStats = data.images.fileStats || {};
  data.images.sampleCategories = data.images.sampleCategories || {
    category_names: {},
    strata: [],
  };
  data.images.sampleCategories.strata = Array.isArray(
    data.images.sampleCategories.strata
  )
    ? data.images.sampleCategories.strata
    : [];
  data.images.selected = Array.isArray(data.images.selected)
    ? data.images.selected
    : [];
  data.images.topReused = Array.isArray(data.images.topReused)
    ? data.images.topReused
    : [];
  data.audio = data.audio || {};
  data.audio.human = data.audio.human || {};
  data.audio.bot = data.audio.bot || {};
  for (const key of ["human", "bot"]) {
    data.audio[key].by_member = Array.isArray(data.audio[key].by_member)
      ? data.audio[key].by_member
      : [];
    data.audio[key].duration_summary_seconds =
      data.audio[key].duration_summary_seconds || {
        count: 0,
        sum: 0,
        mean: 0,
        median: 0,
        min: 0,
        max: 0,
      };
    data.audio[key].duration_buckets = data.audio[key].duration_buckets || {};
  }
  data.audio.all = data.audio.all || {};
  data.annualKeywords = Array.isArray(data.annualKeywords)
    ? data.annualKeywords
    : [];
  data.summary = data.summary || {};
  return data;
}

function renderCalendar(D) {
  const counts = Object.values(D.calendar).flatMap((month) =>
    (month.days || []).map((day) => Number(day.human_messages || 0))
  );
  const max = Math.max(...counts, 1);
  return Object.entries(D.calendar)
    .map(([month, info]) => {
      const blanks = Array.from(
        { length: Number(info.first_weekday || 0) },
        () => '<span class="calendar-day blank"></span>'
      ).join("");
      const days = (info.days || [])
        .map((day) => {
          const count = Number(day.human_messages || 0);
          const level =
            count <= 0 ? 0 : Math.min(6, Math.max(1, Math.ceil((count / max) * 6)));
          return `<span class="calendar-day" data-level="${level}" data-date="${esc(
            day.date
          )}" data-count="${count}" aria-label="${esc(day.date)}：${fmt(
            count
          )} 条群友消息"></span>`;
        })
        .join("");
      return `
        <div class="calendar-month">
          <h4>${Number(month.slice(5))} 月</h4>
          <div class="calendar-weekdays"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
          <div class="calendar-days">${blanks}${days}</div>
        </div>`;
    })
    .join("");
}

function renderTimeline(D) {
  return D.timeline
    .map(
      (item, index) => `
      <details class="month-detail" id="month-${esc(item.month)}" ${
        index === 0 ? "open" : ""
      }>
        <summary>
          <span class="month-label">${Number(String(item.month).slice(-2))} 月</span>
          <span class="month-count">${fmt(item.total)} 条<br>群友 ${fmt(
        item.human
      )}</span>
          <span class="month-note">${esc(item.note || "")}</span>
          <span class="month-chevron">›</span>
        </summary>
        <div class="month-detail-body">
          <div class="month-stat-grid">
            <div class="mini-stat"><small>活跃日均</small><b>${fmt(
              item.human_average_per_covered_day
            )} 条</b></div>
            <div class="mini-stat"><small>群友活跃日</small><b>${fmt(
              item.human_active_days
            )} 天</b></div>
            <div class="mini-stat"><small>图片内容块</small><b>${fmt(
              item.human_image_parts
            )}</b></div>
            <div class="mini-stat"><small>群友语音</small><b>${fmt(
              item.human_voice_parts
            )} 条</b></div>
            <div class="mini-stat"><small>机器人记录</small><b>${fmt(
              item.bot
            )}</b></div>
            <div class="mini-stat"><small>系统/空记录</small><b>${fmt(
              item.system
            )}</b></div>
          </div>
          <div class="month-topics">
            ${
              (item.top_topics || [])
                .map(
                  (topic) =>
                    `<span class="topic-pill">${esc(topic.topic)} · ${fmt(
                      topic.records
                    )}</span>`
                )
                .join("") || '<span class="topic-pill">这个月没有命中的主题词</span>'
            }
          </div>
        </div>
      </details>`
    )
    .join("");
}

function renderTimelineChips(D) {
  return D.timeline
    .map(
      (item) =>
        `<button class="month-chip" data-month="${esc(
          item.month
        )}" type="button">${Number(String(item.month).slice(-2))} 月</button>`
    )
    .join("");
}

function renderTopicBars(D) {
  const max = Math.max(...D.topics.items.map((item) => item.records || 0), 1);
  return D.topics.items
    .map(
      (item) => `
      <div class="topic-row">
        <span class="topic-name">${esc(item.topic)}</span>
        <div class="topic-track"><div class="topic-fill" style="width:${(
          ((item.records || 0) / max) *
          100
        ).toFixed(1)}%"></div></div>
        <span class="topic-count">${fmt(item.records)}</span>
      </div>`
    )
    .join("");
}

function renderPhraseCards(D) {
  return D.hotPhrases
    .map(
      (item, index) => `
      <details class="phrase-card reveal" ${index === 0 ? "open" : ""}>
        <summary>
          <div>
            <div class="phrase-main">「${esc(item.phrase)}」</div>
            <div class="phrase-meta">${fmt(item.distinct_members)} 位群友使用 · ${esc(
        dateOnly(item.first_time)
      )} 至 ${esc(dateOnly(item.last_time))}</div>
          </div>
          <span class="phrase-count">${fmt(item.count)} 次</span>
        </summary>
        <div class="phrase-example">
          ${esc(item.example?.speaker || "群友")} 原话（${esc(
        item.example?.time || ""
      )}）：
          <blockquote>${esc(item.example?.text || item.phrase)}</blockquote>
        </div>
      </details>`
    )
    .join("");
}

function renderCommandCards(D) {
  return D.hotCommands
    .map(
      (item) => `
      <div class="command-card">
        <div><code>${esc(item.command)}</code> <b>${esc(
        item.friendly_name
      )}</b></div>
        <small>${fmt(item.occurrences)} 次<br>${fmt(
        item.distinct_members
      )} 人</small>
      </div>`
    )
    .join("");
}

function renderWordCloud(D) {
  const map = new Map();
  const add = (word, count) => {
    if (!word || !Number.isFinite(Number(count))) return;
    map.set(word, Math.max(map.get(word) || 0, Number(count)));
  };
  for (const topic of D.topics.items) {
    for (const keyword of topic.top_keywords.slice(0, 5)) {
      add(keyword.keyword, keyword.records);
    }
  }
  for (const phrase of D.hotPhrases) add(phrase.phrase, phrase.count);
  const items = [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 42);
  const max = Math.max(...items.map((item) => item[1]), 1);
  return items
    .map(([word, count]) => {
      const size = 13 + Math.sqrt(count / max) * 25;
      return `<span style="font-size:${size.toFixed(
        1
      )}px" title="${esc(word)}：${fmt(count)} 条相关文本">${esc(
        word
      )}</span>`;
    })
    .join("");
}

function renderMemberCards(D) {
  return D.memberProfiles
    .map(
      (member, index) => `
      <article class="member-card reveal">
        <div class="member-top">
          <div class="member-avatar">${String(index + 1).padStart(2, "0")}</div>
          <div>
            <h3 class="member-name">${esc(member.display_name)}</h3>
            <p class="member-title">${esc(member.title || "群内成员")}</p>
          </div>
        </div>
        <p class="member-summary">${esc(member.summary || "")}</p>
        ${
          member.signature_phrase
            ? `<span class="signature">代表短句：${esc(
                member.signature_phrase
              )}</span>`
            : ""
        }
        <div class="member-metrics">
          <div class="member-metric"><small>发言</small><b>${fmt(
            member.message_records
          )}</b></div>
          <div class="member-metric"><small>群友消息占比</small><b>${fmt(
            member.share_of_human_messages_percent
          )}%</b></div>
          <div class="member-metric"><small>活跃日</small><b>${fmt(
            member.active_days
          )} 天</b></div>
          <div class="member-metric"><small>最高小时</small><b>${fmt(
            member.peak_hour
          )} 点</b></div>
          <div class="member-metric"><small>图片</small><b>${fmt(
            member.image_parts
          )}</b></div>
          <div class="member-metric"><small>表情</small><b>${fmt(
            member.sticker_parts
          )}</b></div>
          <div class="member-metric"><small>语音</small><b>${fmt(
            member.voice_parts
          )}</b></div>
          <div class="member-metric"><small>昵称版本</small><b>${fmt(
            member.nickname_variants
          )}</b></div>
        </div>
      </article>`
    )
    .join("");
}

function renderMoments(D) {
  return D.moments
    .map((moment, index) => {
      const messages = Array.isArray(moment.messages) ? moment.messages : [];
      return `
      <article class="moment-card reveal">
        <header class="moment-head">
          <span class="moment-no">${String(index + 1).padStart(2, "0")}</span>
          <div>
            <h3>${esc(moment.title || "群聊片段")}</h3>
            <span class="moment-badge">${esc(moment.date || "")}${
        moment.badge ? ` · ${esc(moment.badge)}` : ""
      }</span>
          </div>
        </header>
        ${moment.note ? `<p class="moment-note">${esc(moment.note)}</p>` : ""}
        <div class="chat-stack">
          ${
            messages
              .map(
                (message) => `
                <div class="chat-line">
                  <span class="chat-who">${esc(
                    message.speaker || "群友"
                  )} · ${esc(timeOnly(message.time))}</span>
                  <div class="chat-bubble">${esc(message.text || "")}${
                  message.sticker
                    ? `<br><small>[表情：${esc(message.sticker)}]</small>`
                    : ""
                }</div>
                </div>`
              )
              .join("") ||
            '<div class="empty-state">这段记录没有可展示的发言。</div>'
          }
        </div>
      </article>`;
    })
    .join("");
}

function renderGallery(D) {
  return D.images.selected
    .map(
      (image) => `
      <article class="gallery-card reveal"
        data-lightbox-image
        data-image-src="${esc(image.path)}"
        data-image-title="${esc(image.title)}"
        data-image-caption="${esc(image.caption)}"
        data-image-refs="群友引用 ${fmt(
          image.human_reference_parts
        )} 个图片内容块">
        <div class="gallery-media">
          <img src="${esc(image.path)}" alt="${esc(
        image.title
      )}" loading="lazy">
        </div>
        <div class="gallery-body">
          <span class="gallery-refs">${esc(image.category || "精选图片")}</span>
          <h4>${esc(image.title)}</h4>
          ${image.caption ? `<p>${esc(image.caption)}</p>` : ""}
        </div>
      </article>`
    )
    .join("");
}

function renderTopReused(D) {
  return D.images.topReused
    .filter((item) => item.selected_for_report)
    .slice(0, 10)
    .map(
      (item, index) => `
      <div class="rank-row">
        <span class="rank-no">${index + 1}</span>
        <span>${esc(item.display_title)}</span>
        <span class="rank-metric">${fmt(item.human_reference_parts)} 次</span>
      </div>`
    )
    .join("");
}

function renderSamplePanels(D) {
  const strata = D.images.sampleCategories.strata || [];
  const hasCounts = strata.some(
    (stratum) =>
      stratum && stratum.counts && Object.keys(stratum.counts).length > 0
  );
  if (!hasCounts) return "";
  return `
    <div class="grid-2 chart-panel">
      <article class="panel reveal">
        <h3 class="panel-title">${esc(strata[0]?.label || "图片样本")}</h3>
        <div class="sample-bars" id="sample-top-bars"></div>
      </article>
      <article class="panel reveal">
        <h3 class="panel-title">${esc(strata[1]?.label || "另一组图片样本")}</h3>
        <div class="sample-bars" id="sample-random-bars"></div>
      </article>
    </div>`;
}

function renderVoiceBins(D) {
  const bins = [
    { label: "1–3 秒", min: 1, max: 3 },
    { label: "4–6 秒", min: 4, max: 6 },
    { label: "7–10 秒", min: 7, max: 10 },
    { label: "11–20 秒", min: 11, max: 20 },
    { label: "21 秒以上", min: 21, max: Infinity },
  ].map((bin) => {
    let count = 0;
    for (const [rawDuration, amount] of Object.entries(
      D.audio.human.duration_buckets || {}
    )) {
      const duration = Number(rawDuration);
      if (duration >= bin.min && duration <= bin.max) count += Number(amount || 0);
    }
    return { ...bin, count };
  });
  const max = Math.max(...bins.map((bin) => bin.count), 1);
  return bins
    .map(
      (bin) => `
      <div class="sample-row">
        <span class="sample-label">${esc(bin.label)}</span>
        <div class="sample-track"><div class="sample-fill" style="width:${(
          (bin.count / max) *
          100
        ).toFixed(1)}%"></div></div>
        <span class="sample-value">${fmt(bin.count)} 条</span>
      </div>`
    )
    .join("");
}

function renderKeywordCards(D) {
  return D.annualKeywords
    .map(
      (item) => `
      <article class="keyword-card reveal">
        <h4>${esc(item.keyword)}</h4>
        <p>${esc(item.explanation)}</p>
        <p class="evidence">${esc(item.evidence)}</p>
      </article>`
    )
    .join("");
}

function buildHtml(D) {
  const year = D.report_year;
  const meta = D.meta;
  const overview = D.overview_2026;
  const memberSummary = D.memberSummary;
  const topicsSummary = D.topics.summary;
  const audioHuman = D.audio.human;
  const audioBot = D.audio.bot;
  const topReused = D.images.topReused[0];
  const topBot = D.botMembers[0];
  const topBotVoice = audioBot.by_member[0];
  const topVoiceMember = audioHuman.by_member[0];
  const humanImageParts = Number(D.contentPartsHuman.image || 0);
  const humanStickerParts = Number(D.contentPartsHuman.sticker || 0);
  const linkedFileCount = Number(D.images.fileStats.group_linked_file_count || 0);
  const maxMemberMessages = Math.max(
    ...D.memberProfiles.map((member) => member.message_records || 0),
    1
  );
  const coverStats = [
    ["全部记录", fmt(overview.raw_records_2026)],
    ["群友消息", fmt(overview.human_records_2026)],
    ["活跃群友", fmt(memberSummary.human_accounts)],
    ["活跃日", fmt(overview.active_days_human)],
    ["图片内容块", fmt(humanImageParts)],
    ["语音", fmt(audioHuman.parts)],
  ];
  const dataScript = JSON.stringify(D).replaceAll("<", "\\u003c");
  const topicBars = renderTopicBars(D);
  const phraseCards = renderPhraseCards(D);
  const commandCards = renderCommandCards(D);
  const wordCloud = renderWordCloud(D);
  const memberCards = renderMemberCards(D);
  const moments = renderMoments(D);
  const gallery = renderGallery(D);
  const topReusedRows = renderTopReused(D);
  const samplePanels = renderSamplePanels(D);
  const voiceBins = renderVoiceBins(D);
  const keywordCards = renderKeywordCards(D);
  const lowSample = D.lowSampleHumans
    .map(
      (member) =>
        `<span>${esc(member.display_name)} · ${fmt(
          member.message_records
        )} 条 · ${fmt(member.active_days)} 天</span>`
    )
    .join("");
  const topDays = D.top_human_days
    .slice(0, 10)
    .map(
      (day, index) =>
        `<div class="rank-row"><span class="rank-no">${
          index + 1
        }</span><span>${esc(day.date)}</span><span class="rank-metric">${fmt(
          day.human_messages
        )} 条</span></div>`
    )
    .join("");

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="robots" content="noindex,nofollow">
  <title>${esc(year)} 群聊年度报告</title>
  <link rel="stylesheet" href="assets/style.css">
</head>
<body>
  <div class="progress-bar" aria-hidden="true"></div>
  <nav class="site-nav" aria-label="群聊报告章节">
    <a href="#cover">封面</a>
    <a href="#chapter-1">总览</a>
    <a href="#chapter-2">时间线</a>
    <a href="#chapter-3">热梗</a>
    <a href="#chapter-4">群友</a>
    <a href="#chapter-5">名场面</a>
    <a href="#chapter-6">图片</a>
    <a href="#chapter-7">语音/机器人</a>
    <a href="#chapter-8">总结</a>
  </nav>

  <main>
    <section class="cover" id="cover">
      <div class="cover-shape one"></div>
      <div class="cover-shape two"></div>
      <div class="cover-shape three"></div>
      <div class="cover-inner">
        <div class="cover-kicker">GROUP CHAT · ${esc(year)} ANNUAL MEMORY</div>
        <h1>
          <span class="year">${esc(year)}</span>
          <span class="report-name">群聊年度报告</span>
        </h1>
        <p class="cover-group">${esc(D.group_name)}</p>
        <div class="cover-lead">
          <div>
            <p class="cover-theme">${esc(D.theme_sentence)}</p>
            <div class="cover-stickers">
              ${coverStats
                .map(
                  ([label, value]) =>
                    `<span class="cover-sticker"><strong>${esc(
                      value
                    )}</strong>${esc(label)}</span>`
                )
                .join("")}
            </div>
            <div class="cover-actions">
              <button class="action-btn" id="random-memory-btn" type="button">随机抽一个年度瞬间</button>
              <a class="action-btn secondary" href="#chapter-5" style="text-decoration:none">去看名场面 →</a>
            </div>
          </div>
          <aside class="cover-meta">
            <h3>${esc(year)} · 群里这一年</h3>
            <p>${esc(dateOnly(meta.coverage_start))} 至 ${esc(
    dateOnly(meta.coverage_end)
  )} · 共 ${fmt(meta.covered_days)} 天<br>
            群友、机器人和系统记录都在这一册里。</p>
          </aside>
        </div>
      </div>
      <div class="scroll-hint">向下翻阅群聊记忆</div>
    </section>

    <section class="chapter" id="chapter-1">
      <header class="chapter-head reveal">
        <div class="chapter-number">01</div>
        <div>
          <p class="chapter-kicker">Messages, people and ordinary days</p>
          <h2>这一年，群里留下了多少</h2>
          <p class="chapter-intro">${esc(
            year
          )} 年一共留下 ${fmt(overview.raw_records_2026)} 条记录。群友发了 ${fmt(
    overview.human_records_2026
  )} 条，机器人和系统记录各占一部分。</p>
        </div>
      </header>

      <div class="stat-grid">
        <article class="stat-card reveal">
          <p class="stat-label">群聊记录</p>
          <p class="stat-value">${fmt(overview.raw_records_2026)}</p>
          <p class="stat-note">覆盖 ${fmt(meta.covered_days)} 个自然日。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">群友消息</p>
          <p class="stat-value">${fmt(overview.human_records_2026)}</p>
          <p class="stat-note">${fmt(overview.active_days_human)} 天有群友发言。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">活跃群友</p>
          <p class="stat-value">${fmt(memberSummary.human_accounts)}</p>
          <p class="stat-note">${fmt(memberSummary.bot_accounts)} 个机器人或服务账号另计。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">活跃日均</p>
          <p class="stat-value">${fmt(overview.average_human_per_covered_day)}</p>
          <p class="stat-note">按覆盖日期计算，包含安静的日子。</p>
        </article>
      </div>

      <div class="grid-2">
        <article class="panel reveal">
          <h3 class="panel-title">群友、机器人和系统</h3>
          <p class="panel-subtitle">全年 ${fmt(
            overview.raw_records_2026
          )} 条记录，按发言来源拆开看。</p>
          <div class="stack-bar" aria-label="群友、机器人与系统记录占比">
            <span class="stack-human" style="width:${pct(
              overview.human_records_2026,
              overview.raw_records_2026
            )}%"></span>
            <span class="stack-bot" style="width:${pct(
              overview.bot_records_2026,
              overview.raw_records_2026
            )}%"></span>
            <span class="stack-system" style="width:${pct(
              overview.system_records_2026,
              overview.raw_records_2026
            )}%"></span>
          </div>
          <div class="legend">
            <span><i class="dot human"></i>群友 ${fmt(
              overview.human_records_2026
            )}</span>
            <span><i class="dot bot"></i>机器人 ${fmt(
              overview.bot_records_2026
            )}</span>
            <span><i class="dot"></i>系统 ${fmt(
              overview.system_records_2026
            )}</span>
          </div>
        </article>
        <article class="panel reveal">
          <h3 class="panel-title">最热闹的十天</h3>
          <p class="panel-subtitle">群友发言最多的日期。</p>
          <div class="rank-list">${
            topDays || '<div class="empty-state">这一年没有群友消息记录。</div>'
          }</div>
        </article>
      </div>

      <article class="panel chart-panel reveal">
        <h3 class="panel-title">每月消息节奏</h3>
        <p class="panel-subtitle">群友、机器人与系统记录叠在一起。</p>
        <div class="chart-wrap" id="monthly-chart" data-aria-label="每月群聊记录"></div>
      </article>

      <div class="grid-2 chart-panel">
        <article class="panel reveal">
          <h3 class="panel-title">年度日历</h3>
          <p class="panel-subtitle">颜色越深，那天群友发言越多。</p>
          <div class="calendar-legend">
            <span>少</span>
            <span class="calendar-swatch" style="background:#f2f9df"></span>
            <span class="calendar-swatch" style="background:#def59c"></span>
            <span class="calendar-swatch" style="background:#c7ff4a"></span>
            <span class="calendar-swatch" style="background:#ffd84a"></span>
            <span class="calendar-swatch" style="background:#ff996a"></span>
            <span class="calendar-swatch" style="background:#8d5cff"></span>
            <span>多</span>
          </div>
          <div class="calendar-grid">${renderCalendar(D)}</div>
        </article>
        <article class="panel reveal">
          <h3 class="panel-title">一周里哪几天最热闹</h3>
          <p class="panel-subtitle">按群友消息统计。</p>
          <div class="chart-wrap" id="weekday-chart" data-aria-label="一周各天发言量"></div>
        </article>
      </div>
    </section>

    <section class="chapter" id="chapter-2">
      <header class="chapter-head reveal">
        <div class="chapter-number">02</div>
        <div>
          <p class="chapter-kicker">Twelve months, one group</p>
          <h2>群聊年度时间线</h2>
          <p class="chapter-intro">点开月份，看看那个月群里留下了什么。</p>
        </div>
      </header>
      <div class="month-chips">${renderTimelineChips(D)}</div>
      <div class="timeline-list">${renderTimeline(D)}</div>
      <div class="grid-2 chart-panel">
        <article class="panel reveal">
          <h3 class="panel-title">每周群友消息</h3>
          <p class="panel-subtitle">一年里聊得最密的那些周。</p>
          <div class="chart-wrap" id="weekly-chart" data-aria-label="每周群友消息"></div>
        </article>
        <article class="panel reveal">
          <h3 class="panel-title">一天里什么时候最热闹</h3>
          <p class="panel-subtitle">按 24 小时查看群聊高峰。</p>
          <div class="chart-wrap" id="hour-chart" data-aria-label="每小时群聊记录"></div>
        </article>
      </div>
    </section>

    <section class="chapter" id="chapter-3">
      <header class="chapter-head reveal">
        <div class="chapter-number">03</div>
        <div>
          <p class="chapter-kicker">Memes, commands and collective echoes</p>
          <h2>年度热梗与群聊文化</h2>
          <p class="chapter-intro">反复出现的短句、指令和回声，拼成这个群独有的说话方式。</p>
        </div>
      </header>

      <div class="stat-grid">
        <article class="stat-card reveal">
          <p class="stat-label">互相 @ 的记录</p>
          <p class="stat-value">${fmt(topicsSummary.records_with_at)}<span class="stat-unit">条</span></p>
          <p class="stat-note">占群友文字 ${fmt(
            topicsSummary.share_records_with_at_percent
          )}%。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">斜杠指令</p>
          <p class="stat-value">${fmt(topicsSummary.records_with_slash_command)}<span class="stat-unit">条</span></p>
          <p class="stat-note">出现 ${fmt(
            topicsSummary.records_with_slash_command
          )} 条带指令的发言。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">多人复读</p>
          <p class="stat-value">${fmt(D.interaction.repeat_event_count)}<span class="stat-unit">次</span></p>
          <p class="stat-note">至少 3 位群友在短时间内接起同一句话。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">人均昵称版本</p>
          <p class="stat-value">${fmt(memberSummary.average_nickname_variants_2026_per_human)}<span class="stat-unit">种</span></p>
          <p class="stat-note">昵称最多的成员用过 ${fmt(
            memberSummary.max_nickname_variants_2026
          )} 种写法。</p>
        </article>
      </div>

      <article class="panel reveal">
        <h3 class="panel-title">年度热梗短句</h3>
        <p class="panel-subtitle">完全相同的短句，看看被多少群友接过。</p>
        <div class="phrase-grid">${
          phraseCards || '<div class="empty-state">暂时没有筛出多人重复的短句。</div>'
        }</div>
      </article>

      <div class="grid-2 chart-panel">
        <article class="panel reveal">
          <h3 class="panel-title">常用指令</h3>
          <p class="panel-subtitle">群里反复敲过的斜杠命令。</p>
          <div class="command-grid">${
            commandCards || '<div class="empty-state">消息里没有发现斜杠指令。</div>'
          }</div>
        </article>
        <article class="panel reveal">
          <h3 class="panel-title">群聊词云</h3>
          <p class="panel-subtitle">聊得最多的词和接得最顺的梗。</p>
          <div class="word-cloud">${
            wordCloud || '<div class="empty-state">文字太少，暂时画不出词云。</div>'
          }</div>
        </article>
      </div>

      <article class="panel chart-panel reveal">
        <h3 class="panel-title">主题月度变化</h3>
        <p class="panel-subtitle">按相关发言数量，看看每个月的话题起伏。</p>
        <div class="chart-wrap" id="topic-trend-chart" data-aria-label="群聊主要主题月度变化"></div>
      </article>

      <article class="panel chart-panel reveal">
        <h3 class="panel-title">年度主题</h3>
        <p class="panel-subtitle">按相关发言数量排列。</p>
        <div class="topic-bars">${
          topicBars || '<div class="empty-state">还没有主题数据。</div>'
        }</div>
      </article>
    </section>

    <section class="chapter" id="chapter-4">
      <header class="chapter-head reveal">
        <div class="chapter-number">04</div>
        <div>
          <p class="chapter-kicker">Friendly portraits, not personality tests</p>
          <h2>群友年度画像</h2>
          <p class="chapter-intro">这里只记发言习惯、常用短句和内容偏好，不给任何人的性格下结论。</p>
        </div>
      </header>

      <div class="grid-2">
        <article class="panel reveal">
          <h3 class="panel-title">群友发言分布（前 12 位）</h3>
          <p class="panel-subtitle">看发言条数，不做消息数量意义上的感情排名。</p>
          <div class="voice-bars" id="member-bars"></div>
        </article>
        <article class="panel reveal">
          <h3 class="panel-title">${esc(year)} 群友名册</h3>
          <p class="panel-subtitle">有完整画像的成员与偶尔冒泡的成员分开记录。</p>
          <div class="grid-2">
            <div class="mini-stat"><small>群友+机器人账号</small><b>${fmt(
              memberSummary.nonzero_sender_ids
            )} 个</b></div>
            <div class="mini-stat"><small>群友账号</small><b>${fmt(
              memberSummary.human_accounts
            )} 个</b></div>
            <div class="mini-stat"><small>完整画像</small><b>${fmt(
              memberSummary.human_accounts_50plus_messages
            )} 人</b></div>
            <div class="mini-stat"><small>少量发言</small><b>${fmt(
              memberSummary.human_accounts_less_than_50_messages
            )} 人</b></div>
          </div>
          <div class="note-box">这里统一用编号称呼成员，只记发言习惯和群里留下的小记号。</div>
          ${
            lowSample
              ? `<div class="low-sample-list" style="margin-top:12px">${lowSample}</div>`
              : ""
          }
        </article>
      </div>

      <div class="member-grid" style="margin-top:20px">${
        memberCards || '<div class="empty-state">今年没有记录到需要单独展开的群友画像。</div>'
      }</div>
    </section>

    <section class="chapter" id="chapter-5">
      <header class="chapter-head reveal">
        <div class="chapter-number">05</div>
        <div>
          <p class="chapter-kicker">Moments worth reopening</p>
          <h2>年度名场面</h2>
          <p class="chapter-intro">这些片段来自聊天原文，保留日期、发言人、时间和上下文。</p>
        </div>
      </header>
      <div class="moments-grid">${
        moments || '<div class="empty-state">这次还没有挑好名场面。</div>'
      }</div>
    </section>

    <section class="chapter" id="chapter-6">
      <header class="chapter-head reveal">
        <div class="chapter-number">06</div>
        <div>
          <p class="chapter-kicker">The image layer speaks first</p>
          <h2>图片与表情</h2>
          <p class="chapter-intro">有人丢图，有人接梗。群里的第二语言，常常比文字先到。</p>
        </div>
      </header>

      <div class="stat-grid">
        <article class="stat-card reveal">
          <p class="stat-label">群友图片内容块</p>
          <p class="stat-value">${fmt(humanImageParts)}</p>
          <p class="stat-note">${esc(year)} 年群友发出的图片块总量。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">表情内容块</p>
          <p class="stat-value">${fmt(humanStickerParts)}</p>
          <p class="stat-note">群友发出的独立表情内容块。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">本地图片文件</p>
          <p class="stat-value">${fmt(linkedFileCount)}</p>
          <p class="stat-note">聊天里出现过，本地也找到了对应文件。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">最高复用图片</p>
          <p class="stat-value">${fmt(topReused?.human_reference_parts || 0)}<span class="stat-unit">次</span></p>
          <p class="stat-note">${
            topReused
              ? `被 ${fmt(topReused.distinct_human_members)} 位群友引用。`
              : "还没有与本地图片建立关联。"
          }</p>
        </article>
      </div>

      ${samplePanels}

      <div class="grid-2 chart-panel">
        <article class="panel reveal">
          <h3 class="panel-title">最常被拿出来的图</h3>
          <p class="panel-subtitle">被反复拿出来接话的几张图。</p>
          <div class="rank-list">${
            topReusedRows ||
            '<div class="empty-state">这次没有把图片放进年度册。</div>'
          }</div>
        </article>
        <article class="panel reveal">
          <h3 class="panel-title">图片在群里的作用</h3>
          <p class="panel-subtitle">表情负责接话，插图负责表达，截图负责留证。</p>
          <div class="note-box">有人一句话不说先甩三张图；有人认真聊完，最后还是要补一张表情包。图片常常比文字先到。</div>
        </article>
      </div>

      <article class="panel chart-panel gallery-panel reveal">
        <h3 class="panel-title">年度代表图片</h3>
        <p class="panel-subtitle">点一下可以放大。</p>
        <div class="gallery">${
          gallery ||
          '<div class="empty-state">这次没有放进图片，先把文字和语音留在这一页。</div>'
        }</div>
      </article>
    </section>

    <section class="chapter" id="chapter-7">
      <header class="chapter-head reveal">
        <div class="chapter-number">07</div>
        <div>
          <p class="chapter-kicker">Voices and the bots who never sleep</p>
          <h2>语音与机器人</h2>
          <p class="chapter-intro">有人负责补一句语音，有人负责在半夜自动接话。</p>
        </div>
      </header>

      <div class="stat-grid">
        <article class="stat-card reveal">
          <p class="stat-label">群友语音</p>
          <p class="stat-value">${fmt(audioHuman.parts)}<span class="stat-unit">条</span></p>
          <p class="stat-note">由 ${fmt(
            audioHuman.by_member.length
          )} 位群友发送。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">语音中位时长</p>
          <p class="stat-value">${fmt(
            audioHuman.duration_summary_seconds.median
          )}<span class="stat-unit">秒</span></p>
          <p class="stat-note">平均 ${fmt(
            audioHuman.duration_summary_seconds.mean
          )} 秒；最长 ${fmt(
    audioHuman.duration_summary_seconds.max
  )} 秒。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">机器人账号</p>
          <p class="stat-value">${fmt(memberSummary.bot_accounts)}</p>
          <p class="stat-note">一年发了 ${fmt(overview.bot_records_2026)} 条。</p>
        </article>
        <article class="stat-card reveal">
          <p class="stat-label">机器人语音</p>
          <p class="stat-value">${fmt(audioBot.parts)}<span class="stat-unit">条</span></p>
          <p class="stat-note">合计 ${fmt(audioBot.declared_seconds)} 秒。</p>
        </article>
      </div>

      <div class="grid-2 chart-panel">
        <article class="panel reveal">
          <h3 class="panel-title">群友语音发送者</h3>
          <p class="panel-subtitle">谁最常把话直接说出来。</p>
          <div class="voice-bars" id="human-voice-bars"></div>
          <div class="warning-box">${
            topVoiceMember
              ? `${esc(topVoiceMember.display_name)} 一年发了 ${fmt(
                  topVoiceMember.parts
                )} 条语音。`
              : "这一年没有群友语音。"
          }</div>
        </article>
        <article class="panel reveal">
          <h3 class="panel-title">群友语音时长分布</h3>
          <p class="panel-subtitle">短语音通常是主力。</p>
          <div class="sample-bars">${voiceBins}</div>
          <div class="note-box">语音只保留条数、发送者和时长，不把音频内容放进文字报告。</div>
        </article>
      </div>

      <div class="grid-2 chart-panel">
        <article class="panel reveal">
          <h3 class="panel-title">机器人发言排行</h3>
          <p class="panel-subtitle">查询、签到、抽签和自动接话。</p>
          <div class="bot-bars" id="bot-bars"></div>
          ${
            D.botMembers.length
              ? ""
              : '<div class="empty-state">群里没有机器人或服务账号。</div>'
          }
        </article>
        <article class="panel reveal">
          <h3 class="panel-title">机器人生存观察</h3>
          <p class="panel-subtitle">群聊里的自动化角落。</p>
          <div class="grid-2">
            <div class="mini-stat"><small>最高机器人</small><b>${
              topBot
                ? `${esc(topBot.display_name)} · ${fmt(topBot.message_records)} 条`
                : "暂无"
            }</b></div>
            <div class="mini-stat"><small>语音最多机器人</small><b>${
              topBotVoice
                ? `${esc(topBotVoice.display_name)} · ${fmt(topBotVoice.parts)} 条`
                : "暂无"
            }</b></div>
            <div class="mini-stat"><small>带指令的群友发言</small><b>${fmt(
              topicsSummary.records_with_slash_command
            )} 条</b></div>
            <div class="mini-stat"><small>最常被使用的指令</small><b>${
              D.hotCommands[0]
                ? `${esc(D.hotCommands[0].command)} · ${fmt(
                    D.hotCommands[0].occurrences
                  )} 次`
                : "暂无"
            }</b></div>
          </div>
          <div class="note-box">机器人不下场抢群友的位置，但它们掉的线，大家通常会第一时间发现。</div>
        </article>
      </div>
    </section>

    <section class="chapter" id="chapter-8">
      <header class="chapter-head reveal">
        <div class="chapter-number">08</div>
        <div>
          <p class="chapter-kicker">A year kept alive by replies</p>
          <h2>年度总结</h2>
          <p class="chapter-intro">最后用几个关键词，把这一年的群聊收个尾。</p>
        </div>
      </header>

      <div class="keyword-grid">${
        keywordCards || '<div class="empty-state">没有设置年度关键词。</div>'
      }</div>

      <article class="closing-card reveal" style="margin-top:28px">
        <h3>${esc(D.summary.headline || `${year} 的群聊，留在这里`)}</h3>
        <p>${esc(D.summary.text || "")}</p>
        <div class="closing-signature">${esc(dateOnly(meta.coverage_start))} — ${esc(
    dateOnly(meta.coverage_end)
  )} · ${esc(year)} 群里共同存档</div>
      </article>
    </section>
  </main>

  <footer class="site-footer" id="footer">
    <strong>${esc(year)} 群聊年度报告 · ${esc(D.group_name)}</strong><br>
    给群友们留一份能一起翻、一起笑、过一阵子再看还会想起当时的年度存档。<br>
    ${esc(D.summary.privacy || "只把适合群内一起回看的内容放进这本年度册。")}
  </footer>

  <div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="年度瞬间放大查看">
    <div class="lightbox-inner">
      <button class="lightbox-close" type="button" data-close-lightbox aria-label="关闭">×</button>
      <div id="lightbox-content"></div>
    </div>
  </div>

  <script>window.GROUP_REPORT_DATA = ${dataScript};</script>
  <script src="assets/app.js"></script>
</body>
</html>
`;
}

function renderReport(options) {
  const D = normalizeReportData(options.reportData);
  const outputDir = path.resolve(options.outputDir);
  const templateDir = path.resolve(
    options.templateDir || path.join(__dirname, "..", "templates")
  );
  const reportDir = path.join(outputDir, "report");
  const assetsDir = path.join(reportDir, "assets");
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.copyFileSync(
    path.join(templateDir, "assets", "style.css"),
    path.join(assetsDir, "style.css")
  );
  fs.copyFileSync(
    path.join(templateDir, "assets", "app.js"),
    path.join(assetsDir, "app.js")
  );
  const html = buildHtml(D);
  const outputPath = path.join(reportDir, "index.html");
  fs.writeFileSync(outputPath, html, "utf8");
  return {
    htmlPath: outputPath,
    htmlBytes: Buffer.byteLength(html, "utf8"),
    data: D,
  };
}

module.exports = { buildHtml, normalizeReportData, renderReport };
