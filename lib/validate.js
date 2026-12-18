"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const {
  extractParts,
  loadRawRecords,
  normalizeTimestamp,
} = require("./analyze");

function addCheck(checks, name, ok, detail) {
  checks.push({ name, ok: Boolean(ok), detail: String(detail || "") });
}

function collectFiles(dir, extensions) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath, extensions));
    } else if (!extensions || extensions.includes(path.extname(entry.name).toLowerCase())) {
      files.push(fullPath);
    }
  }
  return files;
}

function validateReport(options) {
  const outputDir = path.resolve(options.outputDir);
  const reportDir = path.join(outputDir, "report");
  const dataDir = path.join(outputDir, "data");
  const reportDataPath = path.join(dataDir, "report_data.json");
  const membersPath = path.join(dataDir, "members_internal.json");
  const htmlPath = path.join(reportDir, "index.html");
  const config = options.config || {};
  const checks = [];

  if (!fs.existsSync(reportDataPath) || !fs.existsSync(htmlPath)) {
    addCheck(checks, "输出文件", false, "缺少 report/index.html 或 data/report_data.json");
    return finish(checks);
  }

  const D = JSON.parse(fs.readFileSync(reportDataPath, "utf8"));
  const html = fs.readFileSync(htmlPath, "utf8");
  const overview = D.overview_2026 || {};
  const rawTotal = Number(overview.raw_records_2026 || 0);
  const humanTotal = Number(overview.human_records_2026 || 0);
  const botTotal = Number(overview.bot_records_2026 || 0);
  const systemTotal = Number(overview.system_records_2026 || 0);
  addCheck(
    checks,
    "总量拆分",
    rawTotal === humanTotal + botTotal + systemTotal,
    `全部 ${rawTotal} = 群友 ${humanTotal} + 机器人 ${botTotal} + 系统 ${systemTotal}`
  );

  const monthly = Object.values(D.monthly || {});
  const monthlyTotal = monthly.reduce(
    (sum, item) => sum + Number(item.total || 0),
    0
  );
  const monthlyPartsValid = monthly.every(
    (item) =>
      Number(item.total || 0) ===
      Number(item.human || 0) +
        Number(item.bot || 0) +
        Number(item.system || 0)
  );
  addCheck(
    checks,
    "月度合计",
    monthlyTotal === rawTotal && monthlyPartsValid,
    `月度合计 ${monthlyTotal}，年度总量 ${rawTotal}`
  );

  const timelineTotal = (D.timeline || []).reduce(
    (sum, item) => sum + Number(item.total || 0),
    0
  );
  addCheck(
    checks,
    "时间线合计",
    timelineTotal === rawTotal,
    `时间线合计 ${timelineTotal}，年度总量 ${rawTotal}`
  );

  const requiredAssets = ["assets/style.css", "assets/app.js"];
  const missingAssets = requiredAssets.filter(
    (relativePath) => !fs.existsSync(path.join(reportDir, relativePath))
  );
  addCheck(
    checks,
    "本地静态资源",
    missingAssets.length === 0,
    missingAssets.length
      ? `缺少：${missingAssets.join("、")}`
      : "CSS 与脚本均在本地 report/assets 中"
  );

  const externalResources =
    html.match(
      /<(?:script|link|img)[^>]+(?:src|href)=["']https?:\/\/[^"']+["']/gi
    ) || [];
  addCheck(
    checks,
    "无外部资源",
    externalResources.length === 0,
    externalResources.length
      ? `发现 ${externalResources.length} 个外部资源引用`
      : "页面不请求外部脚本、样式或图片"
  );

  const selectedImages = D.images?.selected || [];
  const missingSelected = selectedImages.filter(
    (image) => !fs.existsSync(path.join(reportDir, String(image.path || "")))
  );
  addCheck(
    checks,
    "精选图片文件",
    missingSelected.length === 0,
    missingSelected.length
      ? `缺少 ${missingSelected.length} 个精选图片文件`
      : `已列出 ${selectedImages.length} 张精选图片`
  );

  const publicText = collectFiles(reportDir, [
    ".html",
    ".json",
    ".js",
    ".css",
    ".txt",
  ])
    .map((file) => fs.readFileSync(file, "utf8"))
    .join("\n");
  const forbidden = (config.forbidden_tokens || []).filter(
    (token) => typeof token === "string" && token.length >= 2
  );
  const forbiddenHits = forbidden.filter((token) => publicText.includes(token));
  addCheck(
    checks,
    "隐私词表",
    forbiddenHits.length === 0,
    forbiddenHits.length
      ? `公开报告中命中 ${forbiddenHits.length} 个禁止词`
      : `已检查 ${forbidden.length} 个禁止词`
  );

  const internalLookupHits = new Set();
  const pathHits = new Set();
  if (fs.existsSync(membersPath)) {
    const members = JSON.parse(fs.readFileSync(membersPath, "utf8")).members || [];
    for (const member of members) {
      const match = /^id:(\d{5,})$/.exec(String(member.internal_id || ""));
      if (match && publicText.includes(match[1])) internalLookupHits.add(match[1]);
    }
  }
  const rawInput = path.resolve(options.input || "");
  if (rawInput && publicText.includes(rawInput)) pathHits.add("input_path");
  if (publicText.includes(outputDir)) pathHits.add("output_path");
  const drivePath = /(?:^|["'\s])[A-Za-z]:\\(?:[^\\\s"']+\\)+/m.exec(publicText);
  if (drivePath) pathHits.add("absolute_path");
  addCheck(
    checks,
    "匿名与本机路径",
    internalLookupHits.size === 0 && pathHits.size === 0,
    internalLookupHits.size || pathHits.size
      ? `公开报告中发现 ${internalLookupHits.size} 组内部数字 ID 或 ${pathHits.size} 类本机路径`
      : "公开报告未包含数字内部 ID 或本机绝对路径"
  );

  if (options.input && fs.existsSync(options.input)) {
    const raw = loadRawRecords(options.input);
    const fieldMap = config.field_map || {};
    const sourceIndexes = new Map();
    let rawMismatches = 0;
    for (let index = 0; index < raw.length; index += 1) {
      const record = raw[index];
      const time = normalizeTimestamp(
        record[fieldMap.time] ??
          record.time ??
          record.timestamp ??
          record.datetime ??
          record.date ??
          record.created_at ??
          record.sent_at
      );
      if (time && Number(time.slice(0, 4)) === Number(D.report_year)) {
        sourceIndexes.set(index, {
          time,
          text: extractParts(record, fieldMap)
            .filter(
              (part) => part.type === "text" && typeof part.value === "string"
            )
            .map((part) => part.value)
            .join("\n"),
        });
      }
    }
    for (const moment of D.moments || []) {
      for (const message of moment.messages || []) {
        const source = sourceIndexes.get(Number(message.source_index));
        if (
          !source ||
          source.time !== message.time ||
          source.text !== String(message.text || "")
        ) {
          rawMismatches += 1;
        }
      }
    }
    addCheck(
      checks,
      "名场面原文",
      rawMismatches === 0,
      rawMismatches
        ? `有 ${rawMismatches} 条名场面发言与原始记录不一致`
        : `${(D.moments || []).reduce(
            (sum, moment) => sum + (moment.messages || []).length,
            0
          )} 条精选发言全部能回到原始记录`
    );
  } else {
    addCheck(checks, "名场面原文", false, "未找到输入 JSON，无法复核来源");
  }

  if (options.pdfPath) validatePdf(options.pdfPath, checks);

  return finish(checks);
}

function validatePdf(pdfPath, checks) {
  if (!fs.existsSync(pdfPath)) {
    addCheck(checks, "PDF 文件", false, "请求了 PDF，但没有找到输出文件");
    return;
  }
  const stat = fs.statSync(pdfPath);
  addCheck(
    checks,
    "PDF 文件",
    stat.size > 10000,
    `${(stat.size / 1024).toFixed(0)} KB`
  );
  const info = spawnSync("pdfinfo", [pdfPath], { encoding: "utf8" });
  if (info.error) {
    addCheck(checks, "PDF 页面", true, "系统没有 pdfinfo，跳过页数检查");
  } else {
    const pages = /^Pages:\s+(\d+)/m.exec(info.stdout || "")?.[1];
    const size = /^Page size:\s+(.+)$/m.exec(info.stdout || "")?.[1];
    addCheck(
      checks,
      "PDF 页面",
      Boolean(pages && Number(pages) > 0),
      pages ? `${pages} 页${size ? `，${size.trim()}` : ""}` : "pdfinfo 未返回页数"
    );
  }
  const text = spawnSync("pdftotext", [pdfPath, "-"], {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
  if (text.error) {
    addCheck(checks, "PDF 中文文本", true, "系统没有 pdftotext，跳过中文文本检查");
  } else {
    const hasChinese = /[\u3400-\u9fff]{4,}/u.test(text.stdout || "");
    addCheck(
      checks,
      "PDF 中文文本",
      hasChinese,
      hasChinese ? "可以提取出连续中文内容" : "未提取到连续中文内容"
    );
  }
}

function finish(checks) {
  return {
    ok: checks.every((check) => check.ok),
    passed: checks.filter((check) => check.ok).length,
    total: checks.length,
    checks,
    checked_at: new Date().toISOString(),
  };
}

module.exports = { validateReport };
