"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const {
  extractParts,
  loadRawRecords,
  normalizeTimestamp,
} = require("./analyze");

function add(checks, name, ok, detail) {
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

function validatePrivateReport(options) {
  const outputDir = path.resolve(options.outputDir);
  const reportDir = path.join(outputDir, "report");
  const htmlPath = path.join(reportDir, "index.html");
  const dataPath = path.join(outputDir, "data", "report_data.json");
  const checks = [];
  if (!fs.existsSync(htmlPath) || !fs.existsSync(dataPath)) {
    add(checks, "输出文件", false, "缺少私聊 HTML 或 report_data.json");
    return finish(checks);
  }

  const D = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const O = D.overview || {};
  const total = Number(O.raw_records || 0);
  const parts =
    Number(O.self_records || 0) +
    Number(O.other_records || 0) +
    Number(O.unknown_records || 0);
  add(
    checks,
    "发送方向合计",
    total === parts,
    `全部 ${total} = 发出 ${O.self_records} + 收到 ${O.other_records} + 未归类 ${
      O.unknown_records
    }`
  );

  const monthlyTotal = Object.values(D.monthly || {}).reduce(
    (sum, item) => sum + Number(item.total || 0),
    0
  );
  add(
    checks,
    "月度合计",
    monthlyTotal === total,
    `月度 ${monthlyTotal}，年度 ${total}`
  );
  const timelineTotal = (D.timeline || []).reduce(
    (sum, item) => sum + Number(item.total || 0),
    0
  );
  add(
    checks,
    "时间线合计",
    timelineTotal === total,
    `时间线 ${timelineTotal}，年度 ${total}`
  );

  const profileTotal =
    Number(D.profiles?.self?.message_records || 0) +
    Number(D.profiles?.other?.message_records || 0) +
    Number(D.profiles?.unknown_records || 0);
  add(
    checks,
    "账号画像合计",
    profileTotal === total,
    `画像合计 ${profileTotal}`
  );

  const requiredAssets = ["assets/style.css", "assets/app.js"];
  const missingAssets = requiredAssets.filter(
    (asset) => !fs.existsSync(path.join(reportDir, asset))
  );
  add(
    checks,
    "本地静态资源",
    missingAssets.length === 0,
    missingAssets.length
      ? `缺少：${missingAssets.join("、")}`
      : "CSS 与脚本均在本地"
  );

  const html = fs.readFileSync(htmlPath, "utf8");
  const external =
    html.match(
      /<(?:script|link|img)[^>]+(?:src|href)=["']https?:\/\/[^"']+["']/gi
    ) || [];
  add(
    checks,
    "无外部资源",
    external.length === 0,
    external.length ? `发现 ${external.length} 个外部资源` : "页面不请求外部资源"
  );

  const selected = D.media?.selected_images || [];
  const missingSelected = selected.filter(
    (image) => !fs.existsSync(path.join(reportDir, String(image.path || "")))
  );
  add(
    checks,
    "精选图片",
    missingSelected.length === 0,
    missingSelected.length
      ? `缺少 ${missingSelected.length} 张图片`
      : `精选 ${selected.length} 张`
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
  const forbiddenTokens = (options.config?.forbidden_tokens || []).filter(
    (token) => typeof token === "string" && token.length >= 2
  );
  if (options.targetQq) forbiddenTokens.push(String(options.targetQq));
  const hits = forbiddenTokens.filter((token) => publicText.includes(token));
  add(
    checks,
    "目标账号与隐私词",
    hits.length === 0,
    hits.length ? `发现 ${hits.length} 个不应公开的字符串` : "目标 QQ 与隐私词未进入公开报告"
  );

  const inputPath = path.resolve(options.input || "");
  const pathLeak =
    (inputPath && publicText.includes(inputPath)) ||
    publicText.includes(outputDir) ||
    /(?:^|["'\s])[A-Za-z]:\\(?:[^\\\s"']+\\)+/m.test(publicText);
  add(
    checks,
    "本机路径",
    !pathLeak,
    pathLeak ? "公开报告中发现本机绝对路径" : "公开报告未包含本机绝对路径"
  );

  if (options.input && fs.existsSync(options.input)) {
    const raw = loadRawRecords(options.input);
    let mismatches = 0;
    let checked = 0;
    for (const dialogue of D.dialogues || []) {
      for (const message of dialogue.messages || []) {
        checked += 1;
        const index = Number(message.source_index);
        const record = raw[index];
        if (!record) {
          mismatches += 1;
          continue;
        }
        const time = normalizeTimestamp(
          record.time ?? record.timestamp ?? record.datetime ?? record.date
        );
        const side =
          record.direction === "发"
            ? "self"
            : record.direction === "收"
            ? "other"
            : "unknown";
        const parts = extractParts(record);
        const text = parts
          .filter((part) => part.type === "text" && typeof part.value === "string")
          .map((part) => part.value)
          .join("\n");
        if (
          time !== message.time ||
          side !== message.side ||
          (message.kind === "text" && text !== message.text)
        ) {
          mismatches += 1;
        }
      }
    }
    add(
      checks,
      "对话原文",
      mismatches === 0,
      mismatches
        ? `${mismatches} 条对话与原始记录不一致`
        : `${checked} 条对话发言可回到原始记录`
    );
  } else {
    add(checks, "对话原文", false, "找不到输入 JSON");
  }

  if (options.pdfPath) validatePdf(options.pdfPath, checks);
  return finish(checks);
}

function validatePdf(pdfPath, checks) {
  if (!fs.existsSync(pdfPath)) {
    add(checks, "PDF 文件", false, "没有找到 PDF");
    return;
  }
  const stat = fs.statSync(pdfPath);
  add(checks, "PDF 文件", stat.size > 10000, `${Math.round(stat.size / 1024)} KB`);
  const info = spawnSync("pdfinfo", [pdfPath], { encoding: "utf8" });
  if (info.error) {
    add(checks, "PDF 页面", true, "系统没有 pdfinfo，跳过页数检查");
  } else {
    const pages = /^Pages:\s+(\d+)/m.exec(info.stdout || "")?.[1];
    const size = /^Page size:\s+(.+)$/m.exec(info.stdout || "")?.[1];
    add(
      checks,
      "PDF 页面",
      Boolean(pages && Number(pages) > 0),
      pages ? `${pages} 页${size ? `，${size.trim()}` : ""}` : "未返回页数"
    );
  }
  const text = spawnSync("pdftotext", [pdfPath, "-"], {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
  if (text.error) {
    add(checks, "PDF 中文文本", true, "系统没有 pdftotext");
  } else {
    const ok = /[\u3400-\u9fff]{4,}/u.test(text.stdout || "");
    add(
      checks,
      "PDF 中文文本",
      ok,
      ok ? "可以提取连续中文" : "未提取到连续中文"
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

module.exports = {
  validatePrivateReport,
};
