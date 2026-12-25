# 群聊年度报告通用模板

这是一个可以离线运行的群聊与私聊年度报告生成器。它既可以读取已经导出的聊天 JSON，也可以调用内置的 QQNT 导出器，从当前 QQ 本地数据库提取指定群聊或指定私聊并直接生成报告。输出是一本可交互的独立 HTML 年度册；安装了 Edge 或 Chrome 时还可以同时打印成 A4 PDF。

程序不包含任何特定群的成员、图片、语音或聊天梗，也不会上传聊天记录。默认使用群聊中出现的成员昵称，默认不复制图片。只有你在配置里明确选择的图片才会进入公开报告目录。

## 环境

- Node.js 18 或更高版本；Windows GUI 发行包已附带 `runtime\node.exe`，通常不需要另装
- 只有使用 QQNT 一键提取时才需要：Windows、正在运行的 QQNT、Python 3.11+（依赖可以自动安装）
- 可选：Microsoft Edge / Google Chrome，用于生成 PDF
- 可选：系统自带 `pdfinfo` 和 `pdftotext`，用于额外的 PDF 校验
- 不需要安装 npm 依赖

检查 Node：

```powershell
node --version
```

如果要从 QQNT 直接提取，再检查 QQNT 导出环境：

```powershell
node group_report_template\run.js --qqnt-doctor
```

缺少 Python 依赖时执行：

```powershell
node group_report_template\run.js --qqnt-install-deps
```

这个命令只通过 `pip` 下载依赖包，不会上传聊天记录。

如果连 Python 也没有，可尝试辅助安装：

```powershell
node group_report_template\run.js --qqnt-install-python
```

该命令尝试通过 Windows `winget` 安装 Python 3.12（当前用户范围）和 QQNT 导出依赖；没有 `winget` 时会提示官方下载地址。

## 桌面 GUI

双击模板根目录下的 `GroupReportGUI.exe`，可以不写命令完成两种流程：

- “QQNT 一键提取”（打开后的第一个标签页）：填写当前 QQ、`nt_db` 目录和目标群号，直接提取并生成；也可以只导出。
- “私聊 · QQNT 提取”：填写本机 QQ、`nt_db` 和目标 QQ 号，提取该私聊的年度 JSON 并生成独立报告。
- “从聊天 JSON 生成”：选择 JSON、输出目录，设置年份、配置、媒体目录和 PDF 选项。
- “环境与说明”：检查 Node.js、安装 QQNT 依赖、打开本说明。

GUI 默认使用原始成员昵称，“群名匿名化”复选框默认关闭。只有主动勾选时才把群名替换为“一个群聊”。

QQNT 页面还提供两个辅助入口：

- 页面顶部直接显示定位步骤：电脑 QQ 左下角菜单 → 设置 → 存储管理 → “聊天消息默认保存到”，并给出 `<该目录>\<QQ号>\nt_qq\nt_db` 的完整格式。
- “查找 nt_db”：在文档、OneDrive、Tencent Files 和常见数据目录中查找 `...\<QQ号>\nt_qq\nt_db`；找不到时会显示 QQ 设置中的手动定位步骤。
- “辅助安装 Python”：确认后通过 winget 安装 Python 3.12 和导出依赖；环境页同时提供“打开 Python 下载”作为手动安装备用方案。

群聊和私聊页面都提供相同的 `nt_db` 定位步骤、自动查找、续跑、媒体开关和 Python 辅助安装。当前标签页标题会明确区分“群聊 · QQNT 提取”“私聊 · QQNT 提取”“群聊 · JSON 生成”。

窗口底部会实时显示运行日志，任务完成后可以直接“打开输出目录”；运行中可以停止整个任务树。

GUI 是原生 Windows 程序，不需要额外安装 .NET Runtime（Windows 10/11 自带的 .NET Framework 4.x 即可）。模板已经附带官方 Node.js `v22.13.1` Windows x64 便携运行时：

- `runtime\node.exe`
- `runtime\NODE_LICENSE.txt`：官方发布包中的完整 Node.js 与第三方许可
- `runtime\README.txt`：版本、官方下载地址和 SHA-256

便携运行时解压后约 83 MB，完整压缩包约 31.2 MB。

GUI 会依次查找：

1. 程序旁的 `runtime\node.exe`
2. `GROUP_REPORT_NODE` 环境变量
3. 系统 PATH 中的 `node.exe`

因此正常解压后无需安装 Node.js。只有删除 `runtime` 目录或在不含该目录的环境中运行命令行版时，才需要系统 Node.js。

没有系统 Node 时，也可以从模板目录用自带运行时执行命令行：

```powershell
.\runtime\node.exe .\run.js --input "D:\exports\群聊.json" --output "D:\reports\group"
```

QQNT 模式还需要 Python 3.11+。可以先用“环境与说明”页的“安装 QQNT 依赖”，或在 QQNT 页勾选“缺少依赖时自动安装”。

移动或分享时请保留整个模板目录。可以把 GUI 和 `run.js` 一起复制，但不能只复制 `.exe` 而丢掉 `lib`、`templates` 和 `vendor`。

重新编译 GUI：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\gui\build-gui.ps1
```

脚本使用 Windows 自带的 `csc.exe`，源文件是 `gui\GroupReportGUI.cs`，图标是 `gui\app.ico`。

## 最快用法

在 `group_report_template` 目录外运行也可以，路径按命令当前位置计算：

```powershell
node group_report_template\run.js `
  --input "D:\exports\群聊.json" `
  --output "D:\reports\群聊年度报告"
```

默认使用输入文件中最后出现消息的年份。想指定年份并同时生成 PDF：

```powershell
node group_report_template\run.js `
  --input "D:\exports\群聊.json" `
  --output "D:\reports\群聊年度报告-2026" `
  --year 2026 `
  --pdf
```

也可以进入目录使用 PowerShell 包装脚本：

```powershell
powershell -ExecutionPolicy Bypass -File .\run.ps1 --input "D:\exports\群聊.json" --output "D:\reports\group"
```

## 从 QQNT 本机数据库直接生成

QQNT 路线只适合处理你本人已登录、有权读取的账号数据。需要：

- Windows
- 已启动并登录的 QQNT
- 当前 QQ 正在使用的数据库目录，通常是 `<聊天消息保存位置>\<QQ号>\nt_qq\nt_db`
- Python 3.11 或更高版本

先在 QQ 的“设置 > 存储管理 > 保存位置”确认聊天消息目录。`--qq-db-dir` 必须指向当前运行中的 QQ 正在使用的 `nt_db`，不能指向旧备份。

### 一条命令导出并生成报告

```powershell
node group_report_template\run.js `
  --qqnt `
  --qq 你的QQ号 `
  --qq-db-dir "D:\QQData\你的QQ号\nt_qq\nt_db" `
  --qq-group 目标群号 `
  --output "D:\reports\群聊年度报告" `
  --pdf
```

这条命令会依次完成：

1. 调用内置 `qq_dump_db.exe` 读取当前 QQ 进程所需的数据库密钥。
2. 解密并恢复 `nt_msg.db` 等本地数据库。
3. 导出指定群的 JSON、图片和语音缓存到私有目录。
4. 自动把导出的 `chatpic`、`chatvoice` 交给报告分析器。
5. 生成 HTML/PDF，并执行统计、原文和隐私校验。

默认私有导出目录位于报告目录旁边：

```text
D:\reports\群聊年度报告\                          # 报告输出
D:\reports\群聊年度报告-private-qqnt-export\     # 原始 JSON、图片、语音，禁止公开分享
```

可用 `--qq-export-dir` 指定私有导出目录。成功运行后，内部 `_qqnt_work` 解密工作目录会自动删除；失败时会保留，供 `--qqnt-resume` 续跑。

想手工选成员名、主题和名场面时，可在第一次 QQNT 命令里加 `--init-config`。修改 `config.suggested.json` 后，用私有导出目录中的 JSON、`chatpic` 和 `chatvoice` 配合 `--input` 重建，就不必再次解密数据库。

### 只导出 JSON，之后再生成

一次导出多个群：

```powershell
node group_report_template\run.js `
  --qqnt `
  --qq 你的QQ号 `
  --qq-db-dir "D:\QQData\你的QQ号\nt_qq\nt_db" `
  --qq-group "111111,222222" `
  --output "D:\reports\group-draft" `
  --qqnt-export-only
```

程序会在私有导出目录的 `group\` 下生成 `群名-群号.json`。之后任选一个 JSON：

```powershell
node group_report_template\run.js `
  --input "D:\reports\group-draft-private-qqnt-export\group\群名-111111.json" `
  --media-dir "D:\reports\group-draft-private-qqnt-export\chatpic" `
  --audio-dir "D:\reports\group-draft-private-qqnt-export\chatvoice" `
  --output "D:\reports\group-111111" `
  --pdf
```

`--qqnt-export-only` 不传 `--qq-group` 时会导出当前账号的全部群聊。直接生成报告时必须用 `--qq-group` 指定一个群，避免无意间解密并导出其他会话。

### 断点续跑和临时隐私

- `--qqnt-resume`：复用上次失败时保留的 `_qqnt_work\output\<QQ号>`，从已解密页继续。
- `--qqnt-keep-temp`：成功后也保留解密工作目录，仅用于排查；其中的数据库、密钥映射和原始记录绝不能公开分享。
- `--qqnt-no-media`：不复制图片、语音、视频和文件，只导出文字 JSON。
- 不确定环境时先运行 `--qqnt-doctor`。
- 使用自己的 Python 时加 `--python "C:\path\to\python.exe"`。

## 私聊年度报告

私聊模式从 QQNT 的 `c2c` 导出读取本机账号与一个目标 QQ 的记录。命令行示例：

```powershell
.\runtime\node.exe .\run.js `
  --private `
  --qqnt `
  --qq 本机QQ号 `
  --target-qq 目标QQ号 `
  --qq-db-dir "D:\QQData\本机QQ号\nt_qq\nt_db" `
  --output "D:\reports\私聊年度报告" `
  --pdf
```

也可以读取已导出的私聊 JSON：

```powershell
.\runtime\node.exe .\run.js `
  --private `
  --input "D:\exports\c2c\联系人-目标QQ.json" `
  --output "D:\reports\私聊年度报告"
```

私聊报告使用中性模板，仅按 `direction=发/收` 表示“本机账号”和“对方账号”，不推断账号之间的关系。报告直接统计：

- 消息总量、发送方向、活跃日、覆盖日和每月分布
- 年度日历、星期、周度与 24 小时分布
- 连续会话、开启会话、换人回复间隔、连续消息和时间间隔
- 两个发送方向的文本、图片、语音、表情、文件、视频和引用数量
- 文字长度、高频词、重复短句与连续对话片段
- 图片、语音、本地媒体关联、年度首尾记录和月度时间线

报告公开数据不包含目标 QQ 号。原始私聊 JSON、图片和语音只写入私有导出目录。

可在配置中覆盖中性标签：

```json
{
  "private_labels": {
    "self": "本机账号",
    "other": "对方账号"
  }
}
```

## 推荐配置流程

完全不配置也能直接生成报告。想让报告更像“这个群”，建议跑两遍：

1. 先跑一次并生成配置骨架：

```powershell
node group_report_template\run.js `
  --input "D:\exports\群聊.json" `
  --output "D:\reports\group-draft" `
  --year 2026 `
  --media-dir "D:\exports\chatpic" `
  --audio-dir "D:\exports\chatvoice" `
  --init-config
```

2. 编辑 `D:\reports\group-draft\config.suggested.json`：
   - 如有需要，在 `public_display_names` 覆盖个别成员称呼；不填时使用原始昵称
   - 核对 `bot_internal_ids` / `human_internal_ids`
   - 修改 `topics`
   - 调整 `moments` 的标题、注释和入选消息
   - 挑选少量图片放进 `selected_images`
   - 填写 `forbidden_tokens`，例如不希望出现在公开版里的名字或号码

3. 用自己的配置生成正式版：

```powershell
node group_report_template\run.js `
  --input "D:\exports\群聊.json" `
  --output "D:\reports\group-final" `
  --year 2026 `
  --config "D:\reports\group-draft\config.suggested.json" `
  --media-dir "D:\exports\chatpic" `
  --audio-dir "D:\exports\chatvoice" `
  --pdf
```

`config.suggested.json` 和 `data\members_internal.json` 含真实 ID 与昵称，只留在本机，不要随报告发布。

## 参数

| 参数 | 说明 |
| --- | --- |
| `--input`, `-i` | 原始群聊或私聊 JSON；与 `--qqnt` 二选一 |
| `--private`, `--c2c` | 按私聊 JSON 的 `direction=发/收` 生成私聊年度报告 |
| `--target-qq` | 私聊 QQNT 模式的目标 QQ 号；不写入公开报告 |
| `--output`, `-o` | 输出目录，默认 `annual-group-report` |
| `--year` | 报告年份；省略时选择最后出现消息的年份 |
| `--config`, `-c` | 个性化配置 JSON |
| `--media-dir` | 图片目录，按聊天中的 32 位哈希文件名精确匹配 |
| `--audio-dir` | 语音目录，按聊天中的 32 位哈希文件名精确匹配 |
| `--pdf` | 调用本机 Edge/Chrome 生成 A4 PDF |
| `--browser` | 指定浏览器可执行文件路径 |
| `--anonymous-group` | 把群名替换为“一个群聊” |
| `--anonymous-members` | 把原始成员昵称替换为“群友 01、群友 02……”；默认关闭 |
| `--init-config` | 另存一份可编辑的配置骨架 |
| `--config-out` | 指定配置骨架输出路径 |
| `--qqnt` | 从当前 QQNT 本地数据库导出后直接生成报告 |
| `--qq` | 当前登录并运行的 QQ 号 |
| `--qq-db-dir` | 当前 QQ 使用的 `nt_qq\nt_db` 目录 |
| `--qq-group` | 数字群号；报告模式一次只填一个，导出模式可逗号分隔多个 |
| `--qq-export-dir` | QQNT 原始导出目录，默认在报告目录旁的 `*-private-qqnt-export` |
| `--qqnt-export-only` | 只导出原始 JSON/媒体，不生成报告 |
| `--qqnt-install-deps` | 安装内置导出器需要的 Python 包 |
| `--qqnt-install-python` | 尝试用 winget 安装 Python 3.12 并安装导出依赖 |
| `--qqnt-resume` | 从失败或中断留下的解密目录续跑 |
| `--qqnt-keep-temp` | 保留解密工作目录，只用于排查 |
| `--qqnt-no-media` | QQNT 导出时跳过图片、语音和文件 |
| `--qqnt-doctor` | 检查内置导出器、Python 和依赖 |
| `--python` | 指定 Python 3.11+ 可执行文件 |
| `--help`, `-h` | 显示帮助 |

## 输出目录

```text
output/
├─ report/                        # 可以单独打包分享
│  ├─ index.html                 # 离线 HTML 报告
│  ├─ assets/
│  │  ├─ style.css
│  │  ├─ app.js
│  │  └─ media/                  # 仅包含 selected_images 选中的图片
│  └─ 2026_群聊年度报告.pdf       # 群聊 PDF；私聊为 2026_私聊年度报告.pdf
├─ data/
│  ├─ report_data.json           # 报告使用的数据，默认包含成员昵称
│  ├─ members_internal.json      # 真实成员映射，禁止公开分享
│  └─ media_index.json           # 本地媒体关联索引
├─ analysis/
│  └─ validation.json            # 结构、隐私和原文出处校验
└─ config.suggested.json         # 使用 --init-config 时生成
```

对外分享时只发 `report/`。默认报告会显示原始群名和成员昵称；如果要做完全匿名版本，可同时使用 `--anonymous-group --anonymous-members`。分享前仍要人工打开 HTML 或 PDF 检查一遍，尤其是有精选对话和图片时。

## 支持的输入

### JSON 外层结构

支持：

- 顶层数组
- `{ "messages": [...] }`
- `{ "records": [...] }`
- `{ "data": [...] }`
- `{ "items": [...] }`
- `{ "list": [...] }`

JSON 输入模式不会读取数据库、ZIP、HTML 导出或分片 JSON；遇到这些格式需要先转换。若数据来自本机 QQNT，可以直接使用上面的 `--qqnt` 路线，无需手动转换数据库。

### 自动识别的字段

| 内容 | 自动尝试的字段 | 配置覆盖 |
| --- | --- | --- |
| 时间 | `time`, `timestamp`, `datetime`, `date`, `created_at`, `sent_at` | `field_map.time` |
| 稳定成员 ID | `sender_qq`, `sender_id`, `user_id`, `uin`, `qq`, `from_uid`, `member_id`, `author_id`, `uid` | `field_map.sender_id` |
| 昵称 | `sender`, `nickname`, `sender_name`, `user_name`, `name`, `from`, `display_name`, `author` | `field_map.sender_name` |
| 正文 | `contents`, `content`, `message`, `messages`, `body`, `text`, `msg` | `field_map.content` |

时间支持：

- `2026-08-18 12:30:00`
- `2026/8/18 12:30`
- `2026-08-18`
- Unix 秒或毫秒数字，以及对应的纯数字字符串
- 带 `Z` 或 `+08:00` 的 ISO 时间

数字时间戳和带时区时间会按运行机器的本地时区转换；不带时区的字符串按原字面时间保留。

正文支持：

- 纯字符串
- `["文本", "消息内容"]` 这类二元数组
- `["图片", "300x200 32位哈希.png"]`
- `["语音", "12秒"]`
- `{ "type": "text", "text": "消息内容" }` 这类对象块

`sender` 或 `author` 是 `{ "id": "...", "name": "..." }` 对象时也能识别。

字段名完全不同的时候，在配置里写：

```json
{
  "field_map": {
    "time": "createdTime",
    "sender_id": "memberUin",
    "sender_name": "displayName",
    "content": "messageBody"
  }
}
```

## 配置说明

### 展示与成员

```json
{
  "group_name": "我们的小群",
  "theme_sentence": "这一年，群里的日常都留在这一册。",
  "public_display_names": {
    "M01": "小A",
    "M02": "小B"
  },
  "anonymous_members": false,
  "human_internal_ids": ["id:123456"],
  "bot_internal_ids": ["id:900001"],
  "bot_name_patterns": ["bot", "机器人", "助手", "管家"],
  "profile_min_messages": 10,
  "max_profiles": 12
}
```

- `M01` 这类公共编号由程序按发言量生成。
- 默认展示成员在聊天记录中的最新昵称；`public_display_names` 可以覆盖个别称呼。
- 只有把 `anonymous_members` 设为 `true` 或传入 `--anonymous-members` 时，才改用“群友 01、群友 02……”。
- 名字以 `bot`、机器人、助手、管家开头的账号会被候选识别为机器人。
- 自动识别可能误判，最可靠的方法是使用 `--init-config` 后人工校正 `human_internal_ids` 和 `bot_internal_ids`。

### 主题

不填 `topics` 时，程序从高频词里自动生成 6 个主题。自动主题适合先看个大概，想要准确语义时建议手工写：

```json
{
  "topics": {
    "游戏": ["开黑", "抽卡", "上分"],
    "吃饭": ["早饭", "晚饭", "烧烤", "奶茶"]
  }
}
```

### 名场面

名场面必须指向原始记录，不能手写一条不存在的台词。`source_index` 是原始 JSON 数组从 0 开始的记录序号；发言时间、发言人和正文会从原文重新读取。

```json
{
  "moments": [
    {
      "title": "新年快乐接力",
      "badge": "8 人接力",
      "note": "零点后，大家接连说出同一句话。",
      "messages": [
        { "source_index": 60584 },
        { "source_index": 60585 },
        { "source_index": 60586 }
      ]
    }
  ]
}
```

如果额外写了 `text`，它必须与原始正文完全一致，否则程序会直接报错。想表达解读或补充，不要改聊天原文，把话写在 `title`、`badge` 或 `note` 里。

### 精选图片

直接把整个图片目录搬进报告会很长，也可能带出不该公开的截图。默认不复制图片，只复制下面明确列出的文件：

```json
{
  "selected_images": [
    {
      "file_name": "6f1c...e2.png",
      "title": "这张图一出来大家就知道下一句是什么",
      "caption": "群聊里被反复拿来接话的一张图。",
      "category": "群表情"
    }
  ]
}
```

`file_name` 必须是 `--media-dir` 下的文件名，不允许通过 `..` 跳出该目录。Windows 上程序会用 System.Drawing 重新编码 JPG、PNG、BMP，以去掉常见 EXIF 元数据；GIF、WebP 和未知格式会保留原文件，需要自己复核。

### 隐私词表

```json
{
  "forbidden_tokens": [
    "真实姓名",
    "手机号",
    "不愿公开的昵称"
  ]
}
```

校验器会检查 `report/` 下的 HTML、JSON、JS、CSS 和文本。命中任意一个词就会让校验失败。自动检查不能替代人工审阅，尤其是自由聊天原文和图片。

### 其余可覆盖文案

- `blocked_phrases`：排除不想进入自动热梗的词
- `bot_roles`：给机器人写更准确的角色
- `member_profiles`：覆盖某个公共编号的 `title`、`summary`、`signature_phrase`
- `annual_keywords`：覆盖年度关键词卡片
- `summary_headline`、`summary_text`、`summary_privacy`：年度结尾文案
- `coverage_end`：手动指定统计截止日期，通常不需要填

完整空配置见 [config.example.json](config.example.json)。

## 可能遇到的问题与解决方案

更完整的按场景排查、辅助安装步骤和 Issue 所需信息见 [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)。GitHub 发布前检查约定见 [docs/GITHUB_RELEASE.md](docs/GITHUB_RELEASE.md)。

| 问题 | 常见表现 | 可行方案 |
| --- | --- | --- |
| 没有 Python | `--qqnt-doctor` 显示 Python 不可用 | GUI 点击“辅助安装 Python”，或执行 `--qqnt-install-python`；winget 不可用时按引导从 python.org 安装，没有 Python 仍可走纯 JSON 模式 |
| Python 依赖缺失 | 提示 `cryptography`、`sqlalchemy` 等无法导入 | 运行 `node run.js --qqnt-install-deps`，或按提示用 pip 安装自带 `requirements.txt` |
| QQ 未运行或密钥不匹配 | 没有找到 QQ 主进程、扫描超时、解密失败 | 启动并登录要导出的 QQ；确认 `--qq` 和 `--qq-db-dir` 都属于当前账号 |
| 找不到或选错 `nt_db` | 提示 `nt_db` 不是目录、找不到 `nt_msg.db` | GUI 填写 QQ 后点击“查找 nt_db”；失败时从 QQ 设置 > 存储管理 > 保存位置找到 `<路径>\<QQ号>\nt_qq\nt_db`，不要选单个 `.db` 或旧备份 |
| 更新 QQ 后提取失效 | `qq_dump_db.exe` 或表结构不兼容 | 本项目内置版本已验证到 QQNT 9.9.38-55173；更新 QQ 后可能需要更新导出器，或先用其他工具导出 JSON |
| 数据库路径含中文 | 外部解密程序无法读取路径 | 内置脚本会在 ASCII 临时目录创建 PowerShell 联接；仍需允许 PowerShell 创建目录联接 |
| 多个群无法确定报告对象 | 提示导出得到多个群聊 JSON | 报告模式加 `--qq-group 群号`；多群先加 `--qqnt-export-only`，再逐份 `--input` |
| 私聊目标 QQ 找不到 | QQNT 导出结束后没有匹配私聊 JSON | 确认目标 QQ 是当前账号的联系人，并核对 `--target-qq`；导出模式会在 `c2c\` 下查找 `*-目标QQ.json` |
| 私聊出现未归类记录 | `direction` 不是“发”或“收” | 记录计入总量和月度统计，但不强行归给任何一方；在报告中标为未归类 |
| 私聊目标 QQ 是否公开 | 报告可能包含目标 QQ | 私聊模板只显示“本机账号 / 对方账号”；校验器会检查公开报告不含 `--target-qq` |
| 导出中断需要继续 | 解密临时目录被保留 | 保持原 `--qq-export-dir` 不变，在原命令加 `--qqnt-resume`；不同导出目录无法复用 |
| 临时目录含解密数据库 | 失败目录或使用 `--qqnt-keep-temp` 后出现 `_qqnt_work` | 只用于续跑或排查；确认不需要后手动删除，绝不能进入分享包或代码仓库 |
| QQNT 图片缓存未命中 | 有图片消息，但 `chatpic` 文件较少 | 保持 QQ 原缓存目录存在；数据只保留 URL 时程序不会联网下载，也不会用相似文件猜配 |
| QQNT 语音是 SILK | 能统计时长，但无法直接转写成文字 | 保留 SILK 原文件作为本地存档；需要文字时另接本地转码/ASR，不上传私人语音 |
| JSON 结构不同 | 提示无法识别输入 JSON | 先包成顶层数组，或放进 `messages` / `records` / `data` / `items` / `list` |
| 字段名不同 | 有记录但没消息、没作者或全被当成系统 | 用 `field_map` 指定时间、ID、昵称和正文；转换后的 JSON 保持 UTF-8 |
| 文件编码不是 UTF-8 | JSON 解析报乱码或控制字符错误 | 用编辑器另存为 UTF-8；程序会自动去掉 UTF-8 BOM，但不自动猜 GBK |
| 时间戳是数字字符串 | 被忽略或时间不对 | 当前已支持 10 位秒和 13 位毫秒；混合格式时先在预处理阶段统一成 ISO 时间 |
| 跨时区导出 | 月初或年末消息落到相邻日期 | 数字时间戳按本机时区解释；在导出目标时区运行，或预处理成明确带 `+08:00` 的时间 |
| 没有稳定成员 ID | 改一次昵称就被算成新成员 | 程序优先用 `sender_qq` / `uid` 等稳定 ID；没有 ID 时只能按昵称分组，最好在中间 JSON 中补上稳定 ID |
| 机器人识别不准 | 人类被当成机器人，或机器人混进群友 | 用 `--init-config` 生成骨架，人工调整 `human_internal_ids`、`bot_internal_ids`；可同时用公共编号指定 |
| 输入只有机器人 | 群友图表为空 | 程序会生成空态页而不崩溃；这类输入仍可看机器人、月度与系统记录 |
| 图片目录对不上 | 本地图片文件数为 0 | 确认 JSON 中保留了 32 位哈希文件名，并用 `--media-dir` 指向实际目录；程序不会猜配相似文件名 |
| 图片只有 URL | 报告不放图，且不会联网下载 | 先把确认可公开的图片手动下载到本地目录，再按哈希文件名关联；模板默认不请求网络 |
| 语音没有转写 | 只有语音条数、发送者和时长 | 当前不内置语音识别；可继续使用语音统计，或另做本地转写后扩展渲染器，不建议上传私人语音 |
| 语音时长识别不到 | 中位时长为 0 | JSON 中的语音值需要类似 `12秒`、`12″` 或 `12"`；其他格式可在预处理阶段规范化 |
| 热梗误选或不合适 | 出现冒犯词、私人称呼或普通口头禅 | 默认有基础黑名单，再用 `blocked_phrases` 补词；正式报告优先手写 `moments` |
| 图片带 EXIF 或隐私截图 | 自动清理后仍有风险 | 只选少量已复核图片；JPG/PNG/BMP 会重编码，GIF/WebP 需人工处理；不要用原图目录整体打包 |
| 群名也属于隐私 | 文件名直接出现在封面 | 加 `--anonymous-group`，或在配置中写一个公开版群名 |
| 成员昵称不想显示 | 报告默认使用聊天中的最新昵称 | 加 `--anonymous-members`，或在配置中设 `"anonymous_members": true`；也可用 `public_display_names` 只替换个别人 |
| 聊天原文含敏感信息 | 自动热梗示例或手写片段带出私事 | 用 `blocked_phrases` 排除，手写 `moments`，在 `forbidden_tokens` 加入具体词，并人工检查最终页面 |
| 文件特别大 | JSON 解析占用较多内存、速度慢 | 当前实现把输入读入内存；几百 MB 以内通常可用，更大的文件建议按年或按月预先拆成单年 JSON |
| 无法生成 PDF | 提示找不到浏览器或 Headless 打印失败 | 程序会自动检查标准路径、注册表 App Paths 和 PATH，并使用纯英文临时目录尝试 `--headless=new` / `--headless`；仍失败时按日志用 `--browser` 指定路径，HTML 已生成不会丢 |
| 中文 PDF 字体不一致 | 打印后字形变了 | HTML 优先使用 Microsoft YaHei、PingFang SC、Noto Sans CJK；在不同系统打印前预览一次 |
| PowerShell 脚本被禁止 | `npm.ps1` 或 `.ps1` 无法执行 | 直接运行 `node run.js`；需要包装脚本时用 `powershell -ExecutionPolicy Bypass -File run.ps1 ...` |
| 页面看起来太空 | 图片、名场面或群友数量很少 | 这是数据本身较少；可以用配置补充 `moments`、`selected_images` 和文案，但不要编造事件 |
| 分享后才发现泄漏 | 配置、原始 JSON 或内部映射一起打包 | 只分享 `report/`；不要分享 `data/members_internal.json`、`config.suggested.json` 或原始导出 |

## 自动校验

每次生成都会写 `analysis/validation.json`，主要检查：

- 年度总量 = 群友 + 机器人 + 系统
- 月度合计与时间线合计 = 年度总量
- 本地 CSS、脚本和精选图片存在
- HTML 不引用外部 HTTP 资源
- 公开文本未命中 `forbidden_tokens`
- 公开报告未出现数字内部 ID 或本机绝对路径
- 名场面的时间、发言人和正文能一一回到原始 JSON
- 生成 PDF 时检查文件、页数、A4 尺寸和中文文本提取

校验全部通过不代表内容一定适合公开。姓名、地址、二维码、人脸和私密截图仍需要人工确认。

## GitHub 发布准备

已经包含：

- `.github/workflows/build.yml`：Windows 上执行语法检查、QQNT 环境检查、编译 GUI、打包 ZIP 并上传 artifact
- `.github/ISSUE_TEMPLATE/bug_report.yml`：要求问题报告提供环境并提醒脱敏
- `docs/GITHUB_RELEASE.md`：版本、测试矩阵、发行包、SmartScreen、许可和 Release 文案检查表
- `docs/TROUBLESHOOTING.md`：无 Python、找不到 `nt_db`、QQ 版本变化、权限、媒体、PDF 和隐私问题

发布前请先读 `docs/GITHUB_RELEASE.md`，不要提交私人导出、配置骨架、报告、截图或临时数据库。

## 设计边界

- 报告生成和 QQNT 数据库提取均在本地运行，不调用云端模型，也不上传聊天、图片或语音。
- `--qqnt-install-deps` 只访问 Python 包源；`--qqnt-install-python` 还会调用 winget 下载 Python。两者都不上传聊天，但都需要用户主动联网执行。
- QQNT 导出依赖当前运行进程和数据库版本。内置导出器来自随项目提供的 QQNT_CHLExport，已验证范围以其 README 为准，不代表所有 QQNT 版本永久兼容。
- 解密出的数据库、JSON、图片和语音只放在私有导出目录；公开分享包只应从 `report/` 取。
- 自动热梗、自动主题和自动机器人分类只是候选，不会理解反讽、圈内黑话和私人关系；准确结果主要靠一次人工配置。
- 报告不分析依恋类型、人格或关系质量，也不根据消息数量给感情排名。
- 私聊模板只依据发送方向统计本机账号与对方账号，不推断双方关系；报告正文不输出关系假设或解释性免责声明。
- `moments` 只接收能通过 `source_index` 回溯到原始记录的发言，避免补写不存在的剧情。
- 所有成员公开编号按发言量生成，只用于展示，不代表人物重要性排名。

## 内置 QQNT 导出器来源与许可

`vendor/qqnt-exporter/` 打包自 [CRClangMC/QQNT_CHLExport](https://github.com/CRClangMC/QQNT_CHLExport) 的 `main` 快照，已经去除 Python 缓存文件，源代码本身保持原样。其目录内保留：

- `LICENSE`：QQNT_CHLExport 的 MIT 许可
- `README.md`：原项目原理、版本和使用说明
- `qq_dump_db/README.md`：随附数据库密钥提取工具的来源说明

QQNT 导出器及其第三方组件分别遵循各自许可；报告模板只负责编排调用、传入群号、发现输出文件、衔接媒体目录和生成年度报告。

完整的 QQNT_CHLExport、qq_dump_db 和 Node.js 来源与许可说明见 `THIRD_PARTY_NOTICES.md`，本地快照说明见 `vendor/qqnt-exporter/UPSTREAM.md`。

## 扩展方向

后续可以在这个模板上增加：

1. 本地模型或本地转写器生成的候选配置，只写 `config.json`，仍然不上传原文。
2. 更多导出格式适配器，把其他聊天数据库、HTML、邮箱归档转换成统一中间 JSON。
3. 超大数据流式分析，按年读取或使用 SQLite 中间库。
4. 主题皮肤，只替换 `templates/assets/style.css`。
5. 更多本地媒体格式的重编码器。

最稳妥的扩展方式是保持三层分离：

```text
输入适配器 -> 统一记录与 analyze.js -> report_data.json -> render-report.js
```

这样任意聊天导出只需要新增输入适配器，报告排版和隐私校验仍可复用。

## 许可证

本项目自身代码采用 MIT License，见 `LICENSE`。`vendor/qqnt-exporter` 和 `runtime` 中的第三方组件分别遵循其目录内附带的许可。
