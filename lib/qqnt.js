"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const VENDOR_DIR = path.join(__dirname, "..", "vendor", "qqnt-exporter");
const REQUIRED_IMPORTS = [
  "cryptography",
  "sqlalchemy",
  "tqdm",
  "jinja2",
  "lxml",
  "google.protobuf",
  "tomllib",
];

function pythonEnvironment() {
  return {
    ...process.env,
    PYTHONIOENCODING: "utf-8",
    PYTHONUTF8: "1",
  };
}

function isInside(parent, child) {
  const base = path.resolve(parent);
  const target = path.resolve(child);
  const prefix = base.endsWith(path.sep) ? base : `${base}${path.sep}`;
  return target.startsWith(prefix);
}

function commandOutput(result) {
  return `${result.stdout || ""}\n${result.stderr || ""}`.trim();
}

function parsePythonVersion(text) {
  const match = /Python\s+(\d+)\.(\d+)(?:\.(\d+))?/i.exec(text || "");
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3] || 0),
    text: match[0],
  };
}

function addKnownPythonCandidates(candidates) {
  const add = (command, prefixArgs = []) => {
    if (command && fs.existsSync(command)) {
      candidates.push([command, ...prefixArgs]);
    }
  };
  const systemRoot = process.env.SystemRoot || process.env.WINDIR || "C:\\Windows";
  add(path.join(systemRoot, "py.exe"), ["-3"]);

  const roots = [
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Programs", "Python")
      : null,
    process.env.ProgramFiles ? path.join(process.env.ProgramFiles, "Python") : null,
    process.env["ProgramFiles(x86)"]
      ? path.join(process.env["ProgramFiles(x86)"], "Python")
      : null,
  ].filter(Boolean);
  const installations = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    try {
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory() || !/^Python3\d+$/i.test(entry.name)) continue;
        const match = /^Python3(\d+)$/i.exec(entry.name);
        installations.push({
          minor: match ? Number(match[1]) : 0,
          executable: path.join(root, entry.name, "python.exe"),
        });
      }
    } catch {
      // A permission failure in one install root should not block other candidates.
    }
  }
  installations
    .sort((a, b) => b.minor - a.minor)
    .forEach((installation) => add(installation.executable));
}

function findPython(explicitPath) {
  const candidates = [];
  if (explicitPath) candidates.push([explicitPath]);
  if (process.env.GROUP_REPORT_PYTHON) {
    candidates.push([process.env.GROUP_REPORT_PYTHON]);
  }
  if (process.platform === "win32") {
    // Prefer the Python already selected by the current environment/PATH
    // (for example actions/setup-python) before falling back to other installs.
    candidates.push(["python"], ["python3"]);
    addKnownPythonCandidates(candidates);
    candidates.push(["py", "-3"]);
  } else {
    candidates.push(["python3"], ["python"]);
  }
  const seen = new Set();
  const rejected = [];
  for (const [command, ...prefixArgs] of candidates) {
    const key = `${command}|${prefixArgs.join(" ")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const result = spawnSync(command, [...prefixArgs, "--version"], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 5000,
    });
    if (result.error || result.status !== 0) {
      rejected.push(`${command}：不可用`);
      continue;
    }
    const version = parsePythonVersion(commandOutput(result));
    if (!version) {
      rejected.push(`${command}：无法识别版本`);
      continue;
    }
    if (version.major < 3 || (version.major === 3 && version.minor < 11)) {
      rejected.push(`${command}：${version.text}，需要 3.11+`);
      continue;
    }
    return {
      command,
      prefixArgs,
      version,
      label: `${command} ${prefixArgs.join(" ")}`.trim(),
    };
  }
  const detail = rejected.length ? `（${rejected.join("；")}）` : "";
  throw new Error(
    `没有找到 Python 3.11 或更高版本${detail}。` +
      "可运行 node run.js --qqnt-install-python 尝试用 winget 辅助安装，" +
      "或打开 https://www.python.org/downloads/windows/ 手动安装，再用 --python 指定路径。"
  );
}

function findWinget() {
  const candidates = [];
  if (process.env.LOCALAPPDATA) {
    candidates.push(
      path.join(
        process.env.LOCALAPPDATA,
        "Microsoft",
        "WindowsApps",
        "winget.exe"
      )
    );
  }
  const pathEntries = String(process.env.PATH || "").split(path.delimiter);
  for (const entry of pathEntries) {
    if (!entry.trim()) continue;
    candidates.push(path.join(entry.trim(), "winget.exe"));
  }
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

function checkDependencies(python) {
  const script = `import ${REQUIRED_IMPORTS.join(", ")}; print("QQNT_DEPS_OK")`;
  const result = spawnSync(
    python.command,
    [...python.prefixArgs, "-c", script],
    { encoding: "utf8", windowsHide: true }
  );
  return {
    ok:
      !result.error &&
      result.status === 0 &&
      commandOutput(result).includes("QQNT_DEPS_OK"),
    detail: commandOutput(result),
  };
}

function installDependencies(python, vendorDir) {
  const requirements = path.join(vendorDir, "requirements.txt");
  if (!fs.existsSync(requirements)) {
    throw new Error(`内置 QQNT 导出器缺少 requirements.txt：${requirements}`);
  }
  console.log("正在安装 QQNT 导出器依赖。此步骤只访问 Python 包源，不上传聊天记录…");
  const result = spawnSync(
    python.command,
    [...python.prefixArgs, "-m", "pip", "install", "-r", requirements],
    {
      stdio: "inherit",
      windowsHide: false,
      env: pythonEnvironment(),
    }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error("pip 安装 QQNT 导出器依赖失败，请检查网络、代理和 Python pip。");
  }
}

function ensureVendorFiles(vendorDir) {
  const required = [
    "auto_run_output.py",
    "main.py",
    "requirements.txt",
    "LICENSE",
    path.join("qq_dump_db", "qq_dump_db.exe"),
  ];
  const missing = required.filter(
    (relativePath) => !fs.existsSync(path.join(vendorDir, relativePath))
  );
  if (missing.length) {
    throw new Error(
      `内置 QQNT 导出器不完整，缺少：${missing.join("、")}。请重新复制完整的 vendor/qqnt-exporter。`
    );
  }
}

function copyVendorToWorkdir(vendorDir, workDir) {
  fs.mkdirSync(workDir, { recursive: true });
  fs.cpSync(vendorDir, workDir, {
    recursive: true,
    force: true,
    filter(source) {
      const relative = path.relative(vendorDir, source);
      if (!relative) return true;
      const parts = relative.split(path.sep);
      return !parts.includes("__pycache__") && !source.toLowerCase().endsWith(".pyc");
    },
  });
}

function parseGroupIds(value) {
  if (!value) return [];
  const raw = Array.isArray(value) ? value : String(value).split(",");
  const ids = raw.map((item) => String(item).trim()).filter(Boolean);
  if (ids.some((id) => !/^\d{5,15}$/.test(id))) {
    throw new Error("--qq-group 应为逗号分隔的数字群号，例如 123456,789012。");
  }
  return [...new Set(ids)];
}

function parseQqId(value, optionName = "--target-qq") {
  const id = String(value || "").trim();
  if (!/^\d{5,12}$/.test(id)) {
    throw new Error(`${optionName} 应为 5–12 位数字 QQ 号。`);
  }
  return id;
}

function runQqntExport(options) {
  const mode = options.mode === "c2c" ? "c2c" : "group";
  if (process.platform !== "win32") {
    throw new Error(
      "内置 QQNT 一键提取只支持 Windows；其他系统请先准备好聊天 JSON，再用 --input。"
    );
  }
  const vendorDir = path.resolve(options.vendorDir || VENDOR_DIR);
  ensureVendorFiles(vendorDir);
  const qq = String(options.qq || "").trim();
  if (!/^\d{5,12}$/.test(qq)) {
    throw new Error("--qq 应为当前登录的 QQ 号。");
  }
  const dbDir = path.resolve(options.dbDir || "");
  if (!options.dbDir || !fs.existsSync(dbDir) || !fs.statSync(dbDir).isDirectory()) {
    throw new Error(
      "--qq-db-dir 应指向当前 QQ 使用的 nt_qq\\nt_db 目录，而不是单个 .db 文件。"
    );
  }
  const exportDir = path.resolve(options.exportDir);
  const workDir = path.join(exportDir, "_qqnt_work");
  if (!isInside(exportDir, workDir)) {
    throw new Error("QQNT 临时工作目录解析异常，已停止。");
  }
  if (options.resume && !fs.existsSync(workDir)) {
    throw new Error(
      `找不到可续跑的工作目录：${workDir}。请先运行一次失败或中断的导出，再使用 --qqnt-resume。`
    );
  }

  const python = findPython(options.python);
  let deps = checkDependencies(python);
  if (!deps.ok && options.installDeps) {
    installDependencies(python, vendorDir);
    deps = checkDependencies(python);
  }
  if (!deps.ok) {
    throw new Error(
      `Python 依赖不完整。请运行 node run.js --qqnt-install-deps，或手动执行：\n` +
        `"${python.command}" ${python.prefixArgs.join(" ")} -m pip install -r "${path.join(
          vendorDir,
          "requirements.txt"
        )}"`
    );
  }

  const groupIds = mode === "group" ? parseGroupIds(options.groupIds) : [];
  const targetQq =
    mode === "c2c" ? parseQqId(options.targetQq, "--target-qq") : null;
  fs.mkdirSync(exportDir, { recursive: true });
  copyVendorToWorkdir(vendorDir, workDir);
  const exporter = path.join(workDir, "auto_run_output.py");
  const exporterArgs = [
    ...python.prefixArgs,
    exporter,
    "-qq",
    qq,
    "-lock_db_dir",
    dbDir,
    "-output_dir",
    exportDir,
    mode === "c2c" ? "-nogroup" : "-noc2c",
    "-format",
    "json",
    "-withid",
  ];
  if (mode === "c2c") {
    exporterArgs.push("-c2c", targetQq);
  } else if (groupIds.length) {
    exporterArgs.push("-group", groupIds.join(","));
  }
  if (options.resume) exporterArgs.push("-continue");
  if (options.keepTemp) exporterArgs.push("-keeptemp");
  if (options.noMedia) exporterArgs.push("-nomedia");

  console.log(
    `正在通过 QQNT 本地数据库导出${mode === "c2c" ? "私聊" : "群聊"} JSON。原始导出与媒体只写入私有导出目录…`
  );
  console.log(`QQNT 私有导出目录：${exportDir}`);
  const result = spawnSync(python.command, exporterArgs, {
    cwd: workDir,
    stdio: "inherit",
    windowsHide: false,
    env: pythonEnvironment(),
  });
  if (result.error) {
    throw new Error(`无法启动 QQNT 导出器：${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `QQNT 导出失败（退出码 ${result.status ?? "未知"}）。` +
        `\n排查目录已保留：${workDir}` +
        "\n修复后可在原命令加入 --qqnt-resume 继续；未解决的临时目录含解密数据，确认不再续跑后请手动删除。"
    );
  }

  const conversationDir = path.join(exportDir, mode === "c2c" ? "c2c" : "group");
  const allConversationFiles = fs.existsSync(conversationDir)
    ? fs
        .readdirSync(conversationDir, { withFileTypes: true })
        .filter(
          (entry) =>
            entry.isFile() &&
            entry.name.toLowerCase().endsWith(".json") &&
            !entry.name.toLowerCase().endsWith(".tmp")
        )
        .map((entry) => path.join(conversationDir, entry.name))
        .sort()
    : [];
  const selectedIds = mode === "c2c" ? [targetQq] : groupIds;
  const filteredConversationFiles = selectedIds.length
    ? allConversationFiles.filter((file) =>
        selectedIds.some((id) =>
          path.basename(file).toLowerCase().endsWith(`-${id}.json`)
        )
      )
    : allConversationFiles;

  if (!filteredConversationFiles.length) {
    throw new Error(
      `QQNT 导出已结束，但没有在 ${conversationDir} 找到匹配的${mode === "c2c" ? "私聊" : "群聊"} JSON。` +
        (mode === "c2c"
          ? `请核对目标 QQ ${targetQq} 是否属于当前账号的联系人。`
          : groupIds.length
          ? `请核对 --qq-group ${groupIds.join(",")} 是否属于当前账号。`
          : "请检查群聊筛选和导出日志。")
    );
  }

  if (!options.keepTemp) {
    fs.rmSync(workDir, { recursive: true, force: true });
  } else {
    console.warn(
      `已保留 QQNT 临时目录：${workDir}。里面可能含解密数据库和密钥映射，不要分享或提交到仓库。`
    );
  }

  return {
    exportDir,
    workDir,
    groupFiles: mode === "group" ? filteredConversationFiles : [],
    c2cFiles: mode === "c2c" ? filteredConversationFiles : [],
    conversationFiles: filteredConversationFiles,
    groupIds,
    targetQq,
    mode,
    mediaDir: options.noMedia ? null : path.join(exportDir, "chatpic"),
    audioDir: options.noMedia ? null : path.join(exportDir, "chatvoice"),
    python: python.label,
  };
}

function doctorQqnt(options = {}) {
  const vendorDir = path.resolve(options.vendorDir || VENDOR_DIR);
  const result = {
    platform: process.platform,
    vendor_dir: vendorDir,
    vendor_ok: true,
    python: null,
    dependencies_ok: false,
    note: "",
  };
  try {
    ensureVendorFiles(vendorDir);
  } catch (error) {
    result.vendor_ok = false;
    result.note = error.message;
    return result;
  }
  try {
    const python = findPython(options.python);
    result.python = {
      command: python.command,
      prefix_args: python.prefixArgs,
      version: python.version.text,
    };
    const deps = checkDependencies(python);
    result.dependencies_ok = deps.ok;
    result.note = deps.ok
      ? "QQNT 导出环境可用。"
      : "Python 可用，但缺少 requirements.txt 中的依赖。";
  } catch (error) {
    result.note = error.message;
  }
  return result;
}

function installQqntDependencies(options = {}) {
  const vendorDir = path.resolve(options.vendorDir || VENDOR_DIR);
  ensureVendorFiles(vendorDir);
  const python = findPython(options.python);
  let deps = checkDependencies(python);
  if (deps.ok) {
    return { python: python.label, installed: false, message: "依赖已经完整。" };
  }
  installDependencies(python, vendorDir);
  deps = checkDependencies(python);
  if (!deps.ok) {
    throw new Error("依赖安装后仍无法导入，请检查 Python 环境和 requirements.txt。");
  }
  return { python: python.label, installed: true, message: "依赖安装完成。" };
}

function installPythonRuntime(options = {}) {
  const vendorDir = path.resolve(options.vendorDir || VENDOR_DIR);
  ensureVendorFiles(vendorDir);

  let python = null;
  let installedPython = false;
  let installedDependencies = false;
  try {
    python = findPython(options.python);
  } catch (error) {
    if (options.python) throw error;
  }

  if (!python) {
    const winget = findWinget();
    if (!winget) {
      throw new Error(
        "找不到可用的 Python 3.11+，也没有找到 winget。" +
          "请打开 https://www.python.org/downloads/windows/ 安装 Python 3.12，" +
          "安装时勾选 Add python.exe to PATH，然后重新运行环境检查。"
      );
    }
    console.log("正在通过 winget 安装 Python 3.12（当前用户范围）…");
    const installResult = spawnSync(
      winget,
      [
        "install",
        "--id",
        "Python.Python.3.12",
        "--exact",
        "--scope",
        "user",
        "--accept-package-agreements",
        "--accept-source-agreements",
        "--disable-interactivity",
      ],
      {
        stdio: "inherit",
        windowsHide: false,
      }
    );
    if (installResult.error) throw installResult.error;
    try {
      python = findPython();
      installedPython = true;
    } catch (error) {
      throw new Error(
        `winget 安装未成功（退出码 ${installResult.status ?? "未知"}）。` +
          "请手动打开 https://www.python.org/downloads/windows/ 安装 Python 3.12，勾选 Add python.exe to PATH。"
      );
    }
  }

  let deps = checkDependencies(python);
  if (!deps.ok) {
    installDependencies(python, vendorDir);
    installedDependencies = true;
    deps = checkDependencies(python);
    if (!deps.ok) {
      throw new Error("Python 已找到，但 QQNT 依赖安装后仍无法导入。");
    }
  }
  return {
    python: python.label,
    installed_python: installedPython,
    installed_dependencies: installedDependencies,
    message: installedPython
      ? "Python 3.12 和 QQNT 导出依赖已安装。"
      : installedDependencies
      ? "Python 已存在，QQNT 导出依赖已安装。"
      : "Python 和 QQNT 导出依赖均已就绪。",
  };
}

module.exports = {
  VENDOR_DIR,
  doctorQqnt,
  findPython,
  installQqntDependencies,
  installPythonRuntime,
  parseGroupIds,
  parseQqId,
  runQqntExport,
};
