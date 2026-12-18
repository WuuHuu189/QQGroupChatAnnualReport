using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

[assembly: AssemblyTitle("群聊年度报告生成器")]
[assembly: AssemblyDescription("从聊天 JSON 或本机 QQNT 数据库生成群聊年度报告")]
[assembly: AssemblyProduct("群聊年度报告生成器")]
[assembly: AssemblyVersion("1.2.0.0")]
[assembly: AssemblyFileVersion("1.2.0.0")]

namespace GroupReportGui
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [STAThread]
        private static void Main(string[] args)
        {
            try
            {
                SetProcessDPIAware();
            }
            catch
            {
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm(args));
        }
    }

    internal sealed class MainForm : Form
    {
        private static readonly Color Ink = Color.FromArgb(23, 22, 43);
        private static readonly Color Paper = Color.FromArgb(255, 249, 237);
        private static readonly Color White = Color.FromArgb(255, 254, 250);
        private static readonly Color Lime = Color.FromArgb(199, 255, 74);
        private static readonly Color Indigo = Color.FromArgb(79, 93, 255);
        private static readonly Color Coral = Color.FromArgb(255, 100, 100);
        private static readonly Color Muted = Color.FromArgb(105, 102, 122);
        private static readonly Font UiFont = new Font("Microsoft YaHei UI", 9F);

        private readonly string appDir;
        private readonly string runJs;

        private TextBox txtJsonInput;
        private TextBox txtJsonOutput;
        private TextBox txtJsonConfig;
        private TextBox txtJsonMedia;
        private TextBox txtJsonAudio;
        private TextBox txtJsonYear;
        private CheckBox chkJsonAnonymous;
        private CheckBox chkJsonPdf;
        private CheckBox chkJsonInitConfig;
        private CheckBox chkJsonOpenReport;

        private TextBox txtQq;
        private TextBox txtQqDb;
        private TextBox txtQqGroup;
        private TextBox txtQqOutput;
        private TextBox txtQqExportDir;
        private TextBox txtPython;
        private CheckBox chkQqAnonymous;
        private CheckBox chkQqPdf;
        private CheckBox chkQqInitConfig;
        private CheckBox chkQqInstallDeps;
        private CheckBox chkQqResume;
        private CheckBox chkQqNoMedia;
        private CheckBox chkQqKeepTemp;
        private CheckBox chkQqOpenReport;

        private Button btnGenerateJson;
        private Button btnGenerateQq;
        private Button btnExportOnly;
        private Button btnQqDoctor;
        private Button btnInstallDeps;
        private Button btnInstallPython;
        private Button btnFindDb;
        private Button btnPythonDownload;
        private Button btnNodeCheck;
        private Button btnStop;
        private Button btnOpenOutput;
        private Label lblStatus;
        private ProgressBar progress;
        private TextBox txtLog;

        private Process runningProcess;
        private string currentTaskMode;
        private string currentOpenDirectory;
        private string currentOpenHtml;
        private bool currentOpenReportRequested;

        public MainForm(string[] args)
        {
            appDir = AppDomain.CurrentDomain.BaseDirectory;
            runJs = Path.Combine(appDir, "run.js");

            Text = "群聊年度报告生成器";
            ClientSize = new Size(940, 760);
            MinimumSize = new Size(900, 720);
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Paper;
            Font = UiFont;
            AutoScaleMode = AutoScaleMode.Dpi;
            try
            {
                Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
            catch
            {
            }

            Panel header = BuildHeader();
            TabControl tabs = BuildTabs();
            Panel footer = BuildFooter();
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--tab=qqnt") tabs.SelectedIndex = 0;
                if (args[i] == "--tab=json") tabs.SelectedIndex = 1;
                if (args[i] == "--tab=env") tabs.SelectedIndex = 2;
            }

            Controls.Add(tabs);
            Controls.Add(footer);
            Controls.Add(header);

            FormClosing += OnFormClosing;
            Shown += delegate
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                if (String.IsNullOrEmpty(txtJsonOutput.Text))
                {
                    txtJsonOutput.Text = Path.Combine(desktop, "群聊年度报告");
                }
                if (String.IsNullOrEmpty(txtQqOutput.Text))
                {
                    txtQqOutput.Text = Path.Combine(desktop, "群聊年度报告-QQNT");
                }
                AppendLog("就绪。JSON 模式可直接生成；QQNT 模式需要 Windows、已登录 QQ 和 Python 3.11+。");
                SetBusy(false);
            };
        }

        private Panel BuildHeader()
        {
            Panel header = new Panel();
            header.Dock = DockStyle.Top;
            header.Height = 78;
            header.BackColor = Ink;

            Label title = new Label();
            title.Text = "群聊年度报告";
            title.ForeColor = White;
            title.Font = new Font("Microsoft YaHei UI", 20F, FontStyle.Bold);
            title.AutoSize = true;
            title.Location = new Point(24, 13);
            header.Controls.Add(title);

            Label sub = new Label();
            sub.Text = "从 JSON 或本机 QQNT 数据库生成年度纪念册";
            sub.ForeColor = Color.FromArgb(184, 182, 205);
            sub.Font = new Font("Microsoft YaHei UI", 9.5F);
            sub.AutoSize = true;
            sub.Location = new Point(27, 51);
            header.Controls.Add(sub);

            Label badge = new Label();
            badge.Text = "LOCAL · PRIVATE";
            badge.ForeColor = Ink;
            badge.BackColor = Lime;
            badge.Font = new Font("Segoe UI", 8.5F, FontStyle.Bold);
            badge.AutoSize = true;
            badge.Padding = new Padding(8, 4, 8, 4);
            badge.Location = new Point(790, 24);
            header.Controls.Add(badge);
            return header;
        }

        private TabControl BuildTabs()
        {
            TabControl tabs = new TabControl();
            tabs.Dock = DockStyle.Fill;
            tabs.Font = UiFont;
            tabs.Padding = new Point(18, 6);

            TabPage jsonPage = new TabPage("从聊天 JSON 生成");
            jsonPage.BackColor = Paper;
            BuildJsonPage(jsonPage);

            TabPage qqPage = new TabPage("QQNT 一键提取");
            qqPage.BackColor = Paper;
            BuildQqntPage(qqPage);

            TabPage envPage = new TabPage("环境与说明");
            envPage.BackColor = Paper;
            BuildEnvironmentPage(envPage);

            tabs.TabPages.Add(qqPage);
            tabs.TabPages.Add(jsonPage);
            tabs.TabPages.Add(envPage);
            return tabs;
        }

        private void BuildJsonPage(Panel page)
        {
            int y = 18;
            txtJsonInput = AddPathRow(page, "群聊 JSON", ref y, false, "JSON 文件|*.json|所有文件|*.*");
            txtJsonOutput = AddPathRow(page, "报告输出目录", ref y, true, null);
            txtJsonConfig = AddPathRow(page, "配置文件（可选）", ref y, false, "JSON 配置|*.json|所有文件|*.*");
            txtJsonMedia = AddPathRow(page, "图片目录（可选）", ref y, true, null);
            txtJsonAudio = AddPathRow(page, "语音目录（可选）", ref y, true, null);

            Label yearLabel = MakeLabel("报告年份", 28, y + 5, 120);
            page.Controls.Add(yearLabel);
            txtJsonYear = MakeTextBox(158, y, 100);
            txtJsonYear.Anchor = AnchorStyles.Top | AnchorStyles.Left;
            page.Controls.Add(txtJsonYear);
            Label yearHint = MakeHint("留空则使用 JSON 中最后出现消息的年份", 270, y + 5);
            page.Controls.Add(yearHint);

            y += 42;
            chkJsonAnonymous = MakeCheck("群名匿名化", 158, y, false);
            chkJsonPdf = MakeCheck("生成 PDF", 292, y, true);
            chkJsonInitConfig = MakeCheck("生成配置骨架", 410, y, false);
            chkJsonOpenReport = MakeCheck("完成后打开报告", 545, y, true);
            page.Controls.Add(chkJsonAnonymous);
            page.Controls.Add(chkJsonPdf);
            page.Controls.Add(chkJsonInitConfig);
            page.Controls.Add(chkJsonOpenReport);

            y += 48;
            btnGenerateJson = MakePrimaryButton("生成年度报告", 158, y, 170);
            btnGenerateJson.Click += delegate { RunJsonReport(); };
            page.Controls.Add(btnGenerateJson);

            Button clear = MakeSecondaryButton("清空日志", 342, y, 105);
            clear.Click += delegate { txtLog.Clear(); };
            page.Controls.Add(clear);

            Label note = new Label();
            note.Text = "默认使用群里的原始成员昵称，默认不复制图片。\r\n只有配置里 selected_images 明确列出的图片会进入公开报告。";
            note.ForeColor = Muted;
            note.AutoSize = true;
            note.Location = new Point(158, y + 55);
            page.Controls.Add(note);
        }

        private void BuildQqntPage(Panel page)
        {
            int y = 14;
            txtQq = AddTextRow(page, "当前 QQ 号", ref y, "仅填数字");
            txtQqDb = AddPathRow(page, "nt_db 目录", ref y, true, null);
            txtQqGroup = AddTextRow(page, "目标群号", ref y, "直接生成报告时必填");
            txtQqOutput = AddPathRow(page, "报告输出目录", ref y, true, null);
            txtQqExportDir = AddPathRow(page, "私有导出目录", ref y, true, null);
            txtPython = AddPathRow(page, "Python 路径", ref y, false, "python.exe|python.exe|所有文件|*.*");

            chkQqAnonymous = MakeCheck("群名匿名化", 158, y, false);
            chkQqPdf = MakeCheck("生成 PDF", 286, y, true);
            chkQqInitConfig = MakeCheck("生成配置骨架", 400, y, false);
            chkQqInstallDeps = MakeCheck("缺少依赖时自动安装", 535, y, false);
            chkQqOpenReport = MakeCheck("完成后打开", 690, y, true);
            page.Controls.AddRange(new Control[] {
                chkQqAnonymous, chkQqPdf, chkQqInitConfig, chkQqInstallDeps, chkQqOpenReport
            });

            y += 35;
            chkQqResume = MakeCheck("续跑上次中断任务", 158, y, false);
            chkQqNoMedia = MakeCheck("不导出媒体", 340, y, false);
            chkQqKeepTemp = MakeCheck("保留解密临时目录（仅排查）", 468, y, false);
            page.Controls.Add(chkQqResume);
            page.Controls.Add(chkQqNoMedia);
            page.Controls.Add(chkQqKeepTemp);

            y += 42;
            btnGenerateQq = MakePrimaryButton("提取并生成报告", 158, y, 150);
            btnGenerateQq.Click += delegate { RunQqntReport(false); };
            btnExportOnly = MakeSecondaryButton("只导出 JSON / 媒体", 318, y, 140);
            btnExportOnly.Click += delegate { RunQqntReport(true); };
            btnQqDoctor = MakeSecondaryButton("检查环境", 468, y, 95);
            btnQqDoctor.Click += delegate { RunDoctor(); };
            btnFindDb = MakeSecondaryButton("查找 nt_db", 573, y, 105);
            btnFindDb.Click += delegate { LocateNtDb(); };
            btnInstallPython = MakeSecondaryButton("辅助安装 Python", 688, y, 145);
            btnInstallPython.Click += delegate { ConfirmInstallPython(); };
            page.Controls.Add(btnGenerateQq);
            page.Controls.Add(btnExportOnly);
            page.Controls.Add(btnQqDoctor);
            page.Controls.Add(btnFindDb);
            page.Controls.Add(btnInstallPython);

            Label privacy = new Label();
            privacy.Text = "原始 JSON、图片和语音只写入私有导出目录，不会自动复制到 report/。\r\n续跑失败任务时请保持私有导出目录不变。保留临时目录后必须人工清理。";
            privacy.ForeColor = Muted;
            privacy.AutoSize = true;
            privacy.Location = new Point(158, y + 54);
            page.Controls.Add(privacy);
        }

        private void BuildEnvironmentPage(Panel page)
        {
            Label title = new Label();
            title.Text = "运行前检查";
            title.Font = new Font("Microsoft YaHei UI", 13F, FontStyle.Bold);
            title.ForeColor = Ink;
            title.AutoSize = true;
            title.Location = new Point(28, 22);
            page.Controls.Add(title);

            Label text = new Label();
            text.Text =
                "JSON 模式\r\n" +
                "• 标准 Windows 包已附带 runtime\\node.exe；若该文件缺失，则需要 Node.js 18+。\r\n" +
                "• 推荐先“生成配置骨架”，改好展示名、机器人和名场面后再生成正式版。\r\n\r\n" +
                "QQNT 模式\r\n" +
                "• 只支持 Windows，并且需要当前已登录的 QQ 与 Python 3.11+。\r\n" +
                "• 没有 Python 时点击“辅助安装 Python”，会尝试用 winget 安装 Python 3.12 和导出依赖。\r\n" +
                "• nt_db 应指向 ...\\nt_qq\\nt_db，不要指向单个 .db 或旧备份；可点击“查找 nt_db”。\r\n" +
                "• 已有 Python 但缺依赖时，点击“安装导出依赖”；安装依赖只访问包源，不上传聊天。\r\n" +
                "• 内置导出器有 QQ 版本适配范围；更新 QQ 后若解密失败，可改用 JSON 输入。\r\n\r\n" +
                "隐私\r\n" +
                "• 只处理本人有权读取的账号和数据。\r\n" +
                "• 对外分享只取 report 文件夹；不要分享私有导出目录、配置骨架或成员映射。";
            text.ForeColor = Color.FromArgb(68, 66, 88);
            text.Font = new Font("Microsoft YaHei UI", 9.5F);
            text.AutoSize = true;
            text.Location = new Point(30, 62);
            page.Controls.Add(text);

            btnNodeCheck = MakeSecondaryButton("检查 Node.js", 30, 330, 135);
            btnNodeCheck.Click += delegate { CheckNodeAndLog(); };
            page.Controls.Add(btnNodeCheck);

            btnInstallDeps = MakeSecondaryButton("安装导出依赖", 180, 330, 150);
            btnInstallDeps.Click += delegate { RunInstallDependencies(); };
            page.Controls.Add(btnInstallDeps);

            Button manual = MakeSecondaryButton("打开使用说明", 345, 330, 135);
            manual.Click += delegate { OpenFile(Path.Combine(appDir, "README.md")); };
            page.Controls.Add(manual);

            btnPythonDownload = MakeSecondaryButton("打开 Python 下载", 495, 330, 160);
            btnPythonDownload.Click += delegate { OpenFileOrUrl("https://www.python.org/downloads/windows/"); };
            page.Controls.Add(btnPythonDownload);
        }

        private Panel BuildFooter()
        {
            Panel footer = new Panel();
            footer.Dock = DockStyle.Bottom;
            footer.Height = 202;
            footer.BackColor = White;
            footer.Padding = new Padding(16);

            lblStatus = new Label();
            lblStatus.Text = "就绪";
            lblStatus.ForeColor = Ink;
            lblStatus.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblStatus.AutoSize = true;
            lblStatus.Location = new Point(18, 14);
            footer.Controls.Add(lblStatus);

            progress = new ProgressBar();
            progress.Style = ProgressBarStyle.Marquee;
            progress.MarqueeAnimationSpeed = 28;
            progress.Location = new Point(705, 8);
            progress.Size = new Size(105, 18);
            progress.Anchor = AnchorStyles.Top | AnchorStyles.Right;
            progress.Visible = false;
            footer.Controls.Add(progress);

            btnStop = MakeSecondaryButton("停止", 820, 4, 46);
            btnStop.Anchor = AnchorStyles.Top | AnchorStyles.Right;
            btnStop.Click += delegate { StopRunningTask(); };
            footer.Controls.Add(btnStop);

            btnOpenOutput = MakeSecondaryButton("打开输出目录", 667, 34, 105);
            btnOpenOutput.Anchor = AnchorStyles.Top | AnchorStyles.Right;
            btnOpenOutput.Click += delegate { OpenDirectory(currentOpenDirectory); };
            footer.Controls.Add(btnOpenOutput);

            Label logLabel = MakeLabel("运行日志", 18, 45, 90);
            logLabel.ForeColor = Muted;
            footer.Controls.Add(logLabel);

            txtLog = new TextBox();
            txtLog.Multiline = true;
            txtLog.ReadOnly = true;
            txtLog.ScrollBars = ScrollBars.Vertical;
            txtLog.BackColor = Color.FromArgb(248, 245, 237);
            txtLog.ForeColor = Color.FromArgb(41, 39, 58);
            txtLog.Font = new Font("Consolas", 9F);
            txtLog.Location = new Point(18, 70);
            txtLog.Size = new Size(864, 116);
            txtLog.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
            footer.Controls.Add(txtLog);

            footer.Resize += delegate
            {
                progress.Left = footer.ClientSize.Width - 228;
                btnStop.Left = footer.ClientSize.Width - 144;
                btnOpenOutput.Left = footer.ClientSize.Width - 144;
            };
            return footer;
        }

        private TextBox AddPathRow(Panel page, string labelText, ref int y, bool directory, string fileFilter)
        {
            page.Controls.Add(MakeLabel(labelText, 28, y + 5, 125));
            TextBox box = MakeTextBox(158, y, 615);
            page.Controls.Add(box);

            Button browse = MakeSecondaryButton("浏览…", 786, y - 1, 70);
            browse.Click += delegate
            {
                string selected = directory
                    ? BrowseFolder(box.Text)
                    : BrowseFile(fileFilter, box.Text);
                if (!String.IsNullOrEmpty(selected)) box.Text = selected;
            };
            page.Controls.Add(browse);
            y += 40;
            return box;
        }

        private TextBox AddTextRow(Panel page, string labelText, ref int y, string hint)
        {
            page.Controls.Add(MakeLabel(labelText, 28, y + 5, 125));
            TextBox box = MakeTextBox(158, y, 360);
            page.Controls.Add(box);
            page.Controls.Add(MakeHint(hint, 530, y + 5));
            y += 40;
            return box;
        }

        private Label MakeLabel(string text, int x, int y, int width)
        {
            Label label = new Label();
            label.Text = text;
            label.Location = new Point(x, y);
            label.Size = new Size(width, 24);
            label.ForeColor = Ink;
            label.AutoEllipsis = true;
            return label;
        }

        private Label MakeHint(string text, int x, int y)
        {
            Label label = new Label();
            label.Text = text;
            label.Location = new Point(x, y);
            label.AutoSize = true;
            label.ForeColor = Muted;
            label.Font = new Font("Microsoft YaHei UI", 8.5F);
            return label;
        }

        private TextBox MakeTextBox(int x, int y, int width)
        {
            TextBox box = new TextBox();
            box.Location = new Point(x, y);
            box.Size = new Size(width, 28);
            box.BorderStyle = BorderStyle.FixedSingle;
            box.BackColor = Color.White;
            box.ForeColor = Ink;
            return box;
        }

        private CheckBox MakeCheck(string text, int x, int y, bool isChecked)
        {
            CheckBox box = new CheckBox();
            box.Text = text;
            box.Location = new Point(x, y);
            box.AutoSize = true;
            box.Checked = isChecked;
            box.ForeColor = Ink;
            box.BackColor = Color.Transparent;
            return box;
        }

        private Button MakePrimaryButton(string text, int x, int y, int width)
        {
            Button button = MakeSecondaryButton(text, x, y, width);
            button.BackColor = Lime;
            button.ForeColor = Ink;
            button.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            return button;
        }

        private Button MakeSecondaryButton(string text, int x, int y, int width)
        {
            Button button = new Button();
            button.Text = text;
            button.Location = new Point(x, y);
            button.Size = new Size(width, 32);
            button.FlatStyle = FlatStyle.Flat;
            button.FlatAppearance.BorderColor = Ink;
            button.FlatAppearance.BorderSize = 1;
            button.BackColor = White;
            button.ForeColor = Ink;
            button.Cursor = Cursors.Hand;
            return button;
        }

        private string BrowseFolder(string initial)
        {
            using (FolderBrowserDialog dialog = new FolderBrowserDialog())
            {
                dialog.ShowNewFolderButton = true;
                dialog.Description = "选择目录";
                if (!String.IsNullOrEmpty(initial) && Directory.Exists(initial))
                {
                    dialog.SelectedPath = initial;
                }
                return dialog.ShowDialog(this) == DialogResult.OK ? dialog.SelectedPath : null;
            }
        }

        private string BrowseFile(string filter, string initial)
        {
            using (OpenFileDialog dialog = new OpenFileDialog())
            {
                dialog.Filter = String.IsNullOrEmpty(filter) ? "所有文件|*.*" : filter;
                dialog.CheckFileExists = true;
                if (!String.IsNullOrEmpty(initial) && File.Exists(initial))
                {
                    dialog.InitialDirectory = Path.GetDirectoryName(initial);
                    dialog.FileName = Path.GetFileName(initial);
                }
                return dialog.ShowDialog(this) == DialogResult.OK ? dialog.FileName : null;
            }
        }

        private void RunJsonReport()
        {
            string input = txtJsonInput.Text.Trim();
            string output = txtJsonOutput.Text.Trim();
            if (!File.Exists(input))
            {
                ShowWarning("请选择存在的群聊 JSON 文件。");
                return;
            }
            if (String.IsNullOrEmpty(output))
            {
                ShowWarning("请选择报告输出目录。");
                return;
            }

            List<string> args = new List<string>();
            AddArg(args, "--input", input);
            AddArg(args, "--output", output);
            AddOptional(args, "--year", txtJsonYear.Text.Trim());
            AddOptional(args, "--config", txtJsonConfig.Text.Trim());
            AddOptional(args, "--media-dir", txtJsonMedia.Text.Trim());
            AddOptional(args, "--audio-dir", txtJsonAudio.Text.Trim());
            if (chkJsonAnonymous.Checked) args.Add("--anonymous-group");
            if (chkJsonPdf.Checked) args.Add("--pdf");
            if (chkJsonInitConfig.Checked) args.Add("--init-config");

            string html = Path.Combine(output, "report", "index.html");
            StartNode(args, "report", output, html, chkJsonOpenReport.Checked);
        }

        private void RunQqntReport(bool exportOnly)
        {
            string qq = txtQq.Text.Trim();
            string db = txtQqDb.Text.Trim();
            string group = txtQqGroup.Text.Trim();
            string output = txtQqOutput.Text.Trim();
            if (String.IsNullOrEmpty(qq))
            {
                ShowWarning("请填写当前登录的 QQ 号。");
                return;
            }
            if (!Directory.Exists(db))
            {
                ShowWarning("请选择当前 QQ 使用的 nt_qq\\nt_db 目录。");
                return;
            }
            if (!exportOnly && String.IsNullOrEmpty(group))
            {
                ShowWarning("直接生成报告时必须填写一个目标群号。");
                return;
            }
            if (String.IsNullOrEmpty(output))
            {
                ShowWarning("请选择报告输出目录。");
                return;
            }

            List<string> args = new List<string>();
            args.Add("--qqnt");
            AddArg(args, "--qq", qq);
            AddArg(args, "--qq-db-dir", db);
            AddOptional(args, "--qq-group", group);
            AddArg(args, "--output", output);
            AddOptional(args, "--qq-export-dir", txtQqExportDir.Text.Trim());
            AddOptional(args, "--python", txtPython.Text.Trim());
            if (exportOnly) args.Add("--qqnt-export-only");
            if (chkQqAnonymous.Checked) args.Add("--anonymous-group");
            if (!exportOnly && chkQqPdf.Checked) args.Add("--pdf");
            if (!exportOnly && chkQqInitConfig.Checked) args.Add("--init-config");
            if (chkQqInstallDeps.Checked) args.Add("--qqnt-install-deps");
            if (chkQqResume.Checked) args.Add("--qqnt-resume");
            if (chkQqNoMedia.Checked) args.Add("--qqnt-no-media");
            if (chkQqKeepTemp.Checked) args.Add("--qqnt-keep-temp");

            string exportDir = txtQqExportDir.Text.Trim();
            if (String.IsNullOrEmpty(exportDir))
            {
                exportDir = output.TrimEnd('\\', '/') + "-private-qqnt-export";
            }
            if (exportOnly)
            {
                StartNode(args, "export", exportDir, null, false);
            }
            else
            {
                StartNode(
                    args,
                    "report",
                    output,
                    Path.Combine(output, "report", "index.html"),
                    chkQqOpenReport.Checked
                );
            }
        }

        private void RunDoctor()
        {
            List<string> args = new List<string>();
            args.Add("--qqnt-doctor");
            AddOptional(args, "--python", txtPython.Text.Trim());
            StartNode(args, "doctor", null, null, false);
        }

        private void RunInstallDependencies()
        {
            List<string> args = new List<string>();
            args.Add("--qqnt-install-deps");
            AddOptional(args, "--python", txtPython.Text.Trim());
            StartNode(args, "install", null, null, false);
        }

        private void ConfirmInstallPython()
        {
            DialogResult answer = MessageBox.Show(
                this,
                "将尝试通过 Windows 的 winget 安装 Python 3.12（当前用户范围），然后安装 QQNT 导出依赖。\r\n\r\n" +
                "此过程需要联网访问软件源，但不会上传聊天记录。若 winget 不可用，会在日志中给出官方下载地址。\r\n\r\n继续吗？",
                "辅助安装 Python",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Question
            );
            if (answer != DialogResult.Yes) return;

            List<string> args = new List<string>();
            args.Add("--qqnt-install-python");
            AddOptional(args, "--python", txtPython.Text.Trim());
            StartNode(args, "python-install", null, null, false);
        }

        private void LocateNtDb()
        {
            Cursor previousCursor = Cursor;
            Cursor = Cursors.WaitCursor;
            lblStatus.Text = "正在常见目录查找 nt_db…";
            Application.DoEvents();
            List<string> candidates = new List<string>();
            try
            {
                List<string> roots = CollectNtDbRoots();
                HashSet<string> visited = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                Stopwatch timer = Stopwatch.StartNew();
                for (int i = 0; i < roots.Count; i++)
                {
                    SearchForNtDb(roots[i], 4, candidates, visited, timer);
                    if (timer.ElapsedMilliseconds > 7000) break;
                }
            }
            finally
            {
                Cursor = previousCursor;
            }

            string qq = txtQq.Text.Trim();
            List<string> exact = new List<string>();
            if (!String.IsNullOrEmpty(qq))
            {
                for (int i = 0; i < candidates.Count; i++)
                {
                    string qqFolder = Path.GetFileName(
                        Path.GetDirectoryName(Path.GetDirectoryName(candidates[i]))
                    );
                    if (String.Equals(qqFolder, qq, StringComparison.OrdinalIgnoreCase))
                    {
                        exact.Add(candidates[i]);
                    }
                }
                if (exact.Count > 0) candidates = exact;
            }

            if (candidates.Count == 0)
            {
                lblStatus.Text = "没有自动找到 nt_db";
                string guidance =
                    "没有在常见位置找到 nt_db。\r\n\r\n" +
                    "请这样查找：\r\n" +
                    "1. 打开 QQ 设置 > 存储管理 > 保存位置。\r\n" +
                    "2. 记下“聊天消息默认保存到”的目录。\r\n" +
                    "3. 进入 <保存目录>\\<QQ号>\\nt_qq\\nt_db。\r\n\r\n" +
                    "要选择的是 nt_db 文件夹，不是单个 .db 文件，也不是旧备份。";
                AppendLog("自动查找 nt_db 未命中。请按引导从 QQ 存储设置中确认目录。");
                MessageBox.Show(this, guidance, "未找到 nt_db", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }

            candidates.Sort(StringComparer.OrdinalIgnoreCase);
            string selected = candidates.Count == 1 ? candidates[0] : ChooseNtDbPath(candidates);
            if (String.IsNullOrEmpty(selected)) return;
            txtQqDb.Text = selected;
            lblStatus.Text = "已找到 nt_db";
            AppendLog("已找到 nt_db：" + selected + "。请核对它是否属于当前 QQ 号。");
        }

        private List<string> CollectNtDbRoots()
        {
            HashSet<string> roots = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            string documents = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            string profile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            string oneDrive = Environment.GetEnvironmentVariable("OneDrive");
            AddExistingDirectory(roots, Path.Combine(documents, "Tencent Files"));
            AddExistingDirectory(roots, Path.Combine(profile, "Documents", "Tencent Files"));
            if (!String.IsNullOrEmpty(oneDrive))
            {
                AddExistingDirectory(roots, Path.Combine(oneDrive, "Documents", "Tencent Files"));
            }
            string extraRoots = Environment.GetEnvironmentVariable("GROUP_REPORT_NTDB_SEARCH_ROOTS");
            if (!String.IsNullOrEmpty(extraRoots))
            {
                string[] parts = extraRoots.Split(Path.PathSeparator);
                for (int i = 0; i < parts.Length; i++)
                {
                    AddExistingDirectory(roots, parts[i].Trim());
                }
            }
            try
            {
                DriveInfo[] drives = DriveInfo.GetDrives();
                for (int i = 0; i < drives.Length; i++)
                {
                    if (!drives[i].IsReady || drives[i].DriveType != DriveType.Fixed) continue;
                    string root = drives[i].RootDirectory.FullName;
                    AddExistingDirectory(roots, Path.Combine(root, "Tencent Files"));
                    AddExistingDirectory(roots, Path.Combine(root, "QQ Files"));
                    AddExistingDirectory(roots, Path.Combine(root, "QQData"));
                }
            }
            catch
            {
            }
            AddExistingDirectory(roots, documents);
            return new List<string>(roots);
        }

        private static void AddExistingDirectory(HashSet<string> roots, string path)
        {
            try
            {
                if (!String.IsNullOrEmpty(path) && Directory.Exists(path))
                {
                    roots.Add(Path.GetFullPath(path));
                }
            }
            catch
            {
            }
        }

        private void SearchForNtDb(
            string directory,
            int depth,
            List<string> results,
            HashSet<string> visited,
            Stopwatch timer
        )
        {
            if (timer.ElapsedMilliseconds > 7000 || depth < 0) return;
            string full;
            try
            {
                full = Path.GetFullPath(directory);
            }
            catch
            {
                return;
            }
            if (!visited.Add(full)) return;

            if (String.Equals(Path.GetFileName(full), "nt_db", StringComparison.OrdinalIgnoreCase))
            {
                DirectoryInfo parent = Directory.GetParent(full);
                if (parent != null &&
                    String.Equals(parent.Name, "nt_qq", StringComparison.OrdinalIgnoreCase))
                {
                    for (int i = 0; i < results.Count; i++)
                    {
                        if (String.Equals(results[i], full, StringComparison.OrdinalIgnoreCase)) return;
                    }
                    results.Add(full);
                }
                return;
            }
            if (depth == 0) return;

            string[] children;
            try
            {
                children = Directory.GetDirectories(full);
            }
            catch
            {
                return;
            }
            for (int i = 0; i < children.Length; i++)
            {
                string name = Path.GetFileName(children[i]);
                if (String.Equals(name, "$RECYCLE.BIN", StringComparison.OrdinalIgnoreCase) ||
                    String.Equals(name, "System Volume Information", StringComparison.OrdinalIgnoreCase) ||
                    String.Equals(name, "node_modules", StringComparison.OrdinalIgnoreCase) ||
                    String.Equals(name, ".git", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }
                try
                {
                    if ((File.GetAttributes(children[i]) & FileAttributes.ReparsePoint) != 0) continue;
                }
                catch
                {
                    continue;
                }
                SearchForNtDb(children[i], depth - 1, results, visited, timer);
            }
        }

        private string ChooseNtDbPath(List<string> candidates)
        {
            using (Form dialog = new Form())
            {
                dialog.Text = "选择 nt_db 目录";
                dialog.ClientSize = new Size(760, 370);
                dialog.FormBorderStyle = FormBorderStyle.FixedDialog;
                dialog.MaximizeBox = false;
                dialog.MinimizeBox = false;
                dialog.StartPosition = FormStartPosition.CenterParent;
                dialog.ShowInTaskbar = false;
                dialog.Font = UiFont;
                dialog.BackColor = Paper;

                Label label = new Label();
                label.Text = "找到多个 nt_db，请核对路径中的 QQ 号后选择：";
                label.AutoSize = true;
                label.Location = new Point(18, 16);
                dialog.Controls.Add(label);

                ListBox list = new ListBox();
                list.Location = new Point(18, 48);
                list.Size = new Size(724, 252);
                list.Font = new Font("Consolas", 9F);
                for (int i = 0; i < candidates.Count; i++) list.Items.Add(candidates[i]);
                if (list.Items.Count > 0) list.SelectedIndex = 0;
                list.DoubleClick += delegate
                {
                    if (list.SelectedIndex >= 0) dialog.DialogResult = DialogResult.OK;
                };
                dialog.Controls.Add(list);

                Button ok = MakePrimaryButton("使用这个目录", 520, 318, 118);
                ok.DialogResult = DialogResult.OK;
                dialog.Controls.Add(ok);

                Button cancel = MakeSecondaryButton("取消", 648, 318, 90);
                cancel.DialogResult = DialogResult.Cancel;
                dialog.Controls.Add(cancel);
                dialog.AcceptButton = ok;
                dialog.CancelButton = cancel;

                if (dialog.ShowDialog(this) == DialogResult.OK && list.SelectedItem != null)
                {
                    return list.SelectedItem.ToString();
                }
                return null;
            }
        }

        private void CheckNodeAndLog()
        {
            try
            {
                string node = FindNode();
                FileVersionInfo info = FileVersionInfo.GetVersionInfo(node);
                AppendLog("Node.js 可用：" + node + "，版本 " + info.ProductVersion);
                lblStatus.Text = "Node.js 检查通过";
            }
            catch (Exception ex)
            {
                AppendLog("Node.js 检查失败：" + ex.Message);
                lblStatus.Text = "未找到 Node.js";
                MessageBox.Show(this, ex.Message, "环境检查", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        }

        private void StartNode(
            List<string> cliArgs,
            string taskMode,
            string openDirectory,
            string openHtml,
            bool openReport
        )
        {
            if (runningProcess != null)
            {
                return;
            }
            if (!File.Exists(runJs))
            {
                ShowWarning("找不到程序文件：" + runJs + "\r\n请保持 GroupReportGUI.exe 与 run.js 在同一目录。");
                return;
            }

            string node;
            try
            {
                node = FindNode();
            }
            catch (Exception ex)
            {
                AppendLog(ex.Message);
                MessageBox.Show(this, ex.Message, "找不到 Node.js", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            List<string> fullArgs = new List<string>();
            fullArgs.Add(runJs);
            fullArgs.AddRange(cliArgs);

            ProcessStartInfo info = new ProcessStartInfo();
            info.FileName = node;
            info.Arguments = JoinArguments(fullArgs);
            info.WorkingDirectory = appDir;
            info.UseShellExecute = false;
            info.CreateNoWindow = true;
            info.RedirectStandardOutput = true;
            info.RedirectStandardError = true;
            info.StandardOutputEncoding = Encoding.UTF8;
            info.StandardErrorEncoding = Encoding.UTF8;

            Process process = new Process();
            process.StartInfo = info;
            process.EnableRaisingEvents = true;
            process.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e)
            {
                if (e.Data != null) BeginAppendLog(e.Data);
            };
            process.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e)
            {
                if (e.Data != null) BeginAppendLog(e.Data);
            };
            process.Exited += delegate
            {
                try
                {
                    process.WaitForExit();
                }
                catch
                {
                }
                int exitCode = process.ExitCode;
                BeginInvoke((MethodInvoker)delegate
                {
                    FinishTask(exitCode);
                });
            };

            runningProcess = process;
            currentTaskMode = taskMode;
            currentOpenDirectory = openDirectory;
            currentOpenHtml = openHtml;
            currentOpenReportRequested = openReport;
            AppendLog("");
            AppendLog("开始任务：" + ModeLabel(taskMode));
            SetBusy(true);

            try
            {
                process.Start();
                process.BeginOutputReadLine();
                process.BeginErrorReadLine();
            }
            catch (Exception ex)
            {
                runningProcess = null;
                SetBusy(false);
                AppendLog("无法启动任务：" + ex.Message);
                ShowWarning("无法启动任务：" + ex.Message);
            }
        }

        private void FinishTask(int exitCode)
        {
            runningProcess = null;
            SetBusy(false);
            bool ok = exitCode == 0;
            if (currentTaskMode == "doctor")
            {
                lblStatus.Text = ok ? "QQNT 环境可用" : "环境检查完成，存在未就绪项";
            }
            else if (ok)
            {
                lblStatus.Text = "任务完成";
                AppendLog("任务完成。");
            }
            else
            {
                lblStatus.Text = "任务失败，请查看日志";
                AppendLog("任务结束，退出码：" + exitCode);
                if (currentTaskMode != "doctor")
                {
                    string failureText = currentTaskMode == "python-install"
                        ? "Python 辅助安装未完成。请查看日志；也可以到“环境与说明”页点击“打开 Python 下载”，手动安装 Python 3.12 并勾选 Add python.exe to PATH。"
                        : currentTaskMode == "install"
                        ? "QQNT 依赖安装未完成。请检查日志中的网络、代理或 pip 提示。"
                        : "任务未完成，请查看窗口底部日志。QQNT 解密失败时不要删除私有导出目录，修复后可使用“续跑”。";
                    MessageBox.Show(
                        this,
                        failureText,
                        "任务失败",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Warning
                    );
                }
            }
            btnOpenOutput.Enabled = !String.IsNullOrEmpty(currentOpenDirectory) && Directory.Exists(currentOpenDirectory);

            if (ok && currentOpenReportRequested && !String.IsNullOrEmpty(currentOpenHtml) && File.Exists(currentOpenHtml))
            {
                OpenFile(currentOpenHtml);
            }
        }

        private void StopRunningTask()
        {
            Process process = runningProcess;
            if (process == null) return;
            try
            {
                AppendLog("正在停止当前任务…");
                ProcessStartInfo info = new ProcessStartInfo();
                info.FileName = "taskkill.exe";
                info.Arguments = "/PID " + process.Id + " /T /F";
                info.UseShellExecute = false;
                info.CreateNoWindow = true;
                Process.Start(info);
            }
            catch (Exception ex)
            {
                AppendLog("停止失败：" + ex.Message);
            }
        }

        private void OnFormClosing(object sender, FormClosingEventArgs e)
        {
            if (runningProcess == null) return;
            DialogResult result = MessageBox.Show(
                this,
                "任务仍在运行，确定停止并退出吗？",
                "退出",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Question
            );
            if (result != DialogResult.Yes)
            {
                e.Cancel = true;
                return;
            }
            StopRunningTask();
        }

        private string FindNode()
        {
            string bundled = Path.Combine(appDir, "runtime", "node.exe");
            if (File.Exists(bundled)) return bundled;

            string configured = Environment.GetEnvironmentVariable("GROUP_REPORT_NODE");
            if (!String.IsNullOrEmpty(configured) && File.Exists(configured)) return configured;

            string path = Environment.GetEnvironmentVariable("PATH") ?? "";
            string[] parts = path.Split(Path.PathSeparator);
            for (int i = 0; i < parts.Length; i++)
            {
                try
                {
                    string candidate = Path.Combine(parts[i].Trim(), "node.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch
                {
                }
            }
            throw new Exception(
                "找不到 Node.js 18+。请恢复程序旁的 runtime\\node.exe，或安装 Node.js。"
            );
        }

        private void SetBusy(bool busy)
        {
            btnGenerateJson.Enabled = !busy;
            btnGenerateQq.Enabled = !busy;
            btnExportOnly.Enabled = !busy;
            btnQqDoctor.Enabled = !busy;
            btnFindDb.Enabled = !busy;
            btnInstallPython.Enabled = !busy;
            btnInstallDeps.Enabled = !busy;
            btnPythonDownload.Enabled = !busy;
            btnNodeCheck.Enabled = !busy;
            btnStop.Enabled = busy;
            progress.Visible = busy;
            if (!busy)
            {
                btnOpenOutput.Enabled = !String.IsNullOrEmpty(currentOpenDirectory) && Directory.Exists(currentOpenDirectory);
            }
            else
            {
                btnOpenOutput.Enabled = false;
            }
        }

        private void BeginAppendLog(string text)
        {
            if (IsDisposed) return;
            try
            {
                BeginInvoke((MethodInvoker)delegate { AppendLog(text); });
            }
            catch
            {
            }
        }

        private void AppendLog(string text)
        {
            if (txtLog == null) return;
            txtLog.AppendText("[" + DateTime.Now.ToString("HH:mm:ss") + "] " + text + Environment.NewLine);
            txtLog.SelectionStart = txtLog.TextLength;
            txtLog.ScrollToCaret();
        }

        private void OpenDirectory(string directory)
        {
            if (String.IsNullOrEmpty(directory) || !Directory.Exists(directory))
            {
                ShowWarning("输出目录尚不存在。");
                return;
            }
            try
            {
                ProcessStartInfo info = new ProcessStartInfo();
                info.FileName = "explorer.exe";
                info.Arguments = QuoteArgument(directory);
                info.UseShellExecute = true;
                Process.Start(info);
            }
            catch (Exception ex)
            {
                ShowWarning("无法打开目录：" + ex.Message);
            }
        }

        private void OpenFile(string file)
        {
            if (String.IsNullOrEmpty(file) || !File.Exists(file))
            {
                ShowWarning("文件不存在：" + file);
                return;
            }
            try
            {
                ProcessStartInfo info = new ProcessStartInfo();
                info.FileName = file;
                info.UseShellExecute = true;
                Process.Start(info);
            }
            catch (Exception ex)
            {
                ShowWarning("无法打开文件：" + ex.Message);
            }
        }

        private void OpenFileOrUrl(string target)
        {
            try
            {
                ProcessStartInfo info = new ProcessStartInfo();
                info.FileName = target;
                info.UseShellExecute = true;
                Process.Start(info);
            }
            catch (Exception ex)
            {
                ShowWarning("无法打开：" + ex.Message);
            }
        }

        private void ShowWarning(string text)
        {
            MessageBox.Show(this, text, "提示", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }

        private static void AddArg(List<string> args, string name, string value)
        {
            args.Add(name);
            args.Add(value);
        }

        private static void AddOptional(List<string> args, string name, string value)
        {
            if (!String.IsNullOrEmpty(value))
            {
                args.Add(name);
                args.Add(value);
            }
        }

        private static string ModeLabel(string mode)
        {
            if (mode == "doctor") return "QQNT 环境检查";
            if (mode == "install") return "安装 QQNT 依赖";
            if (mode == "python-install") return "辅助安装 Python 与依赖";
            if (mode == "export") return "QQNT 只导出";
            return "生成年度报告";
        }

        private static string JoinArguments(List<string> args)
        {
            StringBuilder builder = new StringBuilder();
            for (int i = 0; i < args.Count; i++)
            {
                if (i > 0) builder.Append(' ');
                builder.Append(QuoteArgument(args[i]));
            }
            return builder.ToString();
        }

        private static string QuoteArgument(string arg)
        {
            if (arg == null) arg = "";
            if (arg.Length > 0 && arg.IndexOfAny(new char[] { ' ', '\t', '"', '\n' }) < 0)
            {
                return arg;
            }
            StringBuilder builder = new StringBuilder();
            builder.Append('"');
            int backslashes = 0;
            for (int i = 0; i < arg.Length; i++)
            {
                char c = arg[i];
                if (c == '\\')
                {
                    backslashes++;
                }
                else if (c == '"')
                {
                    builder.Append('\\', backslashes * 2 + 1);
                    builder.Append('"');
                    backslashes = 0;
                }
                else
                {
                    builder.Append('\\', backslashes);
                    backslashes = 0;
                    builder.Append(c);
                }
            }
            builder.Append('\\', backslashes * 2);
            builder.Append('"');
            return builder.ToString();
        }
    }
}
