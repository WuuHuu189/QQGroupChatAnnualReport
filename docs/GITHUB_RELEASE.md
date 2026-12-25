# GitHub 发布检查表

这个文件用于把 `group_report_template` 作为独立仓库发布，或发布到 GitHub Releases。

## 不应提交的内容

`.gitignore` 已忽略常见临时产物，但发布前仍要人工确认仓库不含：

- 用户聊天 JSON、数据库、图片、语音
- `*-private-qqnt-export`、`_qqnt_work`
- `data\members_internal.json`
- `config.suggested.json`、私人 `config.json`
- 报告输出目录、PDF、测试截图
- QQ 号、Session、Token、Cookie、密码或本机绝对路径

可以提交：

- `run.js`、`lib\`、`templates\`、`gui\`
- `runtime\node.exe`、`NODE_LICENSE.txt`、`README.txt`
- `vendor\qqnt-exporter\` 及其 `LICENSE` / `README.md`
- `config.example.json`、文档和 GitHub Actions 工作流

说明：`runtime\node.exe` 约 83 MB，超过 GitHub 的 50 MB 大文件警告线，但低于 100 MB 单文件硬限制。希望仓库更轻时，可以改用 Git LFS，或把 Node 官方 ZIP 放到 CI/Release 下载步骤中，在打包时再注入 `runtime\node.exe` 和许可文件。

## 版本检查

1. 更新 `group_report_template\gui\GroupReportGUI.cs` 中的 `AssemblyVersion` / `AssemblyFileVersion`。
2. 更新 `package.json` 版本。
3. 更新 README 中与版本、文件大小或功能相关的说明。
4. 不在 Release 附件中放入测试报告或私人配置。

## 本地验证

```powershell
Set-Location group_report_template

node --check run.js
node --check lib\analyze.js
node --check lib\config.js
node --check lib\qqnt.js
node --check lib\render-report.js
node --check lib\validate.js
node --check templates\assets\app.js

powershell -NoProfile -ExecutionPolicy Bypass -File .\gui\build-gui.ps1
.\runtime\node.exe .\run.js --qqnt-doctor
```

至少在干净环境确认：

- 系统没有 Node 时，GUI 使用 `runtime\node.exe`
- JSON 模式可以生成 HTML 和 PDF
- 校验全部通过
- 没有 Python 时，GUI 能给出辅助安装与官方下载引导
- “查找 nt_db”能找到常见 Tencent Files 目录，失败时给出人工路径说明
- 群名匿名化默认关闭
- 成员昵称默认使用原始昵称
- QQNT 标签页是默认第一页

## 完整测试矩阵

建议在发布前覆盖：

1. Windows 10 x64、Windows 11 x64。
2. 没有系统 Node.js 的干净用户。
3. 没有 Python 的干净用户：先看到引导，再测试 winget 或手动安装。
4. Python 3.10（应提示版本过低）、Python 3.11/3.12。
5. 有 Python 但没有 `cryptography` 等依赖。
6. QQ 未运行、未登录、同时运行两个账号。
7. QQNT 默认路径、OneDrive 路径、自定义磁盘路径。
8. `nt_db` 路径不存在、误选 `.db` 文件、选了旧备份。
9. 中文用户名、中文输出目录、带空格的路径。
10. QQ 更新到新版本后的兼容性。
11. 大群、空群、机器人占多数、记录只有 1 个月。
12. 图片缓存命中、缓存缺失、URL-only 图片、GIF/WebP。
13. 语音有 SILK、没有语音时长。
14. 手写名场面原文不一致、Source index 越界。
15. PDF 有 Edge、没有浏览器、浏览器路径异常。
16. 输出目录被占用、只读目录、磁盘空间不足。
17. Defender 拦截 `qq_dump_db.exe`。
18. JSON 模式全程不安装 Python 也能完成。
19. 私聊 QQNT 导出指定目标 QQ、目标不存在、记录包含“发”“收”“未知”和媒体内容。
20. 私聊 HTML/PDF 中检查本机账号与对方账号标签、发送方向合计、对话原文和 `--target-qq` 不泄漏。

## 构建发行 ZIP

从仓库父目录执行：

```powershell
$stage = ".\release-stage\group_report_template"
New-Item -ItemType Directory -Force -Path $stage | Out-Null
$exclude = @(".git", ".github", "dist", "release-stage",
  "GroupReportGUI.build.exe", "GroupReportGUI.new.exe")
Get-ChildItem -Force .\group_report_template |
  Where-Object { $exclude -notcontains $_.Name } |
  ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination $stage -Recurse -Force
  }
Compress-Archive -LiteralPath $stage `
  -DestinationPath .\release-stage\group_report_template.zip `
  -CompressionLevel Optimal -Force
Get-FileHash -Algorithm SHA256 .\release-stage\group_report_template.zip
```

发行压缩包应包含：

- `GroupReportGUI.exe`
- `runtime\node.exe`
- `runtime\NODE_LICENSE.txt`
- `vendor\qqnt-exporter\LICENSE`
- 完整程序与文档

ZIP 不应包含 `.git`、输出报告、私人配置或测试目录。

## GitHub Actions

`.github/workflows/build.yml` 会在 Windows runner 上：

1. 运行 JavaScript 语法检查。
2. 安装 QQNT 导出器 Python 依赖并执行 `--qqnt-doctor`。
3. 编译 `GroupReportGUI.exe`。
4. 重新生成发行 ZIP。
5. 上传 Actions artifact。

工作流不会连接真实 QQ，也不会读取私人数据库。

## 首次推送

本地仓库已初始化为 `main` 并完成首个提交。创建空的 GitHub 仓库后，把 `<OWNER>/<REPO>` 替换成实际地址：

```powershell
git remote add origin https://github.com/<OWNER>/<REPO>.git
git push -u origin main
```

推送后可打开仓库 **Actions**，确认 `Build Windows release` 成功，并下载 `group-report-windows` artifact。不要把发布 ZIP 提交进 Git 历史；把它上传到 GitHub Releases。

## Release 标题与说明

建议使用：

```text
v1.4.2 - 群聊与私聊年度报告（Windows PDF 清理修复）
```

Release 说明中写清：

- 支持的 Windows 版本
- 内置 Node.js、QQNT 导出器版本
- 是否仍需要 Python；如何通过 GUI 辅助安装
- `nt_db` 的正确目录形式
- 默认显示真实群名和成员昵称
- 分享前只保留 `report\` 的隐私提醒
- ZIP 的 SHA-256
- 已知兼容问题与 `docs/TROUBLESHOOTING.md` 链接

## SmartScreen 与代码签名

未签名的 `.exe` 首次运行可能出现 SmartScreen“未知发布者”。小范围使用时提供 SHA-256 和源码构建步骤即可；面向公众长期发布时，建议购买可信代码签名证书并使用 `signtool` 签名 `.exe`。

不要把“未检测到病毒”当作绝对安全承诺。只发布可追溯的源码、固定的第三方版本和可复核的哈希。

## 许可检查

发布前确认仍然包含：

- 项目自身的 LICENSE
- `THIRD_PARTY_NOTICES.md`
- `vendor\qqnt-exporter\LICENSE`
- `vendor\qqnt-exporter\UPSTREAM.md`
- `vendor\qqnt-exporter\qq_dump_db\README.md` 中的第三方来源
- `runtime\NODE_LICENSE.txt`
- `runtime\README.txt` 中的 Node 官方来源和哈希
