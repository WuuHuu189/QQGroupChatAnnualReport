# 故障排查与安装引导

遇到问题时，先打开 `GroupReportGUI.exe`：

1. 在 QQNT 页点击“检查环境”。
2. 如果缺少 Python，点击“辅助安装 Python”。
3. 如果找不到数据库目录，先填写当前 QQ 号，再点击“查找 nt_db”。
4. 把窗口底部日志中与本次问题有关的最后几十行保存下来；不要发送原始聊天、图片、语音、`members_internal.json` 或解密工作目录。

命令行用户可先执行：

```powershell
.\runtime\node.exe .\run.js --qqnt-doctor
```

## Node.js 与 GUI

| 现象 | 原因 | 解决办法 |
| --- | --- | --- |
| 双击 GUI 没反应 | 系统版本过旧或 `.exe` 被拦截 | 确认是 Windows 10/11 x64；查看 Windows Defender 是否隔离了文件；从完整压缩包重新解压 |
| 提示找不到 Node.js | `runtime\node.exe` 被删除，且系统没有 Node | 重新解压完整包，恢复 `runtime\node.exe`；或安装 Node.js 18+ |
| GUI 可以打开但不能生成 | 运行时文件不完整 | 保留整个目录，不能只复制 `GroupReportGUI.exe` |
| SmartScreen 提示未知发布者 | 程序没有商业代码签名 | 核对 GitHub Release 中的 SHA-256；企业或公开大规模分发时可考虑代码签名 |
| “打开输出目录”不可用 | 任务还没有创建目录，或任务失败 | 查看日志中的实际输出路径；先确认任务是否成功 |
| 输出文件无法覆盖 | 文件被 Word、浏览器或同步盘占用 | 关闭占用程序；不要把输出放进只读目录；OneDrive 冲突时先选本地 `D:\reports\...` |
| GUI 中文字体异常 | 系统缺少微软雅黑或 DPI 缩放异常 | 安装标准中文 Windows 字体；保持系统缩放为常见 100%–150% 测试 |

## Python 与辅助安装

QQNT 数据库提取和导出器需要 Python 3.11+，但纯 JSON 报告不需要 Python。

### 没有安装 Python

优先方法：

1. 在 GUI 的 QQNT 页点击“辅助安装 Python”。
2. 确认提示后，程序通过 Windows `winget` 安装 `Python.Python.3.12`，范围为当前用户。
3. 安装完成后，程序继续安装 `vendor\qqnt-exporter\requirements.txt`。
4. 重新点击“检查环境”。

命令行等价操作：

```powershell
.\runtime\node.exe .\run.js --qqnt-install-python
```

如果电脑没有 `winget`、被组织策略禁用，或离线安装，请：

1. 打开 <https://www.python.org/downloads/windows/>。
2. 安装 Python 3.12 x64。
3. 安装界面勾选 **Add python.exe to PATH**。
4. 重新打开 GUI，或在 GUI 的“Python 路径”框选择 `python.exe`。
5. 点击“检查环境”，再按提示安装导出依赖。

GUI 的“打开 Python 下载”按钮会打开官方下载页。

### Python 已存在但仍然报错

| 现象 | 原因 | 解决办法 |
| --- | --- | --- |
| 提示版本低于 3.11 | 旧版 Python 不包含 `tomllib` | 安装 Python 3.12；不要让旧版 `python` 抢占 PATH，或用 `--python` 指向新版 |
| 找到 Python，但缺少 `cryptography` 等包 | 只安装了运行时，没有安装项目依赖 | GUI 点击“安装导出依赖”，或执行 `--qqnt-install-deps` |
| pip 安装失败 | 网络、代理、镜像证书或包源不可达 | 检查网络/代理；公司电脑遵循内网 pip 配置；重试辅助安装 |
| 离线机器无法安装依赖 | 没有互联网 | 在联网机器下载 `requirements.txt` 对应 wheel，离线执行 `python -m pip install --no-index --find-links <wheel目录> -r requirements.txt` |
| 安装后 GUI 仍找不到 | 当前进程 PATH 尚未刷新，或安装到了自定义目录 | 重启 GUI；或把“Python 路径”设置为实际的 `python.exe` |
| Microsoft Store 弹出 | PATH 中的 `python.exe` 是商店占位别名 | 安装官方 Python，或设置 `GROUP_REPORT_PYTHON` 指向真实 `python.exe` |

## 找不到 `nt_db`

QQNT 的正确目录通常形如：

```text
<QQ 聊天消息保存位置>\<当前 QQ 号>\nt_qq\nt_db
```

要选择的是 `nt_db` **文件夹**，不是其中的 `nt_msg.db` 文件，也不是旧备份或复制品。

### 自动查找

1. 在 QQNT 页填写当前 QQ 号。
2. 点击“查找 nt_db”。
3. 程序会搜索“文档”、OneDrive 文档、常见 QQ 数据目录和固定的本地磁盘根目录。
4. 如果找到多个目录，会弹出列表显示完整路径，请选择含当前 QQ 号的那一个。

自定义保存位置可设置环境变量后重新启动 GUI：

```powershell
$env:GROUP_REPORT_NTDB_SEARCH_ROOTS = "D:\MyQQData"
.\GroupReportGUI.exe
```

多个根目录用分号分隔。

### 手动定位

1. 打开 QQ：**设置 > 存储管理 > 保存位置**。
2. 找到“聊天消息默认保存到”的目录。
3. 进入 `<该目录>\<QQ号>\nt_qq\nt_db`。
4. 在 GUI 中点击 `nt_db 目录` 右侧的“浏览…”。

如果目录是近期才更改过，旧目录里可能是旧账号或旧数据库；必须使用当前运行中的 QQ 正在使用的目录。

## QQNT 提取与解密

| 现象 | 原因 | 解决办法 |
| --- | --- | --- |
| 提示 QQ 未运行 | 自动提取需要读取当前登录进程 | 启动并登录 QQ，保持运行后重试 |
| 多个 QQ 进程或账号 | 机器同时登录/残留多个 QQ 进程 | 只保留要导出的账号；确认 `--qq` 与 `nt_db` 都属于同一账号 |
| 没有权限读取进程 | QQ 以管理员运行时，普通 GUI 权限不足 | 让 QQ 和 GUI 使用相同权限级别；不要无条件长期以管理员运行 |
| 杀毒软件拦截 `qq_dump_db.exe` 或内存扫描 | 行为类似调试/安全工具 | 核对文件来自本项目 Release 和哈希；将项目目录加入可信项后再测试；不要从陌生来源下载替换程序 |
| 数据库密钥不匹配 | `nt_db` 来自旧账号、备份、复制目录或另一个实例 | 使用当前 QQ 正在使用的原始目录；不要复制到其他位置冒充在线数据库 |
| 扫描超过 30 秒 | QQ 进程状态异常或多实例 | 重启 QQ 后重试；确认只运行一个需要导出的账号 |
| QQ 更新后失效 | 新版表结构或进程内部布局变化 | 内置导出器的已验证版本见 `vendor\qqnt-exporter\README.md`；更新导出器，或先用其他可靠工具导出 JSON 再用 `--input` |
| 中文路径导致外部程序失败 | `qq_dump_db.exe` 对非 ASCII 路径兼容较差 | 现代码会自动创建 PowerShell ASCII 临时联接；确认允许在当前用户目录创建目录联接，并允许 PowerShell 执行 |
| 解密失败或中途关闭 | 数据库页尚未完整解密 | 保持私有导出目录不变，在 GUI 勾选“续跑上次中断任务”或加 `--qqnt-resume` |
| 磁盘空间不足 | 解密数据库、原始 JSON、媒体和报告同时占用空间 | 预留至少原始数据库大小的 3 倍空间；把报告输出和私有导出目录放到本地磁盘 |
| 临时目录含解密数据 | 失败时保留供续跑，或勾选了“保留解密临时目录” | 只在本机保留；确认不再续跑后手动删除 `_qqnt_work`；绝不能提交到 GitHub 或发送给他人 |

## 群号、年份和记录

| 现象 | 原因 | 解决办法 |
| --- | --- | --- |
| 找不到指定群 | 群号不对、不是当前 QQ 所在群，或导出筛选配置不匹配 | 在 QQ 群设置中复制群号；确认当前账号已加入该群 |
| 直接生成报告要求一个群 | 报告模式一次只处理一个群 | 填写一个 `--qq-group`；多群先“只导出”，再分别选择 JSON 生成 |
| 输入中没有指定年份 | 该群在该年没有消息，或时间字段转换错误 | 去掉年份使用自动选择；检查 JSON 时间和时区；用 `field_map` 指定时间字段 |
| 成员数量突然变多 | 导出没有稳定 ID，只能按昵称分组，或改过昵称 | 优先使用包含 `sender_qq` / `uid` 的导出；没有稳定 ID 时需要在预处理阶段补齐 |
| 昵称不是最新名字 | 群名片、昵称历史或数据排序不同 | 报告默认使用最后出现的展示名；可在配置 `public_display_names` 中覆盖个别成员 |
| 机器人识别错误 | 名称里包含 bot/机器人/助手/管家，或机器人名称不含这些词 | 用 `--init-config` 生成骨架，人工校正 `human_internal_ids` / `bot_internal_ids` |
| 空群或机器人占多数 | 群友记录很少 | 模板会显示空态或机器人分布；可调整 `profile_min_messages`，但不要伪造群友互动 |

## 图片、语音与媒体

| 现象 | 原因 | 解决办法 |
| --- | --- | --- |
| `chatpic` 或 `chatvoice` 没有文件 | QQ 本地缓存被清理、保存路径不同，或数据库只留 URL | 保持 QQ 原缓存目录存在；检查 `Pic`、`Ptt` 等目录；程序不会联网下载 URL 图片 |
| 有图片记录但年度册没图 | 分享版默认不复制图片 | 在配置 `selected_images` 中明确选入少量已复核图片 |
| 图片 HTML 显示但 PDF 不显示 | 资源路径错误或打印时文件未生成 | 保持 `report\assets\media` 相对结构；使用程序自带 PDF 打印流程 |
| GIF/WebP 没有清理元数据 | 自动重编码只覆盖 JPG/PNG/BMP | 发布前用可信工具人工清理 GIF/WebP 元数据并检查隐私内容 |
| 语音时长统计为 0 | 语音内容块没有可识别时长 | 检查是否为 `12秒`、`12″` 等格式；尝试重新导出 JSON |
| 语音无法转文字 | 当前没有内置 SILK 转码和 ASR | 报告只统计条数、发送者和时长；需要转写时另行本地处理，不上传私人语音 |
| 大群导出很慢 | 媒体索引、复制数据库和解密耗时 | 保持足够磁盘空间；导出一次后复用 JSON 重建报告，避免重复解密 |

## 报告与 PDF

| 现象 | 原因 | 解决办法 |
| --- | --- | --- |
| PDF 生成失败 | 没找到 Edge/Chrome，或浏览器被策略禁用 | 安装 Edge/Chrome；命令行用 `--browser` 指向浏览器；或先只用 HTML |
| PDF 中文字体变化 | 打印机器缺少首选字体 | 在 Windows 上保留 Microsoft YaHei；打印前打开 HTML 预览 |
| 页面看起来太空 | 群记录、名场面或精选图片太少 | 用 `topics`、`moments`、`selected_images` 补充真实内容，不要编造事件 |
| 主题图不准确 | 自动主题只是高频词候选 | 在配置 `topics` 中手写关键词组 |
| 名场面报错 | `source_index` 不存在，或手写正文与原记录不一致 | 只填写原始 JSON 的 0 基索引，不修改原文；解读写进 `note` |
| HTML 被浏览器拦截 | 企业策略或打开了错误的临时副本 | 保持整个 `report\` 目录完整，使用本机浏览器打开 `index.html` |
| 校验失败 | 统计不闭合、原文不符、隐私词命中或路径泄漏 | 查看 `analysis\validation.json` 中 `ok: false` 的条目；按条目修正后重跑 |

## 隐私与公开发布

- 默认报告使用真实群名和原始成员昵称。要在群外公开，确认这是你希望展示的内容，或使用 `--anonymous-group --anonymous-members`。
- 不要再把成员映射到群外；`data\members_internal.json` 永远只留在本机。
- 不要把 QQ 原始数据库、`*-private-qqnt-export`、`_qqnt_work`、原始 JSON、语音或未审查图片提交到 GitHub。
- 只发布 `report\` 之前，人工检查封面、名场面、精选图片、二维码、地址、人脸和昵称。
- 发现安全问题时，请只提供经过脱敏的日志和版本信息，不要公开上传私人聊天记录。

## 提交 Issue 时建议提供

- Windows 版本、是否 64 位
- GUI 版本（在文件属性或 GUI 关于信息中）
- 使用的是 JSON 模式还是 QQNT 模式
- `--qqnt-doctor` 的脱敏输出
- 失败步骤和完整错误文字
- 是否使用中文路径、OneDrive、同步盘、便携盘
- 截图时遮挡群名、QQ 号、昵称、路径中的用户名和所有聊天内容
