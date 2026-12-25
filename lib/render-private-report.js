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

const pct = (part, whole) =>
  whole ? ((part / whole) * 100).toFixed(1) : "0";

function duration(seconds) {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  if (value < 60) return `${value} 秒`;
  if (value < 3600) return `${Math.floor(value / 60)} 分 ${value % 60} 秒`;
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  return `${hours} 小时 ${minutes} 分`;
}

function renderCalendar(D) {
  const max = Math.max(
    ...Object.values(D.calendar).flatMap((month) =>
      month.days.map((day) => day.total || 0)
    ),
    1
  );
  return Object.entries(D.calendar)
    .map(([month, info]) => {
      const blanks = Array.from(
        { length: info.first_weekday || 0 },
        () => '<span class="calendar-day blank"></span>'
      ).join("");
      const days = info.days
        .map((day) => {
          const level =
            day.total <= 0
              ? 0
              : Math.min(5, Math.max(1, Math.ceil((day.total / max) * 5)));
          return `<span class="calendar-day" data-level="${level}" data-date="${esc(
            day.date
          )}" data-total="${day.total}" data-self="${day.self}" data-other="${
            day.other
          }"></span>`;
        })
        .join("");
      return `
        <div class="calendar-month">
          <h4>${Number(month.slice(5))} 月</h4>
          <div class="calendar-week"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
          <div class="calendar-days">${blanks}${days}</div>
        </div>`;
    })
    .join("");
}

function renderHighlights(D) {
  return D.highlights
    .map(
      (item) => `
        <article class="highlight">
          <small>${esc(item.label)}</small>
          <strong>${esc(item.value)}</strong>
          <span>${esc(item.detail)}</span>
        </article>`
    )
    .join("");
}

function renderTopDays(D) {
  return D.top_days
    .slice(0, 8)
    .map(
      (day, index) => `
        <div class="day-row">
          <span><strong>${String(index + 1).padStart(2, "0")}</strong>　${esc(
        day.date
      )}　<small>${esc(D.labels.self)} ${fmt(day.self)} · ${esc(
        D.labels.other
      )} ${fmt(day.other)}</small></span>
          <b>${fmt(day.total)} 条</b>
        </div>`
    )
    .join("");
}

function renderPerson(side, profile, D) {
  return `
    <article class="person-card ${side}">
      <div class="person-head">
        <h3>${esc(profile.label)}</h3>
        <span>${side === "self" ? "发出" : "收到"} ${fmt(
    profile.share_percent
  )}%</span>
      </div>
      <div class="metric-grid">
        <div class="metric"><small>消息</small><b>${fmt(
          profile.message_records
        )} 条</b></div>
        <div class="metric"><small>活跃日</small><b>${fmt(
          profile.active_days
        )} 天</b></div>
        <div class="metric"><small>活跃日均</small><b>${fmt(
          profile.average_per_active_day
        )}</b></div>
        <div class="metric"><small>最高时段</small><b>${String(
          profile.peak_hour
        ).padStart(2, "0")}:00</b></div>
        <div class="metric"><small>文本消息</small><b>${fmt(
          profile.text_records
        )} 条</b></div>
        <div class="metric"><small>平均字数</small><b>${fmt(
          profile.average_text_chars
        )}</b></div>
        <div class="metric"><small>图片块</small><b>${fmt(
          profile.image_parts
        )}</b></div>
        <div class="metric"><small>语音</small><b>${fmt(
          profile.voice_parts
        )} 条</b></div>
        <div class="metric"><small>表情</small><b>${fmt(
          profile.sticker_parts
        )}</b></div>
        <div class="metric"><small>文件/视频</small><b>${fmt(
          profile.file_parts + profile.video_parts
        )}</b></div>
        <div class="metric"><small>开启会话</small><b>${fmt(
          profile.session_starts
        )} 次</b></div>
        <div class="metric"><small>最长连发</small><b>${fmt(
          profile.consecutive_runs.max_length
        )} 条</b></div>
      </div>
      <div class="token-line">
        ${
          profile.top_tokens
            .slice(0, 8)
            .map(
              (item) =>
                `<span>${esc(item.token)} · ${fmt(item.count)}</span>`
            )
            .join("") || "<span>没有达到统计门槛的高频词</span>"
        }
      </div>
    </article>`;
}

function renderPhrases(D) {
  if (!D.phrases.length) {
    return '<div class="empty">没有足够重复的短句。</div>';
  }
  return D.phrases
    .map(
      (item) => `
        <article class="phrase">
          <h4>「${esc(item.phrase)}」</h4>
          <p>共 ${fmt(item.count)} 次 · ${esc(D.labels.self)} ${fmt(
        item.self_count
      )} 次 · ${esc(D.labels.other)} ${fmt(item.other_count)} 次</p>
          <blockquote>${esc(item.example.time)}　${esc(
        item.example.speaker
      )}：${esc(item.example.text)}</blockquote>
        </article>`
    )
    .join("");
}

function renderDialogues(D) {
  if (!D.dialogues.length) {
    return '<div class="empty">没有可展示的连续消息片段。</div>';
  }
  return D.dialogues
    .map(
      (item, index) => `
        <article class="dialogue">
          <header class="dialogue-head">
            <div>
              <h4>连续消息片段 ${String(index + 1).padStart(2, "0")}</h4>
              <span>${esc(item.start_time)} — ${esc(
        item.end_time.slice(11)
      )}</span>
            </div>
            <span>${fmt(item.message_count)} 条 · ${duration(
        item.duration_seconds
      )}</span>
          </header>
          <div class="messages">
            ${item.messages
              .map(
                (message) => `
                  <div class="message ${message.side === "other" ? "other" : ""}">
                    <small>${esc(message.speaker)} · ${esc(
                  message.time.slice(11)
                )}</small>
                    ${esc(message.text)}
                  </div>`
              )
              .join("")}
          </div>
        </article>`
    )
    .join("");
}

function renderTimeline(D) {
  return D.timeline
    .map((item) => {
      const day = item.top_day;
      return `
        <article class="month-row">
          <strong>${Number(item.month)}</strong>
          <div class="month-num">
            ${fmt(item.total)} 条<br>${fmt(item.active_days)} 个活跃日
          </div>
          <div>
            <h4>${esc(item.title)}</h4>
            <p>${esc(D.labels.self)} ${fmt(item.self)} 条，${esc(
        D.labels.other
      )} ${fmt(item.other)} 条${
        day ? `；记录最多的一天是 ${esc(day.date)}（${fmt(day.total)} 条）` : ""
      }。</p>
          </div>
        </article>`;
    })
    .join("");
}

function renderGallery(D) {
  if (!D.media.selected_images.length) {
    return '<div class="empty">本次没有选入图片。</div>';
  }
  return D.media.selected_images
    .map(
      (image) => `
        <article class="gallery-card" data-lightbox
          data-src="${esc(image.path)}"
          data-title="${esc(image.title)}"
          data-caption="${esc(image.caption)}">
          <div class="gallery-image"><img src="${esc(
            image.path
          )}" alt="${esc(image.title)}" loading="lazy"></div>
          <div class="gallery-body">
            <h4>${esc(image.title)}</h4>
            <p>${esc(image.caption || image.category)}</p>
          </div>
        </article>`
    )
    .join("");
}

function renderSegments(D) {
  const total = D.overview.raw_records || 1;
  return `
    <div class="split-bar" aria-label="消息来源构成">
      <span class="split-self" style="width:${pct(
        D.overview.self_records,
        total
      )}%"></span>
      <span class="split-other" style="width:${pct(
        D.overview.other_records,
        total
      )}%"></span>
    </div>
    <div class="legend">
      <span><i></i>${esc(D.labels.self)} ${fmt(
    D.overview.self_records
  )} 条</span>
      <span><i class="other"></i>${esc(D.labels.other)} ${fmt(
    D.overview.other_records
  )} 条</span>
      ${
        D.overview.unknown_records
          ? `<span><i class="neutral"></i>未归类 ${fmt(
              D.overview.unknown_records
            )} 条</span>`
          : ""
      }
    </div>`;
}

function buildHtml(D) {
  const year = D.report_year;
  const dataScript = JSON.stringify(D).replaceAll("<", "\\u003c");
  const O = D.overview;
  const S = D.sessions;
  const peakHour = D.hourly.all.indexOf(Math.max(...D.hourly.all));
  const activeHours = D.hourly.all.filter((value) => value > 0).length;
  const replySelf = D.reply_intervals.self;
  const replyOther = D.reply_intervals.other;

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="robots" content="noindex,nofollow">
  <title>${esc(year)} 私聊年度报告</title>
  <link rel="stylesheet" href="assets/style.css">
</head>
<body>
  <nav class="top-nav" aria-label="报告章节">
    <a href="#cover">封面</a>
    <a href="#overview">总览</a>
    <a href="#time">时间</a>
    <a href="#dialogue">对话</a>
    <a href="#people">账号</a>
    <a href="#content">内容</a>
    <a href="#words">高频词</a>
    <a href="#timeline">月份</a>
    <a href="#ending">年度存档</a>
  </nav>

  <main>
    <section class="cover" id="cover">
      <article class="cover-card">
        <div class="cover-main">
          <div class="cover-copy">
            <div class="eyebrow">Private chat · ${esc(year)} annual report</div>
            <h1>${esc(year)}</h1>
            <h2>私聊年度报告</h2>
            <p class="cover-lead">从 ${esc(
              D.meta.coverage_start.slice(0, 10)
            )} 到 ${esc(
    D.meta.coverage_end.slice(0, 10)
  )}，这段私聊共留下 ${fmt(O.raw_records)} 条记录。</p>
          </div>
          <aside class="cover-side">
            <div>
              <h3>${esc(D.labels.self)} × ${esc(D.labels.other)}</h3>
              <p>按聊天记录中的发送与接收方向统计。</p>
            </div>
            <div class="cover-participants">
              <div class="cover-person"><span><i></i>${esc(
                D.labels.self
              )}</span><b>${fmt(O.self_records)} 条</b></div>
              <div class="cover-person other"><span><i></i>${esc(
                D.labels.other
              )}</span><b>${fmt(O.other_records)} 条</b></div>
            </div>
          </aside>
        </div>
        <div class="cover-ribbon">
          <div class="cover-stat"><strong>${fmt(
            O.raw_records
          )}</strong><span>全部记录</span></div>
          <div class="cover-stat"><strong>${fmt(
            O.active_days
          )}</strong><span>活跃日</span></div>
          <div class="cover-stat"><strong>${fmt(
            O.covered_days
          )}</strong><span>覆盖日</span></div>
          <div class="cover-stat"><strong>${fmt(
            S.count
          )}</strong><span>连续会话</span></div>
        </div>
      </article>
      <div class="scroll-note">向下阅读年度记录</div>
    </section>

    <section class="chapter" id="overview">
      <header class="chapter-head">
        <div class="chapter-no">01</div>
        <div>
          <p class="chapter-kicker">The year in numbers</p>
          <h2>年度总览</h2>
          <p class="chapter-intro">消息总量、活跃日期和每月分布。</p>
        </div>
      </header>
      <div class="stat-grid">
        <article class="stat-card"><small>全部记录</small><strong>${fmt(
          O.raw_records
        )}</strong><p>从 ${esc(O.first_time.slice(0, 10))} 到 ${esc(
    O.last_time.slice(0, 10)
  )}</p></article>
        <article class="stat-card"><small>${esc(
          D.labels.self
        )}</small><strong>${fmt(O.self_records)}</strong><p>${fmt(
    pct(O.self_records, O.raw_records)
  )}% 的记录由本机账号发出</p></article>
        <article class="stat-card"><small>${esc(
          D.labels.other
        )}</small><strong>${fmt(O.other_records)}</strong><p>${fmt(
    pct(O.other_records, O.raw_records)
  )}% 的记录由对方账号发出</p></article>
        <article class="stat-card"><small>覆盖日均</small><strong>${fmt(
          O.average_total_per_covered_day
        )}</strong><p>${fmt(O.covered_days)} 个自然日</p></article>
      </div>
      <div class="grid-2">
        <article class="panel">
          <h3>发送方向构成</h3>
          <p class="sub">全部 ${fmt(O.raw_records)} 条记录</p>
          ${renderSegments(D)}
        </article>
        <article class="panel">
          <h3>记录最多的一天</h3>
          <p class="sub">按全部记录数量排列</p>
          <div class="day-list">${renderTopDays(D)}</div>
        </article>
      </div>
      <div class="highlight-grid">${renderHighlights(D)}</div>
      <article class="panel" style="margin-top:18px">
        <h3>每月消息数量</h3>
        <p class="sub">${esc(D.labels.self)}、${esc(
    D.labels.other
  )}与未归类记录</p>
        <div class="chart" id="monthly-chart" data-label="每月消息数量"></div>
      </article>
    </section>

    <section class="chapter" id="time">
      <header class="chapter-head">
        <div class="chapter-no">02</div>
        <div>
          <p class="chapter-kicker">Calendar and rhythm</p>
          <h2>时间分布</h2>
          <p class="chapter-intro">一年里的活跃日期、每周变化和 24 小时分布。</p>
        </div>
      </header>
      <div class="grid-2">
        <article class="panel">
          <h3>年度日历</h3>
          <p class="sub">颜色对应当天记录数量</p>
          <div class="calendar">${renderCalendar(D)}</div>
        </article>
        <article class="panel">
          <h3>星期分布</h3>
          <p class="sub">周一到周日的累计记录</p>
          <div class="chart" id="weekday-chart" data-label="星期分布"></div>
        </article>
      </div>
      <div class="grid-2">
        <article class="panel">
          <h3>每周消息变化</h3>
          <p class="sub">按 ISO 周统计</p>
          <div class="chart" id="weekly-chart" data-label="每周消息变化"></div>
        </article>
        <article class="panel">
          <h3>一天中的消息分布</h3>
          <p class="sub">最活跃时段 ${String(peakHour).padStart(
            2,
            "0"
          )}:00，共有 ${activeHours} 个时段出现记录</p>
          <div class="chart" id="hour-chart" data-label="每小时消息数量"></div>
        </article>
      </div>
    </section>

    <section class="chapter" id="dialogue">
      <header class="chapter-head">
        <div class="chapter-no">03</div>
        <div>
          <p class="chapter-kicker">Sessions and intervals</p>
          <h2>对话结构</h2>
          <p class="chapter-intro">连续会话、换人发言间隔、连续消息和较长的时间间隔。</p>
        </div>
      </header>
      <div class="stat-grid">
        <article class="stat-card"><small>连续会话</small><strong>${fmt(
          S.count
        )}</strong><p>相邻记录间隔超过 1 小时会分成新会话</p></article>
        <article class="stat-card"><small>每组平均消息</small><strong>${fmt(
          S.average_messages
        )}</strong><p>中位数 ${fmt(S.median_messages)} 条</p></article>
        <article class="stat-card"><small>最长连续会话</small><strong>${fmt(
          S.longest_message_count
        )}</strong><p>共 ${fmt(S.longest_message_count)} 条记录</p></article>
        <article class="stat-card"><small>最长会话时长</small><strong>${duration(
          S.longest_duration_seconds
        )}</strong><p>平均 ${duration(S.average_duration_seconds)}</p></article>
      </div>
      <div class="grid-2">
        <article class="panel">
          <h3>开启会话</h3>
          <p class="sub">每一组连续消息的第一条</p>
          <div class="bars">
            <div class="bar-row"><span>${esc(
              D.labels.self
            )}</span><div class="bar-track"><div class="bar-fill" style="width:${pct(
    S.started_by_self,
    S.started_by_self + S.started_by_other
  )}%"></div></div><span>${fmt(S.started_by_self)} 次</span></div>
            <div class="bar-row"><span>${esc(
              D.labels.other
            )}</span><div class="bar-track"><div class="bar-fill other" style="width:${pct(
    S.started_by_other,
    S.started_by_self + S.started_by_other
  )}%"></div></div><span>${fmt(S.started_by_other)} 次</span></div>
          </div>
        </article>
        <article class="panel">
          <h3>换人回复间隔</h3>
          <p class="sub">相隔不超过 6 小时的下一条反向消息</p>
          <div class="bars">
            <div class="bar-row"><span>${esc(
              D.labels.self
            )}</span><div class="bar-track"><div class="bar-fill" style="width:${pct(
    replySelf.median || 0,
    Math.max(replySelf.median || 0, replyOther.median || 0, 1)
  )}%"></div></div><span>${fmt(replySelf.median || 0)} 秒</span></div>
            <div class="bar-row"><span>${esc(
              D.labels.other
            )}</span><div class="bar-track"><div class="bar-fill other" style="width:${pct(
    replyOther.median || 0,
    Math.max(replySelf.median || 0, replyOther.median || 0, 1)
  )}%"></div></div><span>${fmt(replyOther.median || 0)} 秒</span></div>
          </div>
        </article>
      </div>
      <div class="grid-2">
        <article class="panel">
          <h3>连续发言长度</h3>
          <p class="sub">同一账号连续发送的一组消息</p>
          <div class="pair-list">
            <div class="pair-row"><span>${esc(
              D.labels.self
            )}　<small>平均 ${fmt(
    D.consecutive_runs.self.average_length
  )} 条</small></span><b>最长 ${fmt(
    D.consecutive_runs.self.max_length
  )} 条</b></div>
            <div class="pair-row"><span>${esc(
              D.labels.other
            )}　<small>平均 ${fmt(
    D.consecutive_runs.other.average_length
  )} 条</small></span><b>最长 ${fmt(
    D.consecutive_runs.other.max_length
  )} 条</b></div>
          </div>
        </article>
        <article class="panel">
          <h3>较长的记录间隔</h3>
          <p class="sub">相邻两条记录间隔超过 1 小时</p>
          <div class="gap-list">
            ${
              D.silence_gaps
                .slice(0, 6)
                .map(
                  (gap) => `
                    <div class="gap-row"><span>${esc(
                      gap.start_time.slice(5, 10)
                    )} → ${esc(gap.end_time.slice(5, 10))}</span><b>${duration(
                    gap.duration_seconds
                  )}</b></div>`
                )
                .join("") || '<div class="empty">没有超过 1 小时的记录间隔。</div>'
            }
          </div>
        </article>
      </div>
    </section>

    <section class="chapter" id="people">
      <header class="chapter-head">
        <div class="chapter-no">04</div>
        <div>
          <p class="chapter-kicker">Two sending directions</p>
          <h2>账号年度数据</h2>
          <p class="chapter-intro">按照“发出”和“收到”两个方向并列统计。</p>
        </div>
      </header>
      <div class="person-grid">
        ${renderPerson("self", D.profiles.self, D)}
        ${renderPerson("other", D.profiles.other, D)}
      </div>
    </section>

    <section class="chapter" id="content">
      <header class="chapter-head">
        <div class="chapter-no">05</div>
        <div>
          <p class="chapter-kicker">Text, images and voice</p>
          <h2>内容构成</h2>
          <p class="chapter-intro">文字、图片、表情、语音、文件、视频和引用内容块。</p>
        </div>
      </header>
      <div class="stat-grid">
        <article class="stat-card"><small>图片内容块</small><strong>${fmt(
          D.profiles.self.image_parts + D.profiles.other.image_parts
        )}</strong><p>本地匹配 ${fmt(D.media.linked_images)} 个文件</p></article>
        <article class="stat-card"><small>语音内容块</small><strong>${fmt(
          D.audio.self.parts + D.audio.other.parts
        )}</strong><p>合计 ${fmt(
    D.audio.self.declared_seconds + D.audio.other.declared_seconds
  )} 秒</p></article>
        <article class="stat-card"><small>表情内容块</small><strong>${fmt(
          D.profiles.self.sticker_parts + D.profiles.other.sticker_parts
        )}</strong><p>独立表情内容块</p></article>
        <article class="stat-card"><small>文件与视频</small><strong>${fmt(
          D.profiles.self.file_parts +
            D.profiles.other.file_parts +
            D.profiles.self.video_parts +
            D.profiles.other.video_parts
        )}</strong><p>文件和视频内容块</p></article>
      </div>
      <div class="grid-2">
        <article class="panel">
          <h3>内容类型</h3>
          <p class="sub">按内容块数量排列</p>
          <div class="bars" id="type-bars"></div>
        </article>
        <article class="panel">
          <h3>文本长度</h3>
          <p class="sub">按文字消息统计</p>
          <div class="pair-list">
            <div class="pair-row"><span>${esc(
              D.labels.self
            )}　<small>${fmt(
    D.text.self.records
  )} 条文字</small></span><b>平均 ${fmt(
    D.text.self.summary.mean
  )} 字</b></div>
            <div class="pair-row"><span>${esc(
              D.labels.other
            )}　<small>${fmt(
    D.text.other.records
  )} 条文字</small></span><b>平均 ${fmt(
    D.text.other.summary.mean
  )} 字</b></div>
            <div class="pair-row"><span>${esc(
              D.labels.self
            )}　<small>最长文字</small></span><b>${fmt(
    D.text.self.summary.max
  )} 字</b></div>
            <div class="pair-row"><span>${esc(
              D.labels.other
            )}　<small>最长文字</small></span><b>${fmt(
    D.text.other.summary.max
  )} 字</b></div>
          </div>
        </article>
      </div>
      ${
        D.media.selected_images.length
          ? `<article class="panel" style="margin-top:18px">
        <h3>精选图片</h3>
        <p class="sub">配置中明确选入的图片</p>
        <div class="gallery">${renderGallery(D)}</div>
      </article>`
          : ""
      }
    </section>

    <section class="chapter" id="words">
      <header class="chapter-head">
        <div class="chapter-no">06</div>
        <div>
          <p class="chapter-kicker">Words and repeated phrases</p>
          <h2>高频词与原话</h2>
          <p class="chapter-intro">按词频和完整短句统计，引用均来自原始记录。</p>
        </div>
      </header>
      <article class="panel">
        <h3>高频词</h3>
        <p class="sub">前 ${Math.min(36, D.tokens.length)} 个词</p>
        <div class="token-line">
          ${D.tokens
            .slice(0, 36)
            .map(
              (item) =>
                `<span title="共 ${fmt(item.count)} 次">${esc(
                  item.token
                )} · ${fmt(item.count)}</span>`
            )
            .join("") || "<span>没有达到统计门槛的高频词</span>"}
        </div>
      </article>
      <article class="panel" style="margin-top:18px">
        <h3>重复短句</h3>
        <p class="sub">至少出现 3 次</p>
        <div class="phrase-grid">${renderPhrases(D)}</div>
      </article>
    </section>

    <section class="chapter" id="dialogues">
      <header class="chapter-head">
        <div class="chapter-no">07</div>
        <div>
          <p class="chapter-kicker">Continuous conversations</p>
          <h2>对话切片</h2>
          <p class="chapter-intro">按连续消息数量选出的五组记录，保留时间和原始文字。</p>
        </div>
      </header>
      <div class="dialogue-grid">${renderDialogues(D)}</div>
    </section>

    <section class="chapter" id="timeline">
      <header class="chapter-head">
        <div class="chapter-no">08</div>
        <div>
          <p class="chapter-kicker">Twelve months, in order</p>
          <h2>月度时间线</h2>
          <p class="chapter-intro">每个月一条记录，展示总量、方向和当月高频词。</p>
        </div>
      </header>
      <div class="timeline">${renderTimeline(D)}</div>
    </section>

    <section class="chapter" id="ending">
      <header class="chapter-head">
        <div class="chapter-no">09</div>
        <div>
          <p class="chapter-kicker">First, last and overall</p>
          <h2>年度存档</h2>
          <p class="chapter-intro">这一年第一条、最后一条记录与年度汇总。</p>
        </div>
      </header>
      <div class="first-last">
        <article class="message-end">
          <small>这一年的第一条记录 · ${esc(D.first_message.time)} · ${esc(
    D.first_message.speaker
  )}</small>
          <blockquote>${esc(D.first_message.text)}</blockquote>
        </article>
        <article class="message-end">
          <small>这一年的最后一条记录 · ${esc(D.last_message.time)} · ${esc(
    D.last_message.speaker
  )}</small>
          <blockquote>${esc(D.last_message.text)}</blockquote>
        </article>
      </div>
      <article class="closing">
        <h3>${esc(D.summary.headline)}</h3>
        <p>${esc(D.summary.text)}</p>
      </article>
    </section>
  </main>

  <footer class="footer">
    ${esc(year)} 私聊年度报告 · ${esc(D.labels.self)} × ${esc(D.labels.other)}
  </footer>

  <div class="lightbox" id="lightbox" role="dialog" aria-modal="true">
    <div class="lightbox-inner">
      <button class="lightbox-close" type="button" data-close aria-label="关闭">×</button>
      <div id="lightbox-content"></div>
    </div>
  </div>

  <script>window.PRIVATE_REPORT_DATA = ${dataScript};</script>
  <script src="assets/app.js"></script>
</body>
</html>
`;
}

function renderPrivateReport(options) {
  const D = options.reportData;
  const outputDir = path.resolve(options.outputDir);
  const templateDir = path.resolve(
    options.templateDir || path.join(__dirname, "..", "templates", "private")
  );
  const reportDir = path.join(outputDir, "report");
  const assetsDir = path.join(reportDir, "assets");
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.copyFileSync(
    path.join(templateDir, "style.css"),
    path.join(assetsDir, "style.css")
  );
  fs.copyFileSync(
    path.join(templateDir, "app.js"),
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

module.exports = {
  buildHtml,
  renderPrivateReport,
};
