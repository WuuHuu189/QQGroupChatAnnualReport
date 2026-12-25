# Changelog

## 1.4.2 - 2026-12-25

### Fixed

- Prevented Windows `EBUSY` errors while removing Edge's temporary profile after PDF creation from being reported as report-generation failure.
- Temporary PDF workspace cleanup is now retried with bounded delays and remains best-effort, so a PDF that was copied successfully is never turned into a failed task.
- Added Chromium flags that disable background mode, crash reporters, component updates and first-run tasks, reducing lingering Edge child processes.

## 1.4.1 - 2026-12-25

### Fixed

- PDF printing now uses an ASCII temporary directory and copies the finished PDF to the selected output path, avoiding Headless Chromium path failures.
- Browser discovery now checks standard Edge/Chrome locations, Windows App Paths, PATH and per-user installs.
- PDF printing retries both `--headless=new` and legacy `--headless`, accepts a valid PDF even when the browser exits unusually, and reports the browser path, modes and exit reason on failure.
- GUI failure dialogs now clearly distinguish an HTML-success/PDF-failure state and direct users to the detailed log.

## 1.4.0 - 2026-12-25

### Added

- QQNT one-click private-chat extraction for the current account and one target QQ.
- Dedicated neutral private-chat annual report template with message direction, time, sessions, response intervals, content types, text lengths, media, tokens, repeated phrases, dialogues and monthly timelines.
- Private report validation for direction totals, monthly totals, dialogue provenance, target-QQ privacy and PDF output.
- New GUI “私聊 · QQNT 提取” tab and updated group/private tab titles.

### Changed

- GUI tab names now distinguish group QQNT, private QQNT, group JSON and environment guidance.
- Private reports use neutral labels “本机账号 / 对方账号” and make no assumptions about the account relationship.

## 1.3.0 - 2026-12-19

### Changed

- Redesigned the Windows GUI with a softer, lower-saturation palette, rounded inputs, buttons and cards, and a clearer visual hierarchy.
- Added a prominent `nt_db` location guide on the QQNT page with the full QQ settings path and directory format.
- Updated the default QQNT layout so the database instructions, helper actions and privacy notes are easier to scan.

### Fixed

- Windows Python discovery now prefers the interpreter already selected in PATH before the system `py` launcher, avoiding mismatches with environment-installed dependencies.
- The Windows GitHub Actions workflow now explicitly checks the `actions/setup-python` interpreter.

## 1.2.0 - 2026-12-19

### Added

- Native Windows WinForms GUI for JSON and QQNT report generation.
- Bundled Node.js v22.13.1 Windows x64 runtime with official license and hash provenance.
- Bundled QQNT_CHLExport snapshot and attribution for local QQNT extraction.
- `--qqnt` one-command extraction and report pipeline.
- QQNT resume, export-only, no-media, environment doctor and dependency installation options.
- GUI “辅助安装 Python” using winget, plus manual Python download guidance.
- GUI “查找 nt_db” with standard locations, exact QQ filtering and candidate selection.
- Detailed troubleshooting, GitHub release checklist, issue template and Windows CI workflow.
- Member anonymity is opt-in; reports use original group names and member nicknames by default.

### Fixed

- PDF page layout now uses three member cards per row in print mode.
- QQNT and generic analyzer handle empty months, bot-only data, custom fields and timezone-aware timestamps.
- GUI build can stage an update when the previous GUI process is still running.
- Python child processes force UTF-8 output to preserve Chinese logs in the GUI.

### Known constraints

- QQNT extraction is Windows-only and requires Python 3.11+.
- QQNT compatibility depends on the QQ version and the bundled exporter.
- No local ASR is included for SILK voice messages.
- Reports use original nicknames by default and must be reviewed before public sharing.
