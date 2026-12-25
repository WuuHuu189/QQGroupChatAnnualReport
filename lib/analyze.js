const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const STOPWORDS = new Set([
  "的","了","是","我","你","他","她","它","我们","你们","他们","这","那","这个","那个","就","都","也","还","和","与","在","有","没","没有","不","不是","吗","呢","吧","啊","呀","哈","哈哈","哈哈哈","嗯","哦","噢","诶","欸","哎","唉","哇","嘛","啦","么","个","一个","什么","怎么","为什么","可以","就是","然后","但是","因为","所以","还是","可能","感觉","觉得","知道","一下","这样","那样","真的","好像","有点","只是","已经","自己","现在","时候","今天","明天","昨天","这种","这些","那些","不会","不能","不用","不要","比较","其实","而且","不过","如果","虽然","应该","需要","有没有","是不是","能不能","会不会","行不行","一点","一样","一直","一起","直接","确实","完全","非常","特别","挺","很","太","又","再","才","只","会","能","要","想","说","讲","看","做","去","来","到","给","跟","对","把","被","让","用","从","比","像","但","并","或者","以及","及","等","等等","的话","之后","之前","以后","以前","里面","外面","上面","下面","大家","别人","东西","事情","问题","时间","地方","后来","原来","当时","刚才","马上","现在","这里","那里","这边","那边","哪儿","哪里","谁","啥","怎么办","怎么回事","好像","似乎","群","群友"
]);

const DEFAULT_BOT_NAME_PATTERNS = ["bot", "机器人", "助手", "管家"];
const DEFAULT_REPEAT_BLOCKLIST = new Set([
  "我草","卧槽","傻逼","他妈的","操你","滚","妈的","草泥马","妈的个"
]);

function bump(map, key, amount = 1) {
  map[key] = (map[key] || 0) + amount;
}

function sortedObject(object) {
  return Object.fromEntries(
    Object.entries(object).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  );
}

function percent(part, whole, digits = 1) {
  if (!whole) return 0;
  return Number(((part / whole) * 100).toFixed(digits));
}

function summarizeNumbers(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) {
    return {
      count: 0,
      sum: 0,
      mean: 0,
      median: 0,
      p25: 0,
      p75: 0,
      p90: 0,
      p95: 0,
      min: 0,
      max: 0,
    };
  }
  const sum = sorted.reduce((a, b) => a + b, 0);
  const q = (p) => sorted[Math.floor((sorted.length - 1) * p)];
  return {
    count: sorted.length,
    sum,
    mean: Number((sum / sorted.length).toFixed(2)),
    median: q(0.5),
    p25: q(0.25),
    p75: q(0.75),
    p90: q(0.9),
    p95: q(0.95),
    min: sorted[0],
    max: sorted[sorted.length - 1],
  };
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function imageInfo(buffer) {
  if (
    buffer.length >= 24 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return { format: "png", width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (
    buffer.length >= 10 &&
    ["GIF87a", "GIF89a"].includes(buffer.subarray(0, 6).toString("ascii"))
  ) {
    return { format: "gif", width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
  }
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      if ([0xd8, 0xd9].includes(marker) || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const length = buffer.readUInt16BE(offset + 2);
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 8 < buffer.length) {
        return {
          format: "jpeg",
          width: buffer.readUInt16BE(offset + 7),
          height: buffer.readUInt16BE(offset + 5),
        };
      }
      if (length < 2) break;
      offset += 2 + length;
    }
    return { format: "jpeg", width: null, height: null };
  }
  return { format: "unknown", width: null, height: null };
}

function resolveInside(baseDir, fileName) {
  if (!baseDir || !fileName) return null;
  const base = path.resolve(baseDir);
  const target = path.resolve(base, fileName);
  const prefix = base.endsWith(path.sep) ? base : `${base}${path.sep}`;
  return target.startsWith(prefix) ? target : null;
}

function normalizeTimestamp(raw) {
  if (typeof raw === "string" && /^\d{10,13}$/.test(raw.trim())) {
    raw = Number(raw.trim());
  }
  if (
    typeof raw === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(
      raw.trim()
    )
  ) {
    const date = new Date(raw.trim());
    if (!Number.isNaN(date.getTime())) {
      const pad = (n) => String(n).padStart(2, "0");
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
        date.getDate()
      )} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
        date.getSeconds()
      )}`;
    }
  }
  if (typeof raw === "string") {
    const match = raw.match(
      /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/
    );
    if (match) {
      const [, y, mo, d, h, mi, s = "0"] = match;
      return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")} ${h.padStart(
        2,
        "0"
      )}:${mi.padStart(2, "0")}:${s.padStart(2, "0")}`;
    }
    const dateOnly = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (dateOnly) {
      const [, y, mo, d] = dateOnly;
      return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")} 00:00:00`;
    }
  }
  if (typeof raw === "number") {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const date = new Date(ms);
    if (!Number.isNaN(date.getTime())) {
      const pad = (n) => String(n).padStart(2, "0");
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
        date.getDate()
      )} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    }
  }
  return null;
}

function parseTimestamp(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(text || "");
  if (!match) return null;
  const [, y, m, d, h, mi, s] = match.map(Number);
  return Date.UTC(y, m - 1, d, h, mi, s);
}

function pickField(record, fields, override) {
  const candidates = override ? [override, ...fields] : fields;
  for (const field of candidates) {
    if (record[field] !== undefined && record[field] !== null && record[field] !== "") {
      return record[field];
    }
  }
  return undefined;
}

function chooseSender(record, fieldMap = {}) {
  const idFields = [
    "sender_qq",
    "sender_id",
    "user_id",
    "uin",
    "qq",
    "from_uid",
    "member_id",
    "author_id",
    "uid",
  ];
  let idValue = pickField(record, idFields, fieldMap.sender_id);
  if (
    (idValue === undefined || idValue === null || idValue === "") &&
    record.sender &&
    typeof record.sender === "object"
  ) {
    idValue = record.sender.id ?? record.sender.uin ?? record.sender.user_id;
  }
  if (
    (idValue === undefined || idValue === null || idValue === "") &&
    record.author &&
    typeof record.author === "object"
  ) {
    idValue = record.author.id ?? record.author.uin ?? record.author.user_id;
  }
  let id =
    idValue === undefined || idValue === null || idValue === ""
      ? null
      : String(idValue).trim();
  if (
    id === null &&
    (typeof record.sender === "number" ||
      (typeof record.sender === "string" && /^\d{5,}$/.test(record.sender.trim())))
  ) {
    id = String(record.sender).trim();
  }
  const nameFields = [
    "nickname",
    "sender_name",
    "user_name",
    "name",
    "from",
    "display_name",
    "sender",
    "author",
  ];
  let nameValue;
  if (fieldMap.sender_name) {
    nameValue = record[fieldMap.sender_name];
  }
  if (typeof nameValue !== "string" || !nameValue.trim()) {
    for (const field of nameFields) {
      if (
        field === "sender" &&
        typeof record[field] === "string" &&
        /^\d{5,}$/.test(record[field].trim())
      ) {
        continue;
      }
      if (typeof record[field] === "string" && record[field].trim()) {
        nameValue = record[field];
        break;
      }
    }
  }
  if (
    (typeof nameValue !== "string" || !nameValue.trim()) &&
    record.sender &&
    typeof record.sender === "object"
  ) {
    nameValue =
      record.sender.name ??
      record.sender.nickname ??
      record.sender.display_name;
  }
  if (
    (typeof nameValue !== "string" || !nameValue.trim()) &&
    record.author &&
    typeof record.author === "object"
  ) {
    nameValue =
      record.author.name ??
      record.author.nickname ??
      record.author.display_name;
  }
  const name =
    typeof nameValue === "string" && nameValue.trim() ? nameValue.trim() : null;
  if (id !== null && id !== "0" && id !== "null" && id !== "undefined") {
    return { internalId: `id:${id}`, display: name || `用户${id}` };
  }
  if (name && /^(?:系统|系统消息|群系统消息|system)$/i.test(name)) {
    return { internalId: "system:0", display: "系统" };
  }
  if (record.direction === "发") return { internalId: "id:self", display: name || "本人" };
  if (record.direction === "收") return { internalId: "id:other", display: name || "对方" };
  if (name && name !== "0") return { internalId: `name:${name}`, display: name };
  return { internalId: "system:0", display: "系统" };
}

function normalizeType(label) {
  const value = label === null || label === undefined ? "" : String(label);
  if (value.includes("被引用的消息")) return "quote";
  if (value.includes("文本")) return "text";
  if (value.includes("图片") || value.includes("图像") || value.includes("image")) return "image";
  if (value.includes("语音") || value.includes("voice")) return "voice";
  if (value.includes("表情") || value.includes("贴纸")) return "sticker";
  if (value.includes("视频")) return "video";
  if (value.includes("文件")) return "file";
  if (value.includes("提示") || value.includes("系统")) return "hint";
  if (value.includes("红包")) return "redpacket";
  if (value.includes("通话")) return "call";
  if (value.includes("动态")) return "dynamic";
  return value || "empty";
}

function extractParts(record, fieldMap = {}) {
  const contentFields = ["contents", "content", "message", "messages", "body", "text", "msg"];
  let contents = pickField(record, contentFields, fieldMap.content);
  if (typeof contents === "string") {
    return [{ label: "[文本]", type: "text", value: contents }];
  }
  if (!Array.isArray(contents)) return [];
  const parts = [];
  for (const item of contents) {
    if (Array.isArray(item) && item.length >= 2) {
      parts.push({
        label: item[0] === null ? null : String(item[0]),
        type: normalizeType(item[0]),
        value: item[1],
      });
    } else if (typeof item === "string") {
      const appMatch = /^\[(应用消息|分享|位置|红包|视频|图片|文本)\](.*)$/s.exec(item);
      if (appMatch) {
        parts.push({
          label: `[${appMatch[1]}]`,
          type: normalizeType(appMatch[1]),
          value: appMatch[2].trim(),
        });
      } else {
        parts.push({ label: "[文本]", type: "text", value: item });
      }
    } else if (item && typeof item === "object") {
      const rawLabel = item.label || item.type || item.kind || item.content_type || "text";
      const value =
        item.value !== undefined
          ? item.value
          : item.text !== undefined
          ? item.text
          : item.content !== undefined
          ? item.content
          : "";
      parts.push({
        label: String(rawLabel),
        type: normalizeType(rawLabel),
        value,
      });
    }
  }
  return parts;
}

function textOf(parts) {
  return parts
    .filter((part) => part.type === "text" && typeof part.value === "string")
    .map((part) => part.value)
    .join("\n");
}

function extractStems(text) {
  const stems = new Set();
  for (const match of String(text || "").matchAll(/([a-f0-9]{32})(?:_0)?\.(?:png|jpe?g|gif|webp)/gi)) {
    stems.add(match[1].toLowerCase());
  }
  return [...stems];
}

function extractAudioFilename(text) {
  const match = /([a-f0-9]{32})\.([a-z0-9]+)/i.exec(String(text || ""));
  return match ? { stem: match[1].toLowerCase(), ext: match[2].toLowerCase() } : null;
}

function normalizePhrase(text) {
  return String(text || "")
    .replace(/@[^\r\n]+/gu, "")
    .replace(/[\s\u00a0\u200b]+/gu, "")
    .replace(/[。！？!?~～…]+$/gu, "")
    .slice(0, 30);
}

function isoWeek(time) {
  const date = new Date(
    Date.UTC(
      Number(time.slice(0, 4)),
      Number(time.slice(5, 7)) - 1,
      Number(time.slice(8, 10))
    )
  );
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function loadRawRecords(inputPath) {
  const payload = JSON.parse(fs.readFileSync(inputPath, "utf8").replace(/^\uFEFF/, ""));
  if (Array.isArray(payload)) return payload;
  for (const key of ["messages", "records", "data", "items", "list"]) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  throw new Error("无法识别输入 JSON：顶层应为数组，或包含 messages/records/data/items 数组。");
}

function analyze(options) {
  const year = Number(options.year || 2026);
  const raw = loadRawRecords(options.input);
  const config = options.config || {};
  const fieldMap = config.field_map || {};
  const anonymousMembers =
    options.anonymousMembers === true || config.anonymous_members === true;
  const workersCount = Math.min(8, Math.max(1, Number(config.cpu_workers || 4)));
  const outputDir = options.output;
  const reportDir = path.join(outputDir, "report");
  const mediaOutDir = path.join(reportDir, "assets", "media");
  fs.mkdirSync(path.join(outputDir, "data"), { recursive: true });
  fs.mkdirSync(mediaOutDir, { recursive: true });

  const normalized = [];
  for (let index = 0; index < raw.length; index += 1) {
    const record = raw[index];
    const time = normalizeTimestamp(
      pickField(
        record,
        ["time", "timestamp", "datetime", "date", "created_at", "sent_at"],
        fieldMap.time
      )
    );
    if (!time) continue;
    const sender = chooseSender(record, fieldMap);
    const parts = extractParts(record, fieldMap);
    normalized.push({
      source_index: index,
      time,
      ts: parseTimestamp(time),
      year: Number(time.slice(0, 4)),
      sender_id: sender.internalId,
      sender_name: sender.display,
      parts,
    });
  }
  normalized.sort((a, b) => a.ts - b.ts || a.source_index - b.source_index);
  const yearRows = normalized.filter((record) => record.year === year);
  if (!yearRows.length) {
    throw new Error(`输入数据中没有 ${year} 年记录。`);
  }

  const memberAggregate = new Map();
  for (const record of yearRows) {
    if (record.sender_id === "system:0") continue;
    if (!memberAggregate.has(record.sender_id)) {
      memberAggregate.set(record.sender_id, {
        internal_id: record.sender_id,
        message_records: 0,
        nicknames: new Set(),
      });
    }
    const member = memberAggregate.get(record.sender_id);
    member.message_records += 1;
    member.nicknames.add(record.sender_name);
  }
  const sortedMembers = [...memberAggregate.values()].sort(
    (a, b) =>
      b.message_records - a.message_records ||
      a.internal_id.localeCompare(b.internal_id)
  );
  const memberByInternal = new Map();
  sortedMembers.forEach((member, index) => {
    const publicId = `M${String(index + 1).padStart(2, "0")}`;
    member.public_id = publicId;
    member.latest_name = [...member.nicknames].at(-1) || publicId;
    memberByInternal.set(member.internal_id, member);
  });

  const explicitBots = new Set([
    ...(config.bot_internal_ids || []),
    ...(config.bot_public_ids || []),
  ]);
  const explicitHumans = new Set([
    ...(config.human_internal_ids || []),
    ...(config.human_public_ids || []),
  ]);
  const botNamePatterns = [
    ...(config.bot_name_patterns || DEFAULT_BOT_NAME_PATTERNS),
  ].map((value) => String(value).toLowerCase());

  for (const member of sortedMembers) {
    const names = [...member.nicknames].map((value) => value.toLowerCase());
    let kind = "human";
    if (explicitHumans.has(member.internal_id) || explicitHumans.has(member.public_id)) {
      kind = "human";
    } else if (
      explicitBots.has(member.internal_id) ||
      explicitBots.has(member.public_id) ||
      names.some((name) => botNamePatterns.some((pattern) => name.includes(pattern)))
    ) {
      kind = "bot";
    }
    member.member_type = kind;
    const latestName = String(member.latest_name || "")
      .replace(/[\u0000-\u001f\u007f]+/gu, " ")
      .replace(/\s+/gu, " ")
      .trim();
    const latestNameLooksLikeNumericId =
      /^\d{5,15}$/.test(latestName) &&
      member.internal_id.includes(latestName);
    member.display_name =
      config.public_display_names?.[member.public_id] ||
      config.public_display_names?.[member.internal_id] ||
      (!anonymousMembers && latestName && !latestNameLooksLikeNumericId
        ? latestName
        : `群友 ${member.public_id.slice(1)}`);
  }

  const membersInternal = sortedMembers.map((member) => ({
    public_id: member.public_id,
    internal_id: member.internal_id,
    display_name: member.display_name,
    member_type: member.member_type,
    message_records: member.message_records,
    nicknames: [...member.nicknames],
  }));
  const memberByPublic = new Map(sortedMembers.map((member) => [member.public_id, member]));

  const memberStats = new Map();
  function ensureMember(member) {
    if (!memberStats.has(member.public_id)) {
      memberStats.set(member.public_id, {
        public_id: member.public_id,
        display_name: member.display_name,
        member_type: member.member_type,
        message_records: 0,
        active_dates: new Set(),
        first_time: null,
        last_time: null,
        text_records: 0,
        text_chars: 0,
        text_lengths: [],
        image_records: 0,
        image_parts: 0,
        voice_records: 0,
        voice_parts: 0,
        sticker_parts: 0,
        file_parts: 0,
        video_parts: 0,
        quote_parts: 0,
        mention_count: 0,
        monthly: {},
        hourly: Array(24).fill(0),
        weekday: Array(7).fill(0),
        nickname_variants: new Set(),
        token_counts: {},
        phrases: {},
      });
    }
    return memberStats.get(member.public_id);
  }

  const overview = {
    raw_records: 0,
    human_records: 0,
    bot_records: 0,
    system_records: 0,
    first_time: null,
    last_time: null,
    active_days_human: 0,
    active_days_any: 0,
    covered_days: 0,
    average_total_per_day: 0,
    average_human_per_day: 0,
  };
  const monthly = {};
  const dailyHuman = {};
  const dailyAll = {};
  const weeklyHuman = {};
  const hourly = {
    human: Array(24).fill(0),
    bot: Array(24).fill(0),
    system: Array(24).fill(0),
    all: Array(24).fill(0),
  };
  const weekday = {
    human: Array(7).fill(0),
    bot: Array(7).fill(0),
    system: Array(7).fill(0),
    all: Array(7).fill(0),
  };
  const weekdayHourHuman = Array.from({ length: 7 }, () => Array(24).fill(0));
  const contentPartsAll = {};
  const contentPartsHuman = {};
  const primaryTypesHuman = {};
  const stickerCountsHuman = {};
  const imageRefsByStem = new Map();
  const audioRefsByStem = new Map();
  const imageRefStats = {
    parts_total: 0,
    parts_with_stem: 0,
    parts_stem_local: 0,
    parts_stem_missing: 0,
    parts_url_only: 0,
    parts_no_stem_no_url: 0,
  };
  const audioRefStats = {
    parts_total: 0,
    parts_with_filename: 0,
    parts_local: 0,
    parts_missing_local: 0,
    by_duration_seconds: {},
  };
  const humanTimeline = [];
  const phraseMap = new Map();

  function primaryType(parts) {
    const priority = ["text", "voice", "image", "file", "video", "call", "redpacket", "sticker", "dynamic"];
    for (const type of priority) {
      if (parts.some((part) => part.type === type)) return type;
    }
    return "system";
  }

  for (const record of yearRows) {
    const memberRaw =
      record.sender_id === "system:0" ? null : memberByInternal.get(record.sender_id);
    const kind = memberRaw ? memberRaw.member_type : "system";
    const pid = memberRaw ? memberRaw.public_id : "SYSTEM";
    const member = memberRaw ? ensureMember(memberRaw) : null;
    const month = record.time.slice(0, 7);
    const date = record.time.slice(0, 10);
    const hour = Number(record.time.slice(11, 13));
    const weekdayNumber = new Date(record.ts).getUTCDay();
    const week = isoWeek(record.time);

    overview.raw_records += 1;
    bump(overview, `${kind}_records`);
    if (!overview.first_time || record.time < overview.first_time) overview.first_time = record.time;
    if (!overview.last_time || record.time > overview.last_time) overview.last_time = record.time;
    monthly[month] = monthly[month] || {
      total: 0,
      human: 0,
      bot: 0,
      system: 0,
      human_active_dates: new Set(),
      image_records_human: 0,
      image_parts_human: 0,
      voice_parts_human: 0,
      voice_records_human: 0,
    };
    monthly[month].total += 1;
    monthly[month][kind] += 1;
    dailyAll[date] = (dailyAll[date] || 0) + 1;
    hourly[kind][hour] += 1;
    hourly.all[hour] += 1;
    weekday[kind][weekdayNumber] += 1;
    weekday.all[weekdayNumber] += 1;
    if (kind === "human") {
      dailyHuman[date] = (dailyHuman[date] || 0) + 1;
      monthly[month].human_active_dates.add(date);
      weeklyHuman[week] = (weeklyHuman[week] || 0) + 1;
      weekdayHourHuman[weekdayNumber][hour] += 1;
      humanTimeline.push({
        ...record,
        pid,
        text: textOf(record.parts),
        date,
        month,
        hour,
        weekday: weekdayNumber,
      });
    }

    if (member) {
      member.message_records += 1;
      member.active_dates.add(date);
      if (!member.first_time || record.time < member.first_time) member.first_time = record.time;
      if (!member.last_time || record.time > member.last_time) member.last_time = record.time;
      bump(member.monthly, month);
      member.hourly[hour] += 1;
      member.weekday[weekdayNumber] += 1;
      member.nickname_variants.add(record.sender_name);
    }

    let hasImage = false;
    let hasVoice = false;
    for (const part of record.parts) {
      bump(contentPartsAll, part.type);
      if (kind === "human") bump(contentPartsHuman, part.type);
      if (part.type === "image") {
        imageRefStats.parts_total += 1;
        if (member) member.image_parts += 1;
        if (kind === "human") {
          hasImage = true;
          monthly[month].image_parts_human += 1;
        }
        const value = String(part.value || "");
        const stems = extractStems(value);
        if (stems.length) {
          imageRefStats.parts_with_stem += 1;
          for (const stem of stems) {
            if (!imageRefsByStem.has(stem)) imageRefsByStem.set(stem, []);
            imageRefsByStem.get(stem).push({
              source_index: record.source_index,
              time: record.time,
              public_id: pid,
              member_type: kind,
            });
          }
        } else if (/https?:\/\//i.test(value)) {
          imageRefStats.parts_url_only += 1;
        } else {
          imageRefStats.parts_no_stem_no_url += 1;
        }
      }
      if (part.type === "voice") {
        audioRefStats.parts_total += 1;
        if (member) member.voice_parts += 1;
        if (kind === "human") {
          hasVoice = true;
          monthly[month].voice_parts_human += 1;
        }
        const value = String(part.value || "");
        const match = /^(\d+)\s*(?:″|"|秒)/.exec(value.trim());
        const duration = match ? Number(match[1]) : 0;
        bump(audioRefStats.by_duration_seconds, String(duration));
        const filename = extractAudioFilename(value);
        if (filename) {
          audioRefStats.parts_with_filename += 1;
          if (!audioRefsByStem.has(filename.stem)) audioRefsByStem.set(filename.stem, []);
          audioRefsByStem.get(filename.stem).push({
            source_index: record.source_index,
            time: record.time,
            public_id: pid,
            member_type: kind,
            duration_seconds: duration,
            extension: filename.ext,
          });
        }
      }
      if (part.type === "sticker" && member) {
        member.sticker_parts += 1;
        if (kind === "human" && typeof part.value === "string") {
          bump(stickerCountsHuman, part.value);
        }
      }
      if (part.type === "file" && member) member.file_parts += 1;
      if (part.type === "video" && member) member.video_parts += 1;
      if (part.type === "quote" && member) member.quote_parts += 1;
      if (part.type === "text" && member && typeof part.value === "string") {
        member.mention_count += (part.value.match(/@/g) || []).length;
      }
    }
    if (hasImage) {
      if (member) member.image_records += 1;
      monthly[month].image_records_human += 1;
    }
    if (hasVoice) {
      if (member) member.voice_records += 1;
      monthly[month].voice_records_human += 1;
    }
    const pType = primaryType(record.parts);
    if (kind === "human") bump(primaryTypesHuman, pType);

    const text = textOf(record.parts);
    if (text && member) {
      const length = Array.from(text.replace(/\s/gu, "")).length;
      member.text_records += 1;
      member.text_chars += length;
      member.text_lengths.push(length);
      const phrase = normalizePhrase(text);
      if (
        phrase.length >= 2 &&
        phrase.length <= 24 &&
        !/^[\p{P}\p{S}\s]+$/u.test(phrase)
      ) {
        bump(member.phrases, phrase);
        const key = `${date}|${phrase}`;
        if (!phraseMap.has(key)) {
          phraseMap.set(key, {
            phrase,
            date,
            messages: [],
          });
        }
        phraseMap.get(key).messages.push({
          source_index: record.source_index,
          time: record.time,
          ts: record.ts,
          pid,
          speaker: member.display_name,
          text,
        });
      }
    }
  }

  const activeDatesHuman = Object.keys(dailyHuman).sort();
  const activeDatesAny = Object.keys(dailyAll).sort();
  overview.active_days_human = activeDatesHuman.length;
  overview.active_days_any = activeDatesAny.length;
  const coverageStart = parseTimestamp(`${overview.first_time.slice(0, 10)} 00:00:00`);
  const normalizedCoverageEnd =
    normalizeTimestamp(config.coverage_end) || overview.last_time;
  const coverageEnd =
    parseTimestamp(`${normalizedCoverageEnd.slice(0, 10)} 00:00:00`) ||
    coverageStart;
  overview.covered_days = Math.max(1, Math.floor((coverageEnd - coverageStart) / 86400000) + 1);
  overview.average_total_per_day = Number(
    (overview.raw_records / overview.covered_days).toFixed(1)
  );
  overview.average_human_per_day = Number(
    (overview.human_records / overview.covered_days).toFixed(1)
  );
  overview.human_share_of_nonzero_percent = percent(
    overview.human_records,
    overview.human_records + overview.bot_records
  );
  overview.bot_share_of_nonzero_percent = percent(
    overview.bot_records,
    overview.human_records + overview.bot_records
  );

  const humanMembers = [...memberStats.values()]
    .filter((member) => member.member_type === "human")
    .sort((a, b) => b.message_records - a.message_records);
  const botMembers = [...memberStats.values()]
    .filter((member) => member.member_type === "bot")
    .sort((a, b) => b.message_records - a.message_records);
  const humanTotal = humanMembers.reduce((sum, member) => sum + member.message_records, 0);

  // Media index: exact 32-hex filename association only.
  const mediaDir = options.mediaDir && fs.existsSync(options.mediaDir) ? options.mediaDir : null;
  const audioDir = options.audioDir && fs.existsSync(options.audioDir) ? options.audioDir : null;
  const mediaNamesByStem = new Map();
  if (mediaDir) {
    for (const entry of fs.readdirSync(mediaDir, { withFileTypes: true })) {
      if (entry.isFile()) mediaNamesByStem.set(path.parse(entry.name).name.toLowerCase(), entry.name);
    }
  }
  const audioNamesByStem = new Map();
  if (audioDir) {
    for (const entry of fs.readdirSync(audioDir, { withFileTypes: true })) {
      if (entry.isFile()) audioNamesByStem.set(path.parse(entry.name).name.toLowerCase(), entry.name);
    }
  }

  const linkedImageFiles = [];
  for (const [stem, refs] of imageRefsByStem.entries()) {
    if (mediaNamesByStem.has(stem)) {
      imageRefStats.parts_stem_local += refs.length;
    } else {
      imageRefStats.parts_stem_missing += refs.length;
    }
  }
  if (mediaDir) {
    for (const [stem, refs] of imageRefsByStem.entries()) {
      const fileName = mediaNamesByStem.get(stem);
      if (!fileName) continue;
      const fullPath = path.join(mediaDir, fileName);
      const buffer = fs.readFileSync(fullPath);
      const info = imageInfo(buffer);
      linkedImageFiles.push({
        stem,
        file_name: fileName,
        bytes: buffer.length,
        sha256: sha256(buffer),
        actual_format: info.format,
        width: info.width,
        height: info.height,
        references: refs,
        human_reference_parts: refs.filter((ref) => ref.member_type === "human").length,
        distinct_human_members: new Set(
          refs.filter((ref) => ref.member_type === "human").map((ref) => ref.public_id)
        ).size,
        first_time: refs.reduce((min, ref) => (!min || ref.time < min ? ref.time : min), null),
        last_time: refs.reduce((max, ref) => (!max || ref.time > max ? ref.time : max), null),
      });
    }
  }
  linkedImageFiles.sort(
    (a, b) =>
      b.human_reference_parts - a.human_reference_parts ||
      b.references.length - a.references.length
  );
  const shaGroups = {};
  for (const file of linkedImageFiles) bump(shaGroups, file.sha256);
  const imageFileStats = {
    group_linked_file_count: linkedImageFiles.length,
    group_linked_bytes: linkedImageFiles.reduce((sum, file) => sum + file.bytes, 0),
    unique_sha256: Object.keys(shaGroups).length,
    exact_duplicate_extra_files:
      linkedImageFiles.length - Object.keys(shaGroups).length,
    exact_duplicate_groups: Object.entries(shaGroups)
      .filter(([, count]) => count > 1)
      .map(([hash]) => ({
        sha256: hash,
        files: linkedImageFiles.filter((file) => file.sha256 === hash).map((file) => file.file_name),
      })),
    formats_by_magic: linkedImageFiles.reduce((map, file) => {
      bump(map, file.actual_format);
      return map;
    }, {}),
    unknown_or_unreadable: linkedImageFiles.filter(
      (file) => file.actual_format === "unknown" || !file.width || !file.height
    ).length,
  };

  const linkedAudioFiles = [];
  for (const [stem, refs] of audioRefsByStem.entries()) {
    const fileName = audioNamesByStem.get(stem);
    if (!fileName) {
      audioRefStats.parts_missing_local += refs.length;
      continue;
    }
    audioRefStats.parts_local += refs.length;
    linkedAudioFiles.push({
      stem,
      file_name: fileName,
      bytes: fs.statSync(path.join(audioDir, fileName)).size,
      group_reference_parts: refs.length,
      group_total_declared_seconds: refs.reduce(
        (sum, ref) => sum + ref.duration_seconds,
        0
      ),
      references: refs,
    });
  }
  linkedAudioFiles.sort((a, b) => b.group_reference_parts - a.group_reference_parts);

  // Lexical analysis
  const segmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });
  const tokenCounts = {};
  const tokenMembers = {};
  const tokenMonths = {};
  for (const entry of humanTimeline) {
    if (!entry.text) continue;
    const cleaned = entry.text.replace(/@[^\r\n]+/gu, " ");
    for (const segment of segmenter.segment(cleaned)) {
      if (!segment.isWordLike) continue;
      const token = segment.segment
        .trim()
        .toLowerCase()
        .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
      if (!token || STOPWORDS.has(token)) continue;
      if (/^\d+$/.test(token)) continue;
      if (token.length === 1 && !/[\u3400-\u9fff]/u.test(token)) continue;
      if (token.length > 18) continue;
      bump(tokenCounts, token);
      if (!tokenMembers[token]) tokenMembers[token] = new Set();
      tokenMembers[token].add(entry.pid);
      tokenMonths[token] = tokenMonths[token] || {};
      bump(tokenMonths[token], entry.month);
      const member = memberStats.get(entry.pid);
      if (member) bump(member.token_counts, token);
    }
  }
  const topTokens = Object.entries(tokenCounts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 200)
    .map(([token, count]) => ({
      token,
      count,
      distinct_members: tokenMembers[token].size,
    }));

  // Exact short phrases and repeat events
  const globalPhraseCounts = new Map();
  const phraseRowsByDate = new Map();
  for (const [key, group] of phraseMap.entries()) {
    bumpDate: {
      // named block is only for readability; no control flow
    }
    const [date, phrase] = key.split("|");
    if (!globalPhraseCounts.has(phrase)) globalPhraseCounts.set(phrase, []);
    globalPhraseCounts.get(phrase).push(...group.messages);
    if (!phraseRowsByDate.has(key)) phraseRowsByDate.set(key, []);
    phraseRowsByDate.get(key).push(...group.messages);
  }
  const blocked = new Set([
    ...DEFAULT_REPEAT_BLOCKLIST,
    ...(config.blocked_phrases || []).map((phrase) => normalizePhrase(phrase)),
  ]);
  const hotPhrases = [...globalPhraseCounts.entries()]
    .map(([phrase, messages]) => ({
      phrase,
      messages,
      count: messages.length,
      distinct_members: new Set(messages.map((item) => item.pid)).size,
      first_time: messages.reduce((min, item) => (!min || item.time < min ? item.time : min), null),
      last_time: messages.reduce((max, item) => (!max || item.time > max ? item.time : max), null),
    }))
    .filter(
      (item) =>
        item.count >= 3 &&
        !item.phrase.startsWith("/") &&
        !blocked.has(item.phrase) &&
        !/^[0-9\p{P}\p{S}]+$/u.test(item.phrase)
    )
    .sort(
      (a, b) =>
        b.distinct_members - a.distinct_members ||
        b.count - a.count ||
        a.phrase.localeCompare(b.phrase)
    )
    .slice(0, 12)
    .map((item) => ({
      phrase: item.phrase,
      count: item.count,
      distinct_members: item.distinct_members,
      first_time: item.first_time,
      last_time: item.last_time,
      example: {
        source_index: item.messages[0].source_index,
        time: item.messages[0].time,
        speaker: item.messages[0].speaker,
        text: item.messages[0].text,
      },
    }));

  const repeatEvents = [];
  for (const key of phraseRowsByDate.keys()) {
    const [date, phrase] = key.split("|");
    if (blocked.has(phrase) || phrase.startsWith("/")) continue;
    const messages = phraseRowsByDate
      .get(key)
      .sort((a, b) => a.ts - b.ts || a.source_index - b.source_index);
    if (new Set(messages.map((item) => item.pid)).size < 3) continue;
    let segment = [];
    const finalize = () => {
      const distinct = new Set(segment.map((item) => item.pid));
      if (segment.length >= 3 && distinct.size >= 3) {
        repeatEvents.push({
          phrase,
          date,
          start_time: segment[0].time,
          end_time: segment[segment.length - 1].time,
          duration_seconds: Math.round(
            (segment[segment.length - 1].ts - segment[0].ts) / 1000
          ),
          message_count: segment.length,
          distinct_members: distinct.size,
          members: [...distinct],
          messages: segment.slice(0, 8),
        });
      }
    };
    for (const message of messages) {
      if (!segment.length || message.ts - segment[0].ts <= 10 * 60 * 1000) {
        segment.push(message);
      } else {
        finalize();
        segment = [message];
      }
    }
    finalize();
  }
  repeatEvents.sort(
    (a, b) =>
      b.distinct_members - a.distinct_members ||
      b.message_count - a.message_count ||
      a.start_time.localeCompare(b.start_time)
  );

  // Commands
  const commands = {};
  const commandMembers = {};
  for (const entry of humanTimeline) {
    if (!entry.text) continue;
    const cleaned = entry.text.replace(/@[^\r\n]+/gu, " ");
    for (const match of cleaned.matchAll(/\/([a-zA-Z_\u4e00-\u9fff][a-zA-Z0-9_\u4e00-\u9fff]*)/gu)) {
      const command = `/${match[1].toLowerCase()}`;
      bump(commands, command);
      if (!commandMembers[command]) commandMembers[command] = new Set();
      commandMembers[command].add(entry.pid);
    }
  }
  const hotCommands = Object.entries(commands)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([command, occurrences]) => ({
      command,
      occurrences,
      distinct_members: commandMembers[command].size,
      friendly_name: command.slice(1),
    }));

  // Topics: user config or auto keywords
  let topicDefinitions = config.topics;
  if (!topicDefinitions || !Object.keys(topicDefinitions).length) {
    const autoTokens = topTokens
      .filter((item) => item.token.length >= 2 || /[\u3400-\u9fff]/u.test(item.token))
      .slice(0, 6);
    topicDefinitions = Object.fromEntries(
      autoTokens.map((item) => [`关键词「${item.token}」`, [item.token]])
    );
  }
  const topicItems = [];
  for (const [topic, keywords] of Object.entries(topicDefinitions)) {
    const item = {
      topic,
      records: 0,
      by_member: {},
      by_month: {},
      top_keywords: [],
    };
    const keywordCounts = {};
    for (const entry of humanTimeline) {
      if (!entry.text) continue;
      const lower = entry.text.toLowerCase();
      const hits = keywords.filter((keyword) => lower.includes(String(keyword).toLowerCase()));
      if (!hits.length) continue;
      item.records += 1;
      bump(item.by_member, entry.pid);
      bump(item.by_month, entry.month);
      for (const hit of hits) bump(keywordCounts, hit);
    }
    item.share_of_human_text_records_percent = percent(
      item.records,
      humanTimeline.filter((entry) => entry.text).length
    );
    item.by_member = Object.entries(item.by_member)
      .map(([public_id, records]) => ({
        public_id,
        display_name: memberByPublic.get(public_id)?.display_name || public_id,
        records,
      }))
      .sort((a, b) => b.records - a.records);
    item.top_keywords = Object.entries(keywordCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([keyword, records]) => ({ keyword, records }));
    topicItems.push(item);
  }
  topicItems.sort((a, b) => b.records - a.records);

  // Member summaries and generated profiles
  const sessionStarterCounts = {};
  const dailyStarterCounts = {};
  let previousHuman = null;
  const startedDays = new Set();
  for (const entry of humanTimeline) {
    if (!startedDays.has(entry.date)) {
      startedDays.add(entry.date);
      bump(dailyStarterCounts, entry.pid);
    }
    if (!previousHuman || (entry.ts - previousHuman.ts) / 1000 > 3600) {
      bump(sessionStarterCounts, entry.pid);
    }
    previousHuman = entry;
  }
  const repeatCountsByMember = {};
  for (const event of repeatEvents) {
    for (const pid of event.members) bump(repeatCountsByMember, pid);
  }
  const imageTopIds = new Set(
    [...memberStats.values()]
      .sort((a, b) => b.image_parts - a.image_parts)
      .slice(0, 3)
      .map((member) => member.public_id)
  );
  const stickerTopIds = new Set(
    [...memberStats.values()]
      .sort((a, b) => b.sticker_parts - a.sticker_parts)
      .slice(0, 3)
      .map((member) => member.public_id)
  );
  const voiceTopIds = new Set(
    [...memberStats.values()]
      .sort((a, b) => b.voice_parts - a.voice_parts)
      .filter((member) => member.voice_parts > 0)
      .slice(0, 3)
      .map((member) => member.public_id)
  );

  const generatedProfiles = humanMembers.map((member) => {
    const peakHour = member.hourly.indexOf(Math.max(...member.hourly));
    const signature = Object.entries(member.phrases)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || null;
    let title = "群内活跃成员";
    if (imageTopIds.has(member.public_id)) title = "图片分享担当";
    else if (stickerTopIds.has(member.public_id)) title = "表情包供应员";
    else if (voiceTopIds.has(member.public_id)) title = "语音出场选手";
    else if (member.message_records === humanMembers[0].message_records) title = "群聊常驻发言员";
    const summary = `全年发言 ${member.message_records.toLocaleString(
      "zh-CN"
    )} 条，活跃 ${member.active_dates.size} 天，最常在 ${peakHour} 点出现`;
    return {
      public_id: member.public_id,
      display_name: member.display_name,
      title: config.member_profiles?.[member.public_id]?.title || title,
      summary: config.member_profiles?.[member.public_id]?.summary || summary,
      signature_phrase:
        config.member_profiles?.[member.public_id]?.signature_phrase ?? signature,
      message_records: member.message_records,
      share_of_human_messages_percent: percent(member.message_records, humanTotal),
      active_days: member.active_dates.size,
      peak_hour: peakHour,
      image_parts: member.image_parts,
      sticker_parts: member.sticker_parts,
      voice_parts: member.voice_parts,
      text_chars: member.text_chars,
      nickname_variants: member.nickname_variants.size,
      sessions_started: sessionStarterCounts[member.public_id] || 0,
      days_started: dailyStarterCounts[member.public_id] || 0,
      repeat_events_joined: repeatCountsByMember[member.public_id] || 0,
      top_tokens: Object.entries(member.token_counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([token, count]) => ({ token, count })),
    };
  });
  const configuredProfileMin = Number(config.profile_min_messages);
  const profileMin = Number.isFinite(configuredProfileMin)
    ? Math.max(0, configuredProfileMin)
    : 10;
  const memberProfiles = generatedProfiles.filter(
    (member) => member.message_records >= profileMin
  );
  const lowSampleHumans = generatedProfiles
    .filter((member) => member.message_records < profileMin)
    .map((member) => ({
      public_id: member.public_id,
      display_name: member.display_name,
      message_records: member.message_records,
      active_days: member.active_days,
    }));

  const generatedBotMembers = botMembers.map((member) => ({
    public_id: member.public_id,
    display_name: member.display_name,
    role: config.bot_roles?.[member.public_id] || "机器人 / 服务账号",
    message_records: member.message_records,
    share_of_all_nonzero_messages_percent: percent(
      member.message_records,
      overview.human_records + overview.bot_records
    ),
    image_parts: member.image_parts,
    voice_parts: member.voice_parts,
    active_days: member.active_dates.size,
  }));

  // Selected images from config, safe-by-default.
  const selectedImages = [];
  for (let i = 0; i < (config.selected_images || []).length; i += 1) {
    const item = config.selected_images[i];
    if (!mediaDir || !item.file_name) continue;
    const sourcePath = resolveInside(mediaDir, item.file_name);
    if (!sourcePath) continue;
    if (!fs.existsSync(sourcePath)) continue;
    const buffer = fs.readFileSync(sourcePath);
    const info = imageInfo(buffer);
    const formatExtension = {
      jpeg: ".jpg",
      png: ".png",
      gif: ".gif",
    }[info.format];
    const sourceExtension = path.extname(item.file_name).toLowerCase();
    const ext =
      formatExtension ||
      (/^\.[a-z0-9]{2,5}$/.test(sourceExtension) ? sourceExtension : ".bin");
    const targetName = `selected-${String(i + 1).padStart(2, "0")}${ext}`;
    const targetPath = path.join(mediaOutDir, targetName);
    fs.copyFileSync(sourcePath, targetPath);
    selectedImages.push({
      asset: targetName,
      path: `assets/media/${targetName}`,
      title: item.title || `年度图片 ${i + 1}`,
      caption: item.caption || "",
      category: item.category || "精选图片",
      width: info.width,
      height: info.height,
      source_index:
        imageRefsByStem.get(path.parse(item.file_name).name.toLowerCase())?.[0]
          ?.source_index || null,
      human_reference_parts: linkedImageFiles.find(
        (file) => file.file_name === item.file_name
      )?.human_reference_parts || 0,
    });
  }

  const selectedByFile = new Map(
    (config.selected_images || []).map((item, index) => [
      item.file_name,
      selectedImages.find((image) => image.asset.startsWith(`selected-${String(index + 1).padStart(2, "0")}`))?.title ||
        item.title,
    ])
  );
  const topReusedImages = linkedImageFiles
    .filter((file) => file.human_reference_parts > 0)
    .slice(0, 20)
    .map((file) => ({
      display_title: selectedByFile.get(file.file_name) || "群聊图片",
      selected_for_report: selectedByFile.has(file.file_name),
      human_reference_parts: file.human_reference_parts,
      distinct_human_members: file.distinct_human_members,
      first_time: file.first_time,
      last_time: file.last_time,
    }));

  const selectedSourceFiles = new Set((config.selected_images || []).map((item) => item.file_name));
  const sampleCategories = {
    category_names: config.image_category_names || { U: "未分类" },
    strata: config.image_sample_strata || [
      { name: "top_human_reuse", label: "高频复用图片", total: 0, counts: {} },
      { name: "random_hash_sample", label: "普通图片抽样", total: 0, counts: {} },
    ],
  };

  // Audio statistics by sender
  const audioHuman = {
    parts: 0,
    declared_seconds: 0,
    durations: [],
    duration_buckets: {},
    by_member_map: {},
  };
  const audioBot = {
    parts: 0,
    declared_seconds: 0,
    durations: [],
    duration_buckets: {},
    by_member_map: {},
  };
  for (const record of yearRows) {
    const memberRaw =
      record.sender_id === "system:0" ? null : memberByInternal.get(record.sender_id);
    const kind = memberRaw ? memberRaw.member_type : "system";
    if (kind !== "human" && kind !== "bot") continue;
    const bucket = kind === "human" ? audioHuman : audioBot;
    for (const part of record.parts) {
      if (part.type !== "voice") continue;
      const match = /^(\d+)\s*(?:″|"|秒)/.exec(String(part.value || "").trim());
      const duration = match ? Number(match[1]) : 0;
      bucket.parts += 1;
      bucket.declared_seconds += duration;
      if (duration > 0) bucket.durations.push(duration);
      bump(bucket.duration_buckets, String(duration));
      const pid = memberRaw.public_id;
      bucket.by_member_map[pid] = bucket.by_member_map[pid] || {
        public_id: pid,
        display_name: memberRaw.display_name,
        parts: 0,
        declared_seconds: 0,
        durations: [],
      };
      bucket.by_member_map[pid].parts += 1;
      bucket.by_member_map[pid].declared_seconds += duration;
      if (duration > 0) bucket.by_member_map[pid].durations.push(duration);
    }
  }
  const toAudioObject = (bucket) => ({
    parts: bucket.parts,
    declared_seconds: bucket.declared_seconds,
    duration_summary_seconds: summarizeNumbers(bucket.durations),
    duration_buckets: bucket.duration_buckets,
    local_linked_parts: linkedAudioFiles.reduce(
      (sum, file) =>
        sum + file.references.filter((ref) => ref.member_type === (bucket === audioHuman ? "human" : "bot")).length,
      0
    ),
    by_member: Object.values(bucket.by_member_map)
      .map((member) => ({
        public_id: member.public_id,
        display_name: member.display_name,
        parts: member.parts,
        declared_seconds: member.declared_seconds,
        duration_summary_seconds: summarizeNumbers(member.durations),
      }))
      .sort(
        (a, b) => b.parts - a.parts || b.declared_seconds - a.declared_seconds
      ),
  });

  // Auto moments from repeat events unless config overrides
  const generatedMoments = repeatEvents.slice(0, 5).map((event, index) => ({
    id: `auto-moment-${index + 1}`,
    title: `「${event.phrase}」接力`,
    date: event.date,
    badge: `${event.distinct_members} 人 · ${event.message_count} 条`,
    note: "几个人在同一段时间里接起同一句话，现场一下热闹起来。",
    messages: event.messages.map((message) => ({
      source_index: message.source_index,
      time: message.time,
      speaker: message.speaker,
      kind: "text",
      text: message.text || event.phrase,
    })),
  }));
  const normalizedBySource = new Map(
    normalized.map((record) => [record.source_index, record])
  );
  const moments = config.moments?.length
    ? config.moments.map((moment, momentIndex) => {
        if (!moment || !Array.isArray(moment.messages)) {
          throw new Error(`配置 moments[${momentIndex}] 缺少 messages 数组。`);
        }
        const resolvedMessages = moment.messages.map((message, messageIndex) => {
          const sourceIndex = Number(message?.source_index);
          if (!Number.isInteger(sourceIndex)) {
            throw new Error(
              `配置 moments[${momentIndex}].messages[${messageIndex}] 缺少整数 source_index。`
            );
          }
          const source = normalizedBySource.get(sourceIndex);
          if (!source || source.year !== year) {
            throw new Error(
              `配置 moments[${momentIndex}].messages[${messageIndex}].source_index=${sourceIndex} 不在 ${year} 年原始记录中。`
            );
          }
          const actualText = textOf(source.parts);
          if (
            typeof message.text === "string" &&
            message.text !== actualText
          ) {
            throw new Error(
              `配置 moments[${momentIndex}].messages[${messageIndex}].text 与原始记录 #${sourceIndex} 不一致。`
            );
          }
          const author =
            source.sender_id === "system:0"
              ? null
              : memberByInternal.get(source.sender_id);
          return {
            source_index: sourceIndex,
            time: source.time,
            speaker: author?.display_name || "系统",
            kind: message.kind || "text",
            text: actualText,
            ...(message.sticker ? { sticker: String(message.sticker) } : {}),
          };
        });
        return {
          id: moment.id || `configured-moment-${momentIndex + 1}`,
          title: moment.title || "群聊片段",
          date: moment.date || resolvedMessages[0]?.time.slice(0, 10) || "",
          badge: moment.badge || `${resolvedMessages.length} 条记录`,
          note: moment.note || "",
          messages: resolvedMessages,
        };
      })
    : generatedMoments;

  const lastMonthNumber = Number(overview.last_time.slice(5, 7));
  const monthKeys = Array.from(
    { length: lastMonthNumber },
    (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`
  );
  const monthlyOutput = {};
  for (const month of monthKeys) {
    const value = monthly[month] || {
      total: 0,
      human: 0,
      bot: 0,
      system: 0,
      human_active_dates: new Set(),
      image_records_human: 0,
      image_parts_human: 0,
      voice_parts_human: 0,
      voice_records_human: 0,
    };
    const humanDays = value.human_active_dates.size;
    const topTopics = topicItems
      .map((topic) => ({ topic: topic.topic, records: topic.by_month[month] || 0 }))
      .filter((item) => item.records > 0)
      .sort((a, b) => b.records - a.records)
      .slice(0, 4);
    monthlyOutput[month] = {
      total: value.total,
      human: value.human,
      bot: value.bot,
      system: value.system,
      human_active_days: humanDays,
      human_average_per_covered_day: Number((value.human / Math.max(1, humanDays)).toFixed(1)),
      human_image_records: value.image_records_human,
      human_image_parts: value.image_parts_human,
      human_voice_parts: value.voice_parts_human,
      top_topics: topTopics,
    };
  }
  const topHumanDays = Object.entries(dailyHuman)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([date, human_messages]) => ({
      date,
      human_messages,
      all_records: dailyAll[date] || 0,
    }));
  const lastMonth = overview.last_time.slice(0, 7);
  const partialMonth =
    Number(overview.last_time.slice(8, 10)) <
    new Date(Date.UTC(year, Number(lastMonth.slice(5, 7)), 0)).getUTCDate()
      ? lastMonth
      : null;
  const timeline = monthKeys.map((month) => {
    const item = monthlyOutput[month];
    const day = topHumanDays.find((entry) => entry.date.startsWith(month));
    const topicText = item.top_topics
      .slice(0, 2)
      .map((topic) => `${topic.topic}（${topic.records}）`)
      .join("、");
    return {
      month: month.slice(5),
      month_key: month,
      message_count: item.total,
      title: topicText || "这个月的群聊",
      story: `这个月一共留下 ${item.total.toLocaleString("zh-CN")} 条记录，群友发送 ${item.human.toLocaleString(
        "zh-CN"
      )} 条。${day ? `最热闹的一天是 ${day.date.slice(5)}，群友发了 ${day.human_messages.toLocaleString("zh-CN")} 条。` : ""}`,
      total: item.total,
      human: item.human,
      bot: item.bot,
      system: item.system,
      human_active_days: item.human_active_days,
      human_average_per_covered_day: item.human_average_per_covered_day,
      human_image_records: item.human_image_records,
      human_image_parts: item.human_image_parts,
      human_voice_parts: item.human_voice_parts,
      top_topics: item.top_topics,
      is_partial: month === partialMonth,
      note:
        `这个月共有 ${item.total.toLocaleString("zh-CN")} 条记录，群友发出 ${item.human.toLocaleString(
          "zh-CN"
        )} 条。` +
        (day
          ? `最活跃的一天是 ${day.date.slice(5)}，群友消息 ${day.human_messages.toLocaleString("zh-CN")} 条。`
          : ""),
    };
  });

  const calendar = {};
  for (let monthIndex = 0; monthIndex < 12; monthIndex += 1) {
    const month = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const maxDay =
      month === overview.last_time.slice(0, 7)
        ? Number(overview.last_time.slice(8, 10))
        : daysInMonth;
    const days = [];
    for (let day = 1; day <= maxDay; day += 1) {
      const date = `${month}-${String(day).padStart(2, "0")}`;
      days.push({
        date,
        day,
        weekday: new Date(Date.UTC(year, monthIndex, day)).getUTCDay(),
        human_messages: dailyHuman[date] || 0,
        all_records: dailyAll[date] || 0,
      });
    }
    calendar[month] = {
      first_weekday: new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(),
      days,
    };
  }

  const humanPeakHour = hourly.human.indexOf(Math.max(...hourly.human));
  const humanPeakCount = Math.max(...hourly.human);
  const peakPeriod =
    humanPeakHour < 6
      ? "凌晨"
      : humanPeakHour < 12
      ? "上午"
      : humanPeakHour < 18
      ? "下午"
      : "晚上";
  const annualKeywords =
    config.annual_keywords?.length
      ? config.annual_keywords
      : [
      {
        keyword: hotPhrases[0] ? `「${hotPhrases[0].phrase}」` : "群聊日常",
        explanation: hotPhrases[0]
          ? `这个短句被 ${hotPhrases[0].distinct_members} 位群友使用，共出现 ${hotPhrases[0].count} 次。`
          : "群聊里反复出现的问候、分享和接话，组成了这一年的日常。",
        evidence: `年度共 ${overview.human_records.toLocaleString("zh-CN")} 条群友消息。`,
      },
      {
        keyword: "图片与表情",
        explanation: "图片和表情包是文字之外的第二语言。",
        evidence: `群友发出 ${(contentPartsHuman.image || 0).toLocaleString(
          "zh-CN"
        )} 个图片内容块、${(contentPartsHuman.sticker || 0).toLocaleString("zh-CN")} 个表情内容块。`,
      },
      {
        keyword: humanPeakCount > 0 ? `${peakPeriod}最热闹` : "群聊日常",
        explanation:
          humanPeakCount > 0
            ? `一年里，群聊在 ${String(humanPeakHour).padStart(
                2,
                "0"
              )} 点前后最热闹。`
            : "这一年没有群友发言，群聊安静地停在记录里。",
        evidence:
          humanPeakCount > 0
            ? `这个时段共有 ${humanPeakCount.toLocaleString(
                "zh-CN"
              )} 条群友消息。`
            : "没有可统计的群友时段。",
      },
        ];

  const reportYear = year;
  const groupName =
    config.group_name ||
    path
      .basename(options.input, path.extname(options.input))
      .replace(/-\d{5,}$/, "")
      .replace(/[_]+/g, " ");
  const themeSentence =
    config.theme_sentence ||
    `${reportYear} 年，群里留下了 ${overview.raw_records.toLocaleString(
      "zh-CN"
    )} 条记录；图片、表情、语音和每一句接话，都在这里。`;
  const memberSentence =
    humanMembers.length > 0
      ? `${humanMembers.length} 位群友在不同时间出现`
      : "这一年没有群友发言记录";
  const botSentence =
    botMembers.length > 0
      ? `，另外还有 ${botMembers.length} 个机器人或服务账号`
      : "";

  const reportData = {
    generated_at: new Date().toISOString(),
    report_year: reportYear,
    group_name: groupName,
    theme_sentence: themeSentence,
    meta: {
      report_year: reportYear,
      group_name: groupName,
      partial_month: partialMonth,
      coverage_start: overview.first_time,
      coverage_end: normalizedCoverageEnd,
      covered_days: overview.covered_days,
    },
    metadata: {
      report_year: reportYear,
      group_name: groupName,
      partial_month: partialMonth,
      coverage_start: overview.first_time,
      coverage_end: normalizedCoverageEnd,
      covered_days: overview.covered_days,
    },
    overview_2026: {
      raw_records_2026: overview.raw_records,
      human_records_2026: overview.human_records,
      bot_records_2026: overview.bot_records,
      system_records_2026: overview.system_records,
      active_days_human: overview.active_days_human,
      active_days_any: overview.active_days_any,
      covered_days: overview.covered_days,
      average_total_per_covered_day: overview.average_total_per_day,
      average_human_per_covered_day: overview.average_human_per_day,
      human_share_of_nonzero_records_percent: overview.human_share_of_nonzero_percent,
      bot_share_of_nonzero_records_percent: overview.bot_share_of_nonzero_percent,
      first_time: overview.first_time,
      last_time: overview.last_time,
    },
    memberSummary: {
      nonzero_sender_ids: sortedMembers.length,
      human_accounts: humanMembers.length,
      bot_accounts: botMembers.length,
      human_accounts_50plus_messages: memberProfiles.length,
      human_accounts_less_than_50_messages: lowSampleHumans.length,
      human_total_messages: humanTotal,
      average_nickname_variants_2026_per_human: Number(
        (
          humanMembers.reduce(
            (sum, member) => sum + member.nickname_variants.size,
            0
          ) / Math.max(1, humanMembers.length)
        ).toFixed(1)
      ),
      max_nickname_variants_2026: Math.max(
        0,
        ...humanMembers.map((member) => member.nickname_variants.size)
      ),
    },
    memberProfiles: memberProfiles.slice(0, Number(config.max_profiles || 12)),
    lowSampleHumans,
    botMembers: generatedBotMembers,
    monthly: monthlyOutput,
    timeline,
    daily: {
      human: dailyHuman,
      all: dailyAll,
      active_dates_human: activeDatesHuman,
    },
    weekly_human: weeklyHuman,
    hourly,
    weekday,
    weekday_hour_human: weekdayHourHuman,
    calendar,
    top_human_days: topHumanDays,
    contentPartsHuman,
    primaryTypesHuman,
    interaction: {
      repeat_event_count: repeatEvents.length,
      sessions: { total: Object.keys(sessionStarterCounts).length },
    },
    topics: {
      summary: {
        human_text_records: humanTimeline.filter((entry) => entry.text).length,
        records_with_at: humanTimeline.filter((entry) => entry.text.includes("@")).length,
        share_records_with_at_percent: percent(
          humanTimeline.filter((entry) => entry.text.includes("@")).length,
          humanTimeline.filter((entry) => entry.text).length
        ),
        total_at_signs: humanTimeline.reduce(
          (sum, entry) => sum + (entry.text.match(/@/g) || []).length,
          0
        ),
        records_with_slash_command: humanTimeline.filter((entry) =>
          /(?:^|\s)\/[a-zA-Z_\u4e00-\u9fff]/.test(entry.text)
        ).length,
        share_records_with_slash_command_percent: percent(
          humanTimeline.filter((entry) =>
            /(?:^|\s)\/[a-zA-Z_\u4e00-\u9fff]/.test(entry.text)
          ).length,
          humanTimeline.filter((entry) => entry.text).length
        ),
      },
      items: topicItems,
    },
    hotPhrases,
    hotCommands,
    topTokens,
    topStickersHuman: Object.entries(stickerCountsHuman)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 24),
    moments,
    images: {
      referenceStats: imageRefStats,
      fileStats: imageFileStats,
      sampleCategories,
      selected: selectedImages,
      topReused: topReusedImages,
    },
    audio: {
      human: toAudioObject(audioHuman),
      bot: toAudioObject(audioBot),
      all: audioRefStats,
    },
    annualKeywords,
    summary: {
      headline: config.summary_headline || `${reportYear} 的群聊，留在这里`,
      text:
        config.summary_text ||
        `这一年，群聊从 ${overview.first_time.slice(0, 10)} 走到 ${overview.last_time.slice(
          0,
          10
        )}，一共留下 ${overview.raw_records.toLocaleString(
          "zh-CN"
        )} 条记录。群友发了 ${overview.human_records.toLocaleString(
          "zh-CN"
        )} 条消息，${memberSentence}${botSentence}。`,
      privacy: config.summary_privacy || "只把适合群内一起回看的内容放进这本年度册。",
    },
  };

  const mediaIndex = {
    generated_at: new Date().toISOString(),
    policy: "仅使用 32 位哈希文件名精确关联本地媒体。",
    images: linkedImageFiles,
    audio: linkedAudioFiles,
  };

  return {
    rawCount: raw.length,
    reportData,
    membersInternal: {
      note: "内部成员映射，含真实稳定 ID 与昵称历史；不要直接发布。",
      members: membersInternal,
    },
    mediaIndex,
    stats: {
      workers: workersCount,
      allYears: Object.fromEntries(
        Object.entries(
          normalized.reduce((map, record) => {
            bump(map, String(record.year));
            return map;
          }, {})
        ).sort()
      ),
    },
  };
}

module.exports = {
  analyze,
  extractAudioFilename,
  loadRawRecords,
  imageInfo,
  isoWeek,
  normalizePhrase,
  normalizeTimestamp,
  extractParts,
  percent,
  resolveInside,
  summarizeNumbers,
};
