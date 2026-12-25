"use strict";

const fs = require("fs");
const path = require("path");

const {
  extractAudioFilename,
  extractParts,
  imageInfo,
  isoWeek,
  loadRawRecords,
  normalizePhrase,
  normalizeTimestamp,
  percent,
  resolveInside,
  summarizeNumbers,
} = require("./analyze");

const STOPWORDS = new Set([
  "的","了","是","我","你","他","她","它","我们","你们","他们","这","那","这个","那个",
  "就","都","也","还","和","与","在","有","没","没有","不","不是","吗","呢","吧","啊",
  "呀","哈","哈哈","哈哈哈","嗯","哦","噢","诶","欸","哎","唉","哇","嘛","啦","么","个",
  "一个","什么","怎么","为什么","可以","就是","然后","但是","因为","所以","还是","可能",
  "感觉","觉得","知道","一下","这样","那样","真的","好像","有点","只是","已经","自己",
  "现在","时候","今天","明天","昨天","这种","这些","那些","不会","不能","不用","不要",
  "比较","其实","而且","不过","如果","虽然","应该","需要","有没有","是不是","能不能",
  "会不会","行不行","一点","一样","一直","一起","直接","确实","完全","非常","特别","挺",
  "很","太","又","再","才","只","会","能","要","想","说","讲","看","做","去","来","到",
  "给","跟","对","把","被","让","用","从","比","像","但","并","或者","以及","及","等",
  "等等","的话","之后","之前","以后","以前","里面","外面","上面","下面","大家","别人",
  "东西","事情","问题","时间","地方","后来","原来","当时","刚才","马上","这里","那里",
  "这边","那边","哪儿","哪里","谁","啥","怎么办","怎么回事","似乎","嗯嗯","好的","好",
]);

const DEFAULT_BLOCKED_PHRASES = new Set([
  "我草",
  "卧槽",
  "傻逼",
  "他妈的",
  "操你",
  "滚",
  "妈的",
  "草泥马",
]);

function bump(map, key, amount = 1) {
  map[key] = (map[key] || 0) + amount;
}

function parseTimestamp(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(text || "");
  if (!match) return null;
  const [, y, m, d, h, mi, s] = match.map(Number);
  return Date.UTC(y, m - 1, d, h, mi, s);
}

function sideOf(record) {
  if (record.direction === "发") return "self";
  if (record.direction === "收") return "other";
  return "unknown";
}

function textOf(parts) {
  return parts
    .filter((part) => part.type === "text" && typeof part.value === "string")
    .map((part) => part.value)
    .join("\n");
}

function primaryType(parts) {
  const priority = [
    "text",
    "voice",
    "image",
    "sticker",
    "file",
    "video",
    "call",
    "redpacket",
  ];
  for (const type of priority) {
    if (parts.some((part) => part.type === type)) return type;
  }
  return "other";
}

function typeLabel(type) {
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
    other: "其他内容",
  };
  return labels[type] || "内容";
}

function extractImageStems(value) {
  const stems = new Set();
  for (const match of String(value || "").matchAll(
    /([a-f0-9]{32})(?:_0)?\.(?:png|jpe?g|gif|webp)/gi
  )) {
    stems.add(match[1].toLowerCase());
  }
  return [...stems];
}

function normalizeCoverageEnd(value) {
  if (!value) return null;
  return normalizeTimestamp(value);
}

function analyzePrivate(options) {
  const year = Number(options.year || 2026);
  const raw = loadRawRecords(options.input);
  const config = options.config || {};
  const labels = {
    self:
      config.private_labels?.self ||
      config.self_label ||
      "本机账号",
    other:
      config.private_labels?.other ||
      config.other_label ||
      "对方账号",
  };

  const outputDir = path.resolve(options.output);
  const reportDir = path.join(outputDir, "report");
  const mediaOutDir = path.join(reportDir, "assets", "media");
  fs.mkdirSync(path.join(outputDir, "data"), { recursive: true });
  fs.mkdirSync(mediaOutDir, { recursive: true });

  const normalized = [];
  let invalidTimeRecords = 0;
  for (let index = 0; index < raw.length; index += 1) {
    const record = raw[index];
    const time = normalizeTimestamp(
      record.time ?? record.timestamp ?? record.datetime ?? record.date
    );
    if (!time) {
      invalidTimeRecords += 1;
      continue;
    }
    const parts = extractParts(record);
    normalized.push({
      source_index: index,
      time,
      ts: parseTimestamp(time),
      year: Number(time.slice(0, 4)),
      month: time.slice(0, 7),
      date: time.slice(0, 10),
      hour: Number(time.slice(11, 13)),
      weekday: new Date(parseTimestamp(time)).getUTCDay(),
      side: sideOf(record),
      parts,
      text: textOf(parts),
      primary_type: primaryType(parts),
    });
  }
  normalized.sort((a, b) => a.ts - b.ts || a.source_index - b.source_index);
  const yearRows = normalized.filter((row) => row.year === year);
  if (!yearRows.length) {
    throw new Error(`输入数据中没有 ${year} 年的私聊记录。`);
  }

  const dialogueRows = yearRows.filter((row) => row.side !== "unknown");
  const activeDates = new Set();
  const activeDatesBySide = { self: new Set(), other: new Set(), unknown: new Set() };
  const daily = {};
  const dailyBySide = {};
  const monthlyRaw = {};
  const weekly = { all: {}, self: {}, other: {}, unknown: {} };
  const hourly = {
    all: Array(24).fill(0),
    self: Array(24).fill(0),
    other: Array(24).fill(0),
    unknown: Array(24).fill(0),
  };
  const weekday = {
    all: Array(7).fill(0),
    self: Array(7).fill(0),
    other: Array(7).fill(0),
    unknown: Array(7).fill(0),
  };
  const typeCounts = { self: {}, other: {}, unknown: {} };
  const primaryTypes = { self: {}, other: {}, unknown: {} };
  const contentParts = { self: {}, other: {}, unknown: {} };
  const sideStats = {};
  for (const side of ["self", "other", "unknown"]) {
    sideStats[side] = {
      message_records: 0,
      first_time: null,
      last_time: null,
      text_records: 0,
      text_chars: 0,
      text_lengths: [],
      image_parts: 0,
      image_records: 0,
      voice_parts: 0,
      voice_seconds: 0,
      sticker_parts: 0,
      file_parts: 0,
      video_parts: 0,
      quote_parts: 0,
      tokens: {},
      phrases: {},
    };
  }

  const tokenCounts = {};
  const tokenBySide = { self: {}, other: {} };
  const tokenByMonth = {};
  const phraseMap = new Map();
  const imageRefsByStem = new Map();
  const audioRefsByStem = new Map();
  const segmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });

  for (const row of yearRows) {
    const side = row.side;
    const stats = sideStats[side];
    activeDates.add(row.date);
    activeDatesBySide[side].add(row.date);
    bump(daily, row.date);
    if (!dailyBySide[row.date]) {
      dailyBySide[row.date] = { all: 0, self: 0, other: 0, unknown: 0 };
    }
    dailyBySide[row.date].all += 1;
    dailyBySide[row.date][side] += 1;
    bump(weekly.all, isoWeek(row.time));
    bump(weekly[side], isoWeek(row.time));
    hourly.all[row.hour] += 1;
    hourly[side][row.hour] += 1;
    weekday.all[row.weekday] += 1;
    weekday[side][row.weekday] += 1;

    if (!monthlyRaw[row.month]) {
      monthlyRaw[row.month] = {
        total: 0,
        self: 0,
        other: 0,
        unknown: 0,
        active_dates: new Set(),
        image_parts: 0,
        voice_parts: 0,
      };
    }
    monthlyRaw[row.month].total += 1;
    monthlyRaw[row.month][side] += 1;
    monthlyRaw[row.month].active_dates.add(row.date);

    stats.message_records += 1;
    if (!stats.first_time || row.time < stats.first_time) stats.first_time = row.time;
    if (!stats.last_time || row.time > stats.last_time) stats.last_time = row.time;
    bump(primaryTypes[side], row.primary_type);

    let hasImage = false;
    for (const part of row.parts) {
      bump(contentParts[side], part.type);
      bump(typeCounts[side], part.type);
      if (part.type === "image") {
        stats.image_parts += 1;
        hasImage = true;
        if (side !== "unknown") monthlyRaw[row.month].image_parts += 1;
        const stems = extractImageStems(part.value);
        for (const stem of stems) {
          if (!imageRefsByStem.has(stem)) imageRefsByStem.set(stem, []);
          imageRefsByStem.get(stem).push({
            source_index: row.source_index,
            time: row.time,
            side,
          });
        }
      } else if (part.type === "voice") {
        stats.voice_parts += 1;
        if (side !== "unknown") monthlyRaw[row.month].voice_parts += 1;
        const value = String(part.value || "");
        const durationMatch = /^(\d+)\s*(?:″|"|秒)/.exec(value.trim());
        const duration = durationMatch ? Number(durationMatch[1]) : 0;
        stats.voice_seconds += duration;
        const file = extractAudioFilename(value);
        if (file) {
          if (!audioRefsByStem.has(file.stem)) audioRefsByStem.set(file.stem, []);
          audioRefsByStem.get(file.stem).push({
            source_index: row.source_index,
            time: row.time,
            side,
            duration_seconds: duration,
            extension: file.extension,
          });
        }
      } else if (part.type === "sticker") {
        stats.sticker_parts += 1;
      } else if (part.type === "file") {
        stats.file_parts += 1;
      } else if (part.type === "video") {
        stats.video_parts += 1;
      } else if (part.type === "quote") {
        stats.quote_parts += 1;
      }
    }
    if (hasImage) stats.image_records += 1;

    if (row.text && side !== "unknown") {
      const length = Array.from(row.text.replace(/\s/gu, "")).length;
      stats.text_records += 1;
      stats.text_chars += length;
      stats.text_lengths.push(length);
      const cleaned = row.text.replace(/@[^\r\n]+/gu, " ");
      for (const segment of segmenter.segment(cleaned)) {
        if (!segment.isWordLike) continue;
        const token = segment.segment
          .trim()
          .toLowerCase()
          .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
        if (!token || STOPWORDS.has(token)) continue;
        if (/^\d+$/.test(token)) continue;
        if (token.length > 18) continue;
        bump(tokenCounts, token);
        bump(tokenBySide[side], token);
        if (!tokenByMonth[token]) tokenByMonth[token] = {};
        bump(tokenByMonth[token], row.month);
        bump(stats.tokens, token);
      }
      const phrase = normalizePhrase(row.text);
      if (
        phrase.length >= 2 &&
        phrase.length <= 24 &&
        !/^[\p{P}\p{S}\s]+$/u.test(phrase)
      ) {
        bump(stats.phrases, phrase);
        if (!phraseMap.has(phrase)) phraseMap.set(phrase, []);
        phraseMap.get(phrase).push({
          source_index: row.source_index,
          time: row.time,
          side,
          speaker: side === "self" ? labels.self : labels.other,
          text: row.text,
        });
      }
    }
  }

  const firstRow = yearRows[0];
  const lastRow = yearRows[yearRows.length - 1];
  const coverageStart = parseTimestamp(`${firstRow.date} 00:00:00`);
  const configuredCoverageEnd = normalizeCoverageEnd(config.coverage_end);
  const coverageEndText = configuredCoverageEnd || lastRow.time;
  const coverageEnd = parseTimestamp(`${coverageEndText.slice(0, 10)} 00:00:00`);
  const coveredDays = Math.max(
    1,
    Math.floor((coverageEnd - coverageStart) / 86400000) + 1
  );
  const overview = {
    raw_records: yearRows.length,
    self_records: sideStats.self.message_records,
    other_records: sideStats.other.message_records,
    unknown_records: sideStats.unknown.message_records,
    invalid_time_records: invalidTimeRecords,
    active_days: activeDates.size,
    covered_days: coveredDays,
    average_total_per_covered_day: Number(
      (yearRows.length / coveredDays).toFixed(1)
    ),
    average_dialogue_per_covered_day: Number(
      (dialogueRows.length / coveredDays).toFixed(1)
    ),
    first_time: firstRow.time,
    last_time: lastRow.time,
  };

  const tokens = Object.entries(tokenCounts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 120)
    .map(([token, count]) => ({
      token,
      count,
      self_count: tokenBySide.self[token] || 0,
      other_count: tokenBySide.other[token] || 0,
    }));

  const blocked = new Set([
    ...DEFAULT_BLOCKED_PHRASES,
    ...(config.blocked_phrases || []).map((phrase) => normalizePhrase(phrase)),
  ]);
  const phrases = [...phraseMap.entries()]
    .map(([phrase, messages]) => ({
      phrase,
      count: messages.length,
      self_count: messages.filter((item) => item.side === "self").length,
      other_count: messages.filter((item) => item.side === "other").length,
      first_time: messages[0].time,
      last_time: messages[messages.length - 1].time,
      example: messages[0],
      messages,
    }))
    .filter(
      (item) =>
        item.count >= 3 &&
        !blocked.has(item.phrase) &&
        !item.phrase.startsWith("/") &&
        !/^[0-9\p{P}\p{S}]+$/u.test(item.phrase)
    )
    .sort((a, b) => b.count - a.count || a.phrase.localeCompare(b.phrase))
    .slice(0, 12)
    .map(({ messages, ...item }) => item);

  const sessions = [];
  let currentSession = null;
  for (const row of dialogueRows) {
    const previous = currentSession?.rows[currentSession.rows.length - 1];
    if (!currentSession || row.ts - previous.ts > 3600 * 1000) {
      if (currentSession) sessions.push(currentSession);
      currentSession = {
        rows: [row],
        start_time: row.time,
        end_time: row.time,
        start_ts: row.ts,
        end_ts: row.ts,
        self: row.side === "self" ? 1 : 0,
        other: row.side === "other" ? 1 : 0,
        initiator: row.side,
      };
    } else {
      currentSession.rows.push(row);
      currentSession.end_time = row.time;
      currentSession.end_ts = row.ts;
      currentSession[row.side] += 1;
    }
  }
  if (currentSession) sessions.push(currentSession);
  const finalizedSessions = sessions.map((session) => ({
    ...session,
    message_count: session.rows.length,
    duration_seconds: Math.max(
      0,
      Math.round((session.end_ts - session.start_ts) / 1000)
    ),
  }));
  const sessionsByCount = [...finalizedSessions].sort(
    (a, b) =>
      b.message_count - a.message_count ||
      b.duration_seconds - a.duration_seconds ||
      a.start_time.localeCompare(b.start_time)
  );
  const sessionStarts = {
    self: finalizedSessions.filter((item) => item.initiator === "self").length,
    other: finalizedSessions.filter((item) => item.initiator === "other").length,
  };
  const sessionStats = {
    count: finalizedSessions.length,
    average_messages: Number(
      (
        finalizedSessions.reduce((sum, item) => sum + item.message_count, 0) /
        Math.max(1, finalizedSessions.length)
      ).toFixed(1)
    ),
    median_messages:
      summarizeNumbers(finalizedSessions.map((item) => item.message_count))
        .median || 0,
    average_duration_seconds:
      summarizeNumbers(
        finalizedSessions.map((item) => item.duration_seconds)
      ).mean || 0,
    median_duration_seconds:
      summarizeNumbers(
        finalizedSessions.map((item) => item.duration_seconds)
      ).median || 0,
    longest_message_count: sessionsByCount[0]?.message_count || 0,
    longest_duration_seconds: Math.max(
      0,
      ...finalizedSessions.map((item) => item.duration_seconds)
    ),
    started_by_self: sessionStarts.self,
    started_by_other: sessionStarts.other,
  };

  const replyIntervals = { self: [], other: [] };
  for (let i = 1; i < dialogueRows.length; i += 1) {
    const previous = dialogueRows[i - 1];
    const current = dialogueRows[i];
    if (previous.side === current.side) continue;
    const gap = Math.round((current.ts - previous.ts) / 1000);
    if (gap >= 0 && gap <= 6 * 3600) {
      replyIntervals[current.side].push(gap);
    }
  }
  const replySummary = {
    self: summarizeNumbers(replyIntervals.self),
    other: summarizeNumbers(replyIntervals.other),
  };

  const runStats = { self: [], other: [] };
  let runSide = null;
  let runLength = 0;
  for (const row of dialogueRows) {
    if (row.side === runSide) {
      runLength += 1;
    } else {
      if (runSide && runLength > 0) runStats[runSide].push(runLength);
      runSide = row.side;
      runLength = 1;
    }
  }
  if (runSide && runLength > 0) runStats[runSide].push(runLength);
  const consecutiveRuns = {
    self: {
      runs: runStats.self.length,
      average_length:
        summarizeNumbers(runStats.self).mean || 0,
      max_length: Math.max(0, ...runStats.self),
    },
    other: {
      runs: runStats.other.length,
      average_length:
        summarizeNumbers(runStats.other).mean || 0,
      max_length: Math.max(0, ...runStats.other),
    },
  };

  const silenceGaps = [];
  for (let i = 1; i < dialogueRows.length; i += 1) {
    const previous = dialogueRows[i - 1];
    const current = dialogueRows[i];
    const seconds = Math.round((current.ts - previous.ts) / 1000);
    if (seconds > 3600) {
      silenceGaps.push({
        start_time: previous.time,
        end_time: current.time,
        duration_seconds: seconds,
        from_side: previous.side,
        to_side: current.side,
      });
    }
  }
  silenceGaps.sort((a, b) => b.duration_seconds - a.duration_seconds);

  const topDays = Object.entries(daily)
    .map(([date, count]) => ({
      date,
      total: count,
      ...dailyBySide[date],
    }))
    .sort((a, b) => b.total - a.total || a.date.localeCompare(b.date))
    .slice(0, 10);

  const monthNumbers = Object.keys(monthlyRaw)
    .map((month) => Number(month.slice(5)))
    .filter(Number.isFinite);
  const lastMonth = Math.max(...monthNumbers, 1);
  const monthKeys = Array.from(
    { length: lastMonth },
    (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`
  );
  const monthly = {};
  for (const month of monthKeys) {
    const value = monthlyRaw[month] || {
      total: 0,
      self: 0,
      other: 0,
      unknown: 0,
      active_dates: new Set(),
      image_parts: 0,
      voice_parts: 0,
    };
    const topTokens = Object.entries(tokenByMonth)
      .map(([token, months]) => ({
        token,
        count: months[month] || 0,
      }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count || a.token.localeCompare(b.token))
      .slice(0, 4);
    monthly[month] = {
      total: value.total,
      self: value.self,
      other: value.other,
      unknown: value.unknown,
      active_days: value.active_dates.size,
      image_parts: value.image_parts,
      voice_parts: value.voice_parts,
      top_tokens: topTokens,
    };
  }

  const partialMonth =
    Number(lastRow.time.slice(8, 10)) <
    new Date(Date.UTC(year, Number(lastRow.month.slice(5, 7)), 0)).getUTCDate()
      ? lastRow.month
      : null;
  const timeline = monthKeys.map((month) => {
    const item = monthly[month];
    const day = topDays.find((entry) => entry.date.startsWith(month));
    const tokenText = item.top_tokens
      .slice(0, 2)
      .map((entry) => `${entry.token}（${entry.count}）`)
      .join("、");
    return {
      month: month.slice(5),
      month_key: month,
      title: tokenText || "这个月的记录",
      total: item.total,
      self: item.self,
      other: item.other,
      unknown: item.unknown,
      active_days: item.active_days,
      image_parts: item.image_parts,
      voice_parts: item.voice_parts,
      top_tokens: item.top_tokens,
      top_day: day || null,
      is_partial: month === partialMonth,
    };
  });

  const calendar = {};
  for (let monthIndex = 0; monthIndex < 12; monthIndex += 1) {
    const month = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const maxDay =
      month === lastRow.month ? Number(lastRow.date.slice(8, 10)) : daysInMonth;
    const days = [];
    for (let day = 1; day <= maxDay; day += 1) {
      const date = `${month}-${String(day).padStart(2, "0")}`;
      days.push({
        date,
        weekday: new Date(Date.UTC(year, monthIndex, day)).getUTCDay(),
        total: daily[date] || 0,
        self: dailyBySide[date]?.self || 0,
        other: dailyBySide[date]?.other || 0,
      });
    }
    calendar[month] = {
      first_weekday: new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(),
      days,
    };
  }

  const mediaDir =
    options.mediaDir && fs.existsSync(options.mediaDir) ? options.mediaDir : null;
  const audioDir =
    options.audioDir && fs.existsSync(options.audioDir) ? options.audioDir : null;
  const mediaNames = new Map();
  if (mediaDir) {
    for (const entry of fs.readdirSync(mediaDir, { withFileTypes: true })) {
      if (entry.isFile()) {
        mediaNames.set(path.parse(entry.name).name.toLowerCase(), entry.name);
      }
    }
  }
  const audioNames = new Map();
  if (audioDir) {
    for (const entry of fs.readdirSync(audioDir, { withFileTypes: true })) {
      if (entry.isFile()) {
        audioNames.set(path.parse(entry.name).name.toLowerCase(), entry.name);
      }
    }
  }

  const linkedImages = [];
  if (mediaDir) {
    for (const [stem, refs] of imageRefsByStem.entries()) {
      const fileName = mediaNames.get(stem);
      if (!fileName) continue;
      const fullPath = path.join(mediaDir, fileName);
      const buffer = fs.readFileSync(fullPath);
      const info = imageInfo(buffer);
      linkedImages.push({
        stem,
        file_name: fileName,
        bytes: buffer.length,
        width: info.width,
        height: info.height,
        actual_format: info.format,
        reference_parts: refs.length,
        source_index: refs[0]?.source_index || null,
        first_time: refs.reduce(
          (min, ref) => (!min || ref.time < min ? ref.time : min),
          null
        ),
        last_time: refs.reduce(
          (max, ref) => (!max || ref.time > max ? ref.time : max),
          null
        ),
      });
    }
  }
  linkedImages.sort(
    (a, b) => b.reference_parts - a.reference_parts || a.file_name.localeCompare(b.file_name)
  );

  const selectedImages = [];
  for (
    let index = 0;
    index < (config.selected_images || []).length;
    index += 1
  ) {
    const item = config.selected_images[index];
    if (!mediaDir || !item.file_name) continue;
    const sourcePath = resolveInside(mediaDir, item.file_name);
    if (!sourcePath || !fs.existsSync(sourcePath)) continue;
    const buffer = fs.readFileSync(sourcePath);
    const info = imageInfo(buffer);
    const formatExtension = { jpeg: ".jpg", png: ".png", gif: ".gif" }[
      info.format
    ];
    const sourceExt = path.extname(item.file_name).toLowerCase();
    const ext =
      formatExtension ||
      (/^\.[a-z0-9]{2,5}$/.test(sourceExt) ? sourceExt : ".bin");
    const targetName = `selected-${String(index + 1).padStart(2, "0")}${ext}`;
    fs.copyFileSync(sourcePath, path.join(mediaOutDir, targetName));
    selectedImages.push({
      asset: targetName,
      path: `assets/media/${targetName}`,
      title: item.title || `年度图片 ${index + 1}`,
      caption: item.caption || "",
      category: item.category || "精选图片",
      width: info.width,
      height: info.height,
      source_index:
        imageRefsByStem.get(path.parse(item.file_name).name.toLowerCase())?.[0]
          ?.source_index || null,
      reference_parts:
        linkedImages.find((file) => file.file_name === item.file_name)
          ?.reference_parts || 0,
    });
  }
  const selectedByFile = new Map(
    (config.selected_images || []).map((item, index) => [
      item.file_name,
      selectedImages.find((image) =>
        image.asset.startsWith(`selected-${String(index + 1).padStart(2, "0")}`)
      )?.title || item.title,
    ])
  );
  const topReusedImages = linkedImages.slice(0, 20).map((file) => ({
    display_title:
      selectedByFile.get(file.file_name) ||
      "图片",
    selected_for_report: selectedByFile.has(file.file_name),
    reference_parts: file.reference_parts,
    first_time: file.first_time,
    last_time: file.last_time,
  }));

  const linkedAudio = [];
  let linkedAudioParts = 0;
  if (audioDir) {
    for (const [stem, refs] of audioRefsByStem.entries()) {
      const fileName = audioNames.get(stem);
      if (!fileName) continue;
      linkedAudio.push({
        stem,
        file_name: fileName,
        bytes: fs.statSync(path.join(audioDir, fileName)).size,
        reference_parts: refs.length,
        declared_seconds: refs.reduce(
          (sum, ref) => sum + ref.duration_seconds,
          0
        ),
      });
      linkedAudioParts += refs.length;
    }
  }

  const audio = {};
  for (const side of ["self", "other", "unknown"]) {
    const stats = sideStats[side];
    audio[side] = {
      parts: stats.voice_parts,
      declared_seconds: stats.voice_seconds,
      average_seconds:
        stats.voice_parts > 0
          ? Number((stats.voice_seconds / stats.voice_parts).toFixed(1))
          : 0,
    };
  }
  audio.linked_parts = linkedAudioParts;

  function buildSideProfile(side) {
    const stats = sideStats[side];
    const peakHour =
      stats.message_records > 0 ? hourly[side].indexOf(Math.max(...hourly[side])) : 0;
    const lengthSummary = summarizeNumbers(stats.text_lengths);
    const topTokens = Object.entries(stats.tokens)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 10)
      .map(([token, count]) => ({ token, count }));
    const topPhrase =
      Object.entries(stats.phrases).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
      )[0]?.[0] || null;
    return {
      side,
      label: side === "self" ? labels.self : labels.other,
      message_records: stats.message_records,
      share_percent: percent(stats.message_records, dialogueRows.length),
      active_days: activeDatesBySide[side].size,
      average_per_active_day:
        activeDatesBySide[side].size > 0
          ? Number(
              (
                stats.message_records / activeDatesBySide[side].size
              ).toFixed(1)
            )
          : 0,
      first_time: stats.first_time,
      last_time: stats.last_time,
      peak_hour: peakHour,
      text_records: stats.text_records,
      text_chars: stats.text_chars,
      average_text_chars: lengthSummary.mean || 0,
      median_text_chars: lengthSummary.median || 0,
      image_parts: stats.image_parts,
      image_records: stats.image_records,
      voice_parts: stats.voice_parts,
      voice_seconds: stats.voice_seconds,
      sticker_parts: stats.sticker_parts,
      file_parts: stats.file_parts,
      video_parts: stats.video_parts,
      quote_parts: stats.quote_parts,
      primary_types: primaryTypes[side],
      content_parts: contentParts[side],
      session_starts: sessionStarts[side],
      top_tokens: topTokens,
      signature_phrase: topPhrase,
      consecutive_runs: consecutiveRuns[side],
    };
  }

  const profiles = {
    self: buildSideProfile("self"),
    other: buildSideProfile("other"),
    unknown_records: sideStats.unknown.message_records,
  };

  const dialogues = sessionsByCount.slice(0, 5).map((session, index) => ({
    id: `dialogue-${index + 1}`,
    start_time: session.start_time,
    end_time: session.end_time,
    message_count: session.message_count,
    duration_seconds: session.duration_seconds,
    self: session.self,
    other: session.other,
    messages: session.rows.slice(0, 10).map((row) => ({
      source_index: row.source_index,
      time: row.time,
      side: row.side,
      speaker:
        row.side === "self"
          ? labels.self
          : row.side === "other"
          ? labels.other
          : "记录",
      kind: row.primary_type,
      text: row.text || `[${typeLabel(row.primary_type)}]`,
    })),
  }));

  const topDay = topDays[0] || null;
  const peakHourAll = hourly.all.indexOf(Math.max(...hourly.all));
  const highlights = [
    topDay
      ? {
          label: "记录最多的一天",
          value: topDay.date,
          detail: `${topDay.total.toLocaleString("zh-CN")} 条记录`,
        }
      : null,
    {
      label: "最常出现的时段",
      value: `${String(peakHourAll).padStart(2, "0")}:00`,
      detail: `${Math.max(...hourly.all).toLocaleString("zh-CN")} 条记录`,
    },
    sessionsByCount[0]
      ? {
          label: "连续消息最多的一组",
          value: `${sessionsByCount[0].message_count} 条`,
          detail: sessionsByCount[0].start_time.slice(0, 10),
        }
      : null,
    tokens[0]
      ? {
          label: "出现最多的词",
          value: `「${tokens[0].token}」`,
          detail: `${tokens[0].count.toLocaleString("zh-CN")} 次`,
        }
      : null,
  ].filter(Boolean);

  const summary = {
    headline: config.summary_headline || `${year} 年私聊年度报告`,
    text:
      config.summary_text ||
      `${year} 年的记录从 ${firstRow.date} 到 ${lastRow.date}，共 ${yearRows.length.toLocaleString(
        "zh-CN"
      )} 条。${labels.self}发出 ${sideStats.self.message_records.toLocaleString(
        "zh-CN"
      )} 条，${labels.other}发出 ${sideStats.other.message_records.toLocaleString(
        "zh-CN"
      )} 条；记录覆盖 ${activeDates.size} 个活跃日。`,
  };

  const reportData = {
    generated_at: new Date().toISOString(),
    report_year: year,
    report_title: "私聊年度报告",
    labels,
    meta: {
      report_year: year,
      coverage_start: firstRow.time,
      coverage_end: coverageEndText,
      covered_days: coveredDays,
      partial_month: partialMonth,
    },
    overview,
    profiles,
    monthly,
    timeline,
    daily: { total: daily, by_side: dailyBySide, active_dates: [...activeDates].sort() },
    weekly,
    hourly,
    weekday,
    calendar,
    top_days: topDays,
    content: {
      type_counts: typeCounts,
      primary_types: primaryTypes,
      content_parts: contentParts,
    },
    text: {
      self: {
        records: sideStats.self.text_records,
        chars: sideStats.self.text_chars,
        summary: summarizeNumbers(sideStats.self.text_lengths),
      },
      other: {
        records: sideStats.other.text_records,
        chars: sideStats.other.text_chars,
        summary: summarizeNumbers(sideStats.other.text_lengths),
      },
    },
    sessions: {
      ...sessionStats,
      top: sessionsByCount.slice(0, 10).map((session) => ({
        start_time: session.start_time,
        end_time: session.end_time,
        message_count: session.message_count,
        duration_seconds: session.duration_seconds,
        self: session.self,
        other: session.other,
        initiator: session.initiator,
      })),
    },
    reply_intervals: replySummary,
    consecutive_runs: consecutiveRuns,
    silence_gaps: silenceGaps.slice(0, 8),
    dialogues,
    tokens,
    phrases,
    media: {
      linked_images: linkedImages.length,
      linked_image_parts: linkedImages.reduce(
        (sum, image) => sum + image.reference_parts,
        0
      ),
      linked_audio_files: linkedAudio.length,
      linked_audio_parts: linkedAudioParts,
      top_reused_images: topReusedImages,
      selected_images: selectedImages,
    },
    audio,
    highlights,
    first_message: {
      time: firstRow.time,
      side: firstRow.side,
      speaker:
        firstRow.side === "self"
          ? labels.self
          : firstRow.side === "other"
          ? labels.other
          : "记录",
      kind: firstRow.primary_type,
      text: firstRow.text || `[${typeLabel(firstRow.primary_type)}]`,
    },
    last_message: {
      time: lastRow.time,
      side: lastRow.side,
      speaker:
        lastRow.side === "self"
          ? labels.self
          : lastRow.side === "other"
          ? labels.other
          : "记录",
      kind: lastRow.primary_type,
      text: lastRow.text || `[${typeLabel(lastRow.primary_type)}]`,
    },
    summary,
  };

  return {
    rawCount: raw.length,
    reportData,
    mediaIndex: {
      generated_at: new Date().toISOString(),
      images: linkedImages,
      audio: linkedAudio,
    },
    stats: {
      invalid_time_records: invalidTimeRecords,
      allYears: normalized.reduce((map, row) => {
        bump(map, String(row.year));
        return map;
      }, {}),
    },
  };
}

module.exports = {
  analyzePrivate,
};
