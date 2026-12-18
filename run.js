#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { pathToFileURL } = require("url");

const { analyze, loadRawRecords, normalizeTimestamp } = require("./lib/analyze");
const { makeConfigSkeleton, readConfig } = require("./lib/config");
const {
  doctorQqnt,
  installQqntDependencies,
  installPythonRuntime,
  parseGroupIds,
  runQqntExport,
} = require("./lib/qqnt");
const { renderReport } = require("./lib/render-report");
const { validateReport } = require("./lib/validate");

const HELP = `
群聊年度报告生成器

用法：
  node run.js --input <群聊.json> [选项]
  node run.js --qqnt --qq <QQ号> --qq-db-dir <nt_db 目录> [QQNT 选项]

直接读取 JSON 时必填：
  --input, -i <文件>      原始群聊 JSON

从本机 QQNT 一键导出时必填：
  --qq <QQ号>             当前登录并运行的 QQ 号
  --qq-db-dir <目录>      当前 QQ 使用的 nt_qq\\nt_db 目录

常用选项：
  --output, -o <目录>     输出目录，默认 ./annual-group-report
  --year <年份>           默认使用输入文件中最后出现消息的年份
  --config, -c <文件>     个性化配置 JSON
  --media-dir <目录>      图片目录，只按 32 位哈希文件名精确关联
  --audio-dir <目录>      语音目录，只按 32 位哈希文件名精确关联
  --pdf                   同时生成 A4 PDF
  --browser <程序路径>    指定 Edge 或 Chrome 路径
  --anonymous-group       用“一个群聊”替代从文件名得到的群名
  --anonymous-members     用“群友 01”替代原始成员昵称（默认关闭）
  --init-config           另存一份匿名配置骨架，供补充昵称、机器人和梗
  --config-out <文件>     --init-config 的输出路径

QQNT 一键流程选项：
  --qqnt                  从本机 QQNT 数据库导出后直接生成报告
  --qq-group <群号>       生成报告时必填；导出模式可逗号分隔多个
  --qq-export-dir <目录>  私有导出目录，默认位于报告目录旁的 *-private-qqnt-export
  --qqnt-export-only      只导出 JSON 和媒体，不生成年度报告
  --qqnt-install-deps     安装内置 QQNT 导出器的 Python 依赖
  --qqnt-install-python   用 winget 辅助安装 Python 3.12 并安装导出依赖
  --qqnt-resume           继续上次中断的数据库解密和导出
  --qqnt-keep-temp        保留解密临时目录，禁止公开分享
  --qqnt-no-media         不导出图片、语音和文件
  --qqnt-doctor           检查内置 QQNT 导出环境
  --python <python.exe>   指定 Python 3.11+

示例：
  node run.js --input "D:\\exports\\group.json" --output "D:\\report" --year 2026 --pdf
  node run.js --qqnt --qq 123456 --qq-db-dir "D:\\QQ\\nt_db" --qq-group 654321 --output "D:\\report" --anonymous-group --pdf

提示：
  报告默认匿名展示成员，默认不复制任何图片。只有配置中明确列在
  selected_images 的图片才会进入公开报告目录。
`.trim();

function parseArgs(argv) {
  const args = {
    input: null,
    output: "annual-group-report",
    year: null,
    config: null,
    mediaDir: null,
    audioDir: null,
    pdf: false,
    browser: null,
    anonymousGroup: false,
    anonymousMembers: false,
    initConfig: false,
    configOut: null,
    qqnt: false,
    qq: null,
    qqDbDir: null,
    qqExportDir: null,
    qqGroup: null,
    qqntExportOnly: false,
    qqntInstallDeps: false,
    qqntInstallPython: false,
    qqntResume: false,
    qqntKeepTemp: false,
    qqntNoMedia: false,
    qqntDoctor: false,
    python: null,
    help: false,
  };
  const valueOptions = new Map([
    ["--input", "input"],
    ["-i", "input"],
    ["--output", "output"],
    ["-o", "output"],
    ["--year", "year"],
    ["--config", "config"],
    ["-c", "config"],
    ["--media-dir", "mediaDir"],
    ["--audio-dir", "audioDir"],
    ["--browser", "browser"],
    ["--config-out", "configOut"],
    ["--qq", "qq"],
    ["--qq-db-dir", "qqDbDir"],
    ["--qq-export-dir", "qqExportDir"],
    ["--qq-group", "qqGroup"],
    ["--python", "python"],
  ]);
  const flagOptions = new Map([
    ["--pdf", "pdf"],
    ["--anonymous-group", "anonymousGroup"],
    ["--anonymous-members", "anonymousMembers"],
    ["--init-config", "initConfig"],
    ["--qqnt", "qqnt"],
    ["--qqnt-export-only", "qqntExportOnly"],
    ["--qqnt-install-deps", "qqntInstallDeps"],
    ["--qqnt-install-python", "qqntInstallPython"],
    ["--qqnt-resume", "qqntResume"],
    ["--qqnt-keep-temp", "qqntKeepTemp"],
    ["--qqnt-no-media", "qqntNoMedia"],
    ["--qqnt-doctor", "qqntDoctor"],
    ["--help", "help"],
    ["-h", "help"],
  ]);

  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index];
    const equalsAt = raw.indexOf("=");
    const flag = equalsAt >= 0 ? raw.slice(0, equalsAt) : raw;
    const inlineValue = equalsAt >= 0 ? raw.slice(equalsAt + 1) : null;
    if (valueOptions.has(flag)) {
      const value = inlineValue ?? argv[index + 1];
      if (inlineValue === null) index += 1;
      if (!value || value.startsWith("--")) {
        throw new Error(`${flag} 缺少参数值。`);
      }
      args[valueOptions.get(flag)] = value;
    } else if (flagOptions.has(flag)) {
      if (inlineValue !== null) {
        throw new Error(`${flag} 不接受参数值。`);
      }
      args[flagOptions.get(flag)] = true;
    } else {
      throw new Error(`不认识的参数：${raw}`);
    }
  }
  return args;
}

function timestampOf(record, fieldMap) {
  const first = fieldMap.time ? record[fieldMap.time] : undefined;
  return normalizeTimestamp(
    first ??
      record.time ??
      record.timestamp ??
      record.datetime ??
      record.date ??
      record.created_at ??
      record.sent_at
  );
}

function detectLatestYear(inputPath, config) {
  const rows = loadRawRecords(inputPath);
  const fieldMap = config.field_map || {};
  const years = new Set();
  for (const record of rows) {
    const time = timestampOf(record, fieldMap);
    if (time) years.add(Number(time.slice(0, 4)));
  }
  if (!years.size) {
    throw new Error("输入记录里没有可识别的时间，请检查时间字段格式。");
  }
  return Math.max(...years);
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function findBrowser(explicitPath) {
  const candidates = [
    explicitPath,
    process.env.GROUP_REPORT_BROWSER,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

function isInside(parent, child) {
  const base = path.resolve(parent);
  const target = path.resolve(child);
  const prefix = base.endsWith(path.sep) ? base : `${base}${path.sep}`;
  return target.startsWith(prefix);
}

function createPdf(options) {
  const browser = findBrowser(options.browser);
  if (!browser) {
    throw new Error(
      "没有找到 Edge 或 Chrome。请用 --browser 指定浏览器，或不加 --pdf 仅生成 HTML。"
    );
  }
  const outputDir = path.resolve(options.outputDir);
  const tmpDir = path.join(outputDir, "tmp");
  const profileDir = path.join(tmpDir, "browser-profile");
  const tempPdf = path.join(tmpDir, "report-print.pdf");
  fs.mkdirSync(tmpDir, { recursive: true });
  if (!isInside(tmpDir, profileDir)) {
    throw new Error("浏览器临时目录解析异常，已停止打印。");
  }
  fs.rmSync(profileDir, { recursive: true, force: true });
  fs.rmSync(tempPdf, { force: true });

  const htmlUrl = pathToFileURL(path.join(outputDir, "report", "index.html")).href;
  const result = spawnSync(
    browser,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--no-sandbox",
      `--user-data-dir=${profileDir}`,
      "--run-all-compositor-stages-before-draw",
      "--virtual-time-budget=7000",
      `--print-to-pdf=${tempPdf}`,
      "--no-pdf-header-footer",
      "--print-color-adjust=exact",
      htmlUrl,
    ],
    {
      encoding: "utf8",
      timeout: 120000,
      windowsHide: true,
    }
  );
  if (result.error || result.status !== 0 || !fs.existsSync(tempPdf)) {
    const detail = [result.error?.message, result.stderr, result.stdout]
      .filter(Boolean)
      .join("\n")
      .trim()
      .slice(-1200);
    throw new Error(`浏览器打印 PDF 失败。${detail ? `\n${detail}` : ""}`);
  }
  const pdfPath = path.join(
    outputDir,
    "report",
    `${options.year}_群聊年度报告.pdf`
  );
  fs.copyFileSync(tempPdf, pdfPath);
  fs.rmSync(tempPdf, { force: true });
  fs.rmSync(profileDir, { recursive: true, force: true });
  try {
    fs.rmdirSync(tmpDir);
  } catch {
    // The directory may contain files created by the browser or another run.
  }
  return pdfPath;
}

function sanitizeSelectedImages(outputDir) {
  const mediaDir = path.join(outputDir, "report", "assets", "media");
  if (!fs.existsSync(mediaDir)) return { status: "none" };
  const selected = fs
    .readdirSync(mediaDir)
    .filter((name) => /^selected-\d+\.(?:jpe?g|png|bmp)$/i.test(name));
  const needsManualReview = fs
    .readdirSync(mediaDir)
    .filter((name) => /^selected-\d+\.(?:gif|webp|bin)$/i.test(name));
  if (!selected.length) {
    return needsManualReview.length
      ? {
          status: "warning",
          message:
            "GIF/WebP/未知格式的精选图片已复制，但没有自动重编码；分享前请人工复核元数据。",
        }
      : { status: "none" };
  }
  if (process.platform !== "win32") {
    return {
      status: "skipped",
      message: "当前系统没有内置图片重编码步骤；发布前请检查 EXIF 与文件元数据。",
    };
  }
  const script = path.join(__dirname, "scripts", "sanitize-selected-images.ps1");
  if (!fs.existsSync(script)) {
    return { status: "skipped", message: "找不到图片清理脚本。" };
  }
  const result = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      script,
      "-MediaDirectory",
      mediaDir,
    ],
    { encoding: "utf8", windowsHide: true, timeout: 120000 }
  );
  if (result.error || result.status !== 0) {
    return {
      status: "warning",
      message:
        "精选图片已复制，但自动去除元数据失败；分享前请人工清理图片元数据。",
    };
  }
  return {
    status: "sanitized",
    message: `已重新编码 ${selected.length} 个 JPG/PNG/BMP 精选图片文件。${
      needsManualReview.length ? "GIF/WebP/未知格式仍需人工复核。" : ""
    }`,
  };
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    console.error("运行 node run.js --help 查看参数。");
    process.exitCode = 2;
    return;
  }
  if (args.help) {
    console.log(HELP);
    return;
  }
  if (args.qqntDoctor) {
    const report = doctorQqnt({ python: args.python });
    console.log(JSON.stringify(report, null, 2));
    if (!report.vendor_ok || !report.python || !report.dependencies_ok) {
      process.exitCode = 1;
    }
    return;
  }
  if (args.qqntInstallDeps && !args.qqnt && !args.qqntInstallPython) {
    try {
      const report = installQqntDependencies({ python: args.python });
      console.log(JSON.stringify(report, null, 2));
    } catch (error) {
      console.error(`安装失败：${error.message}`);
      process.exitCode = 1;
    }
    return;
  }
  if (args.qqntInstallPython && !args.qqnt) {
    try {
      const report = installPythonRuntime({ python: args.python });
      console.log(JSON.stringify(report, null, 2));
    } catch (error) {
      console.error(`安装失败：${error.message}`);
      process.exitCode = 1;
    }
    return;
  }
  if (!args.input && !args.qqnt) {
    console.error("缺少 --input，或使用 --qqnt 从本机 QQNT 一键导出。");
    process.exitCode = 2;
    return;
  }
  if (args.input && args.qqnt) {
    console.error("--input 与 --qqnt 不能同时使用。");
    process.exitCode = 2;
    return;
  }

  const outputDir = path.resolve(args.output);
  try {
    const config = readConfig(args.config ? path.resolve(args.config) : null);
    if (args.anonymousGroup) config.group_name = "一个群聊";
    if (args.anonymousMembers) config.anonymous_members = true;

    let inputPath;
    let mediaDir = args.mediaDir ? path.resolve(args.mediaDir) : null;
    let audioDir = args.audioDir ? path.resolve(args.audioDir) : null;
    let qqntInfo = null;
    if (args.qqnt) {
      const requestedGroupIds = parseGroupIds(args.qqGroup);
      if (!args.qqntExportOnly && requestedGroupIds.length !== 1) {
        throw new Error(
          "QQNT 直接生成报告时必须用 --qq-group 指定一个群号。多个群请先加 --qqnt-export-only 导出，再分别用 --input 生成。"
        );
      }
      const exportDir = path.resolve(
        args.qqExportDir ||
          path.join(
            path.dirname(outputDir),
            `${path.basename(outputDir)}-private-qqnt-export`
          )
      );
      if (args.qqntInstallPython) {
        const installed = installPythonRuntime({ python: args.python });
        console.log(JSON.stringify(installed, null, 2));
      }
      const exported = runQqntExport({
        qq: args.qq,
        dbDir: args.qqDbDir,
        exportDir,
        groupIds: requestedGroupIds,
        python: args.python,
        installDeps: args.qqntInstallDeps,
        resume: args.qqntResume,
        keepTemp: args.qqntKeepTemp,
        noMedia: args.qqntNoMedia,
      });
      if (args.qqntExportOnly) {
        console.log(
          JSON.stringify(
            {
              ok: true,
              mode: "qqnt-export-only",
              export_dir: exported.exportDir,
              group_json: exported.groupFiles,
              media_dir: exported.mediaDir,
              audio_dir: exported.audioDir,
              privacy:
                "导出目录包含原始聊天和真实账号信息，只留在本机，不要发送给第三方。",
            },
            null,
            2
          )
        );
        return;
      }
      if (exported.groupFiles.length !== 1) {
        throw new Error(
          `QQNT 导出得到 ${exported.groupFiles.length} 个群聊 JSON，无法确定要生成哪一份。` +
            `请加 --qq-group 群号 指定，或用 --qqnt-export-only 后再按 --input 生成。` +
            `\n导出目录：${exported.exportDir}`
        );
      }
      inputPath = exported.groupFiles[0];
      if (!mediaDir && exported.mediaDir && fs.existsSync(exported.mediaDir)) {
        mediaDir = exported.mediaDir;
      }
      if (!audioDir && exported.audioDir && fs.existsSync(exported.audioDir)) {
        audioDir = exported.audioDir;
      }
      qqntInfo = {
        export_dir: exported.exportDir,
        input: inputPath,
      };
    } else {
      inputPath = path.resolve(args.input);
    }
    if (!fs.existsSync(inputPath)) {
      throw new Error(`找不到输入 JSON：${inputPath}`);
    }

    const year = args.year
      ? Number(args.year)
      : detectLatestYear(inputPath, config);
    if (!Number.isInteger(year) || year < 1970 || year > 9999) {
      throw new Error(`--year 不是有效年份：${args.year}`);
    }

    console.log(`正在读取 ${year} 年记录并整理成员信息…`);
    const result = analyze({
      input: inputPath,
      output: outputDir,
      year,
      mediaDir,
      audioDir,
      config,
    });

    writeJson(path.join(outputDir, "data", "report_data.json"), result.reportData);
    writeJson(
      path.join(outputDir, "data", "members_internal.json"),
      result.membersInternal
    );
    writeJson(path.join(outputDir, "data", "media_index.json"), result.mediaIndex);

    const rendered = renderReport({
      reportData: result.reportData,
      outputDir,
    });
    const imageCleanup = sanitizeSelectedImages(outputDir);

    let pdfPath = null;
    if (args.pdf) {
      console.log("正在调用本机浏览器打印 PDF…");
      pdfPath = createPdf({ outputDir, browser: args.browser, year });
    }

    if (args.initConfig) {
      const configOut = path.resolve(
        args.configOut || path.join(outputDir, "config.suggested.json")
      );
      writeJson(configOut, makeConfigSkeleton(result));
      console.log(`配置骨架：${configOut}`);
      console.log("这个文件含真实成员 ID，只留在本机，不要随报告一起发布。");
    }

    const validation = validateReport({
      input: inputPath,
      outputDir,
      year,
      config,
      pdfPath,
    });
    writeJson(path.join(outputDir, "analysis", "validation.json"), validation);

    const summary = {
      ok: validation.ok,
      year,
      group_name: result.reportData.group_name,
      records: result.reportData.overview_2026.raw_records_2026,
      human_records: result.reportData.overview_2026.human_records_2026,
      members: result.reportData.memberSummary.human_accounts,
      bots: result.reportData.memberSummary.bot_accounts,
      html: rendered.htmlPath,
      pdf: pdfPath,
      validation: `${validation.passed}/${validation.total}`,
      selected_images: result.reportData.images.selected.length,
      image_cleanup: imageCleanup.message || imageCleanup.status,
      ...(qqntInfo ? { qqnt_private_export: qqntInfo.export_dir } : {}),
      privacy: "公开内容在 report/；含真实成员 ID 的映射在 data/members_internal.json，请勿发布。",
    };
    console.log(JSON.stringify(summary, null, 2));
    if (!validation.ok) {
      const failed = validation.checks.filter((check) => !check.ok);
      console.error("\n校验未通过：");
      for (const check of failed) console.error(`- ${check.name}：${check.detail}`);
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`生成失败：${error.message}`);
    process.exitCode = 1;
  }
}

main();
