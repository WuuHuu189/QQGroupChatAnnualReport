using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

[assembly: AssemblyTitle("群聊年度报告生成器")]
[assembly: AssemblyDescription("从聊天 JSON 或本机 QQNT 数据库生成群聊年度报告")]
[assembly: AssemblyProduct("群聊年度报告生成器")]
[assembly: AssemblyVersion("1.4.1.0")]
[assembly: AssemblyFileVersion("1.4.1.0")]

namespace GroupReportGui
{
    internal static class UiShapes
    {
        public static GraphicsPath RoundedRectangle(Rectangle bounds, int radius)
        {
            int diameter = radius * 2;
            Rectangle arc = new Rectangle(bounds.Location, new Size(diameter, diameter));
            GraphicsPath path = new GraphicsPath();
            if (radius <= 0)
            {
                path.AddRectangle(bounds);
                return path;
            }
            path.AddArc(arc, 180, 90);
            arc.X = bounds.Right - diameter;
            path.AddArc(arc, 270, 90);
            arc.Y = bounds.Bottom - diameter;
            path.AddArc(arc, 0, 90);
            arc.X = bounds.Left;
            path.AddArc(arc, 90, 90);
            path.CloseFigure();
            return path;
        }
    }

    internal sealed class SoftPanel : Panel
    {
        public int CornerRadius { get; set; }
        public Color FillColor { get; set; }
        public Color BorderColor { get; set; }
        public int BorderWidth { get; set; }

        public SoftPanel()
        {
            CornerRadius = 12;
            FillColor = Color.White;
            BorderColor = Color.FromArgb(222, 221, 232);
            BorderWidth = 1;
            SetStyle(
                ControlStyles.UserPaint |
                ControlStyles.AllPaintingInWmPaint |
                ControlStyles.OptimizedDoubleBuffer |
                ControlStyles.ResizeRedraw,
                true
            );
        }

        protected override void OnResize(EventArgs eventargs)
        {
            base.OnResize(eventargs);
            if (Width > 1 && Height > 1)
            {
                using (GraphicsPath path = UiShapes.RoundedRectangle(
                    new Rectangle(0, 0, Width - 1, Height - 1),
                    Math.Min(CornerRadius, Math.Min(Width, Height) / 2)
                ))
                {
                    Region old = Region;
                    Region = new Region(path);
                    if (old != null) old.Dispose();
                }
            }
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using (GraphicsPath path = UiShapes.RoundedRectangle(
                new Rectangle(0, 0, Width - 1, Height - 1),
                Math.Min(CornerRadius, Math.Min(Width, Height) / 2)
            ))
            using (SolidBrush brush = new SolidBrush(FillColor))
            {
                e.Graphics.FillPath(brush, path);
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            if (BorderWidth <= 0) return;
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using (GraphicsPath path = UiShapes.RoundedRectangle(
                new Rectangle(0, 0, Width - 1, Height - 1),
                Math.Min(CornerRadius, Math.Min(Width, Height) / 2)
            ))
            using (Pen pen = new Pen(BorderColor, BorderWidth))
            {
                e.Graphics.DrawPath(pen, path);
            }
        }
    }

    internal sealed class SoftButton : Button
    {
        private bool hovered;

        public Color FillColor { get; set; }
        public Color HoverColor { get; set; }
        public Color BorderColor { get; set; }
        public Color TextColor { get; set; }
        public int CornerRadius { get; set; }

        public SoftButton()
        {
            FillColor = Color.White;
            HoverColor = Color.FromArgb(244, 243, 250);
            BorderColor = Color.FromArgb(216, 215, 228);
            TextColor = Color.FromArgb(49, 46, 66);
            CornerRadius = 9;
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            Cursor = Cursors.Hand;
            SetStyle(
                ControlStyles.UserPaint |
                ControlStyles.AllPaintingInWmPaint |
                ControlStyles.OptimizedDoubleBuffer |
                ControlStyles.SupportsTransparentBackColor,
                true
            );
            BackColor = Color.Transparent;
        }

        protected override void OnMouseEnter(EventArgs e)
        {
            hovered = true;
            Invalidate();
            base.OnMouseEnter(e);
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            hovered = false;
            Invalidate();
            base.OnMouseLeave(e);
        }

        protected override void OnEnabledChanged(EventArgs e)
        {
            Invalidate();
            base.OnEnabledChanged(e);
        }

        protected override void OnPaint(PaintEventArgs pevent)
        {
            Color parentColor = Parent != null ? Parent.BackColor : Color.FromArgb(247, 245, 241);
            if (parentColor == Color.Transparent)
            {
                parentColor = Color.FromArgb(247, 245, 241);
            }
            pevent.Graphics.Clear(parentColor);
            pevent.Graphics.SmoothingMode = SmoothingMode.AntiAlias;

            Rectangle bounds = new Rectangle(0, 0, Width - 1, Height - 1);
            Color fill = !Enabled
                ? Color.FromArgb(238, 237, 243)
                : hovered ? HoverColor : FillColor;
            Color border = !Enabled ? Color.FromArgb(228, 227, 235) : BorderColor;
            Color text = !Enabled ? Color.FromArgb(154, 151, 168) : TextColor;
            using (GraphicsPath path = UiShapes.RoundedRectangle(bounds, CornerRadius))
            using (SolidBrush brush = new SolidBrush(fill))
            using (Pen pen = new Pen(border, 1))
            {
                pevent.Graphics.FillPath(brush, path);
                pevent.Graphics.DrawPath(pen, path);
            }
            Rectangle textRect = new Rectangle(4, 0, Width - 8, Height);
            TextRenderer.DrawText(
                pevent.Graphics,
                Text,
                Font,
                textRect,
                text,
                TextFormatFlags.HorizontalCenter |
                TextFormatFlags.VerticalCenter |
                TextFormatFlags.EndEllipsis |
                TextFormatFlags.NoPadding
            );
        }
    }

    internal sealed class GradientPanel : Panel
    {
        public Color StartColor { get; set; }
        public Color EndColor { get; set; }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            using (LinearGradientBrush brush = new LinearGradientBrush(
                ClientRectangle,
                StartColor,
                EndColor,
                0F
            ))
            {
                e.Graphics.FillRectangle(brush, ClientRectangle);
            }
        }
    }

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
        private static readonly Color Ink = Color.FromArgb(49, 46, 66);
        private static readonly Color Paper = Color.FromArgb(247, 245, 241);
        private static readonly Color White = Color.FromArgb(255, 255, 255);
        private static readonly Color Lime = Color.FromArgb(112, 121, 242);
        private static readonly Color AccentDark = Color.FromArgb(82, 91, 204);
        private static readonly Color AccentSoft = Color.FromArgb(237, 238, 255);
        private static readonly Color Indigo = Color.FromArgb(112, 121, 242);
        private static readonly Color Coral = Color.FromArgb(222, 132, 143);
        private static readonly Color Muted = Color.FromArgb(119, 116, 136);
        private static readonly Color BorderSoft = Color.FromArgb(222, 221, 232);
        private static readonly Color GuideFill = Color.FromArgb(243, 244, 255);
        private static readonly Color GuideBorder = Color.FromArgb(207, 211, 247);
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

        private TextBox txtPrivateQq;
        private TextBox txtPrivateDb;
        private TextBox txtPrivateTarget;
        private TextBox txtPrivateOutput;
        private TextBox txtPrivateExportDir;
        private TextBox txtPrivatePython;
        private CheckBox chkPrivatePdf;
        private CheckBox chkPrivateInstallDeps;
        private CheckBox chkPrivateResume;
        private CheckBox chkPrivateNoMedia;
        private CheckBox chkPrivateKeepTemp;
        private CheckBox chkPrivateOpenReport;

        private Button btnGenerateJson;
        private Button btnGenerateQq;
        private Button btnGeneratePrivate;
        private Button btnExportOnly;
        private Button btnExportPrivate;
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
        private readonly StringBuilder taskOutput = new StringBuilder();

        public MainForm(string[] args)
        {
            appDir = AppDomain.CurrentDomain.BaseDirectory;
            runJs = Path.Combine(appDir, "run.js");

            Text = "群聊与私聊年度报告生成器";
            ClientSize = new Size(980, 780);
            MinimumSize = new Size(960, 760);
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
                if (args[i] == "--tab=private") tabs.SelectedIndex = 1;
                if (args[i] == "--tab=json") tabs.SelectedIndex = 2;
                if (args[i] == "--tab=env") tabs.SelectedIndex = 3;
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
                if (txtPrivateOutput != null && String.IsNullOrEmpty(txtPrivateOutput.Text))
                {
                    txtPrivateOutput.Text = Path.Combine(desktop, "私聊年度报告");
                }
                AppendLog("就绪。群聊 JSON 可直接生成；群聊/私聊 QQNT 提取需要 Windows、已登录 QQ 和 Python 3.11+。");
                SetBusy(false);
            };
        }

        private Panel BuildHeader()
        {
            GradientPanel header = new GradientPanel();
            header.StartColor = Color.FromArgb(55, 52, 82);
            header.EndColor = Color.FromArgb(84, 88, 139);
            header.BackColor = header.StartColor;
            header.Dock = DockStyle.Top;
            header.Height = 76;

            Label title = new Label();
            title.Text = "聊天年度报告";
            title.ForeColor = White;
            title.BackColor = Color.Transparent;
            title.Font = new Font("Microsoft YaHei UI", 20F, FontStyle.Bold);
            title.AutoSize = true;
            title.Location = new Point(28, 11);
            header.Controls.Add(title);

            Label sub = new Label();
            sub.Text = "群聊与私聊 · 本地 JSON / QQNT 提取";
            sub.ForeColor = Color.FromArgb(215, 217, 234);
            sub.BackColor = Color.Transparent;
            sub.Font = new Font("Microsoft YaHei UI", 9.5F);
            sub.AutoSize = true;
            sub.Location = new Point(31, 49);
            header.Controls.Add(sub);

            Label badge = new Label();
            badge.Text = "LOCAL · PRIVATE";
            badge.ForeColor = White;
            badge.BackColor = Color.FromArgb(112, 121, 242);
            badge.Font = new Font("Segoe UI", 8.5F, FontStyle.Bold);
            badge.AutoSize = true;
            badge.Padding = new Padding(8, 4, 8, 4);
            badge.Location = new Point(822, 23);
            header.Controls.Add(badge);
            return header;
        }

        private TabControl BuildTabs()
        {
            TabControl tabs = new TabControl();
            tabs.Dock = DockStyle.Fill;
            tabs.Font = UiFont;
            tabs.BackColor = Paper;
            tabs.DrawMode = TabDrawMode.OwnerDrawFixed;
            tabs.SizeMode = TabSizeMode.Fixed;
            tabs.Appearance = TabAppearance.FlatButtons;
            tabs.ItemSize = new Size(162, 36);
            tabs.Padding = new Point(20, 6);
            tabs.DrawItem += DrawTabHeader;

            TabPage jsonPage = new TabPage("群聊 · JSON 生成");
            jsonPage.BackColor = Paper;
            BuildJsonPage(jsonPage);

            TabPage qqPage = new TabPage("群聊 · QQNT 提取");
            qqPage.BackColor = Paper;
            BuildQqntPage(qqPage);

            TabPage privatePage = new TabPage("私聊 · QQNT 提取");
            privatePage.BackColor = Paper;
            BuildPrivatePage(privatePage);

            TabPage envPage = new TabPage("环境与说明");
            envPage.BackColor = Paper;
            BuildEnvironmentPage(envPage);

            tabs.TabPages.Add(qqPage);
            tabs.TabPages.Add(privatePage);
            tabs.TabPages.Add(jsonPage);
            tabs.TabPages.Add(envPage);
            return tabs;
        }

        private void DrawTabHeader(object sender, DrawItemEventArgs e)
        {
            TabControl tabs = (TabControl)sender;
            bool selected = e.Index == tabs.SelectedIndex;
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using (SolidBrush background = new SolidBrush(Paper))
            {
                e.Graphics.FillRectangle(background, e.Bounds);
            }
            Rectangle bounds = new Rectangle(
                e.Bounds.X + 4,
                e.Bounds.Y + 4,
                e.Bounds.Width - 8,
                e.Bounds.Height - 8
            );
            using (GraphicsPath path = UiShapes.RoundedRectangle(bounds, 11))
            using (SolidBrush fill = new SolidBrush(selected ? AccentSoft : Paper))
            using (Pen border = new Pen(selected ? GuideBorder : Color.Transparent, 1))
            {
                e.Graphics.FillPath(fill, path);
                if (selected) e.Graphics.DrawPath(border, path);
            }
            Font drawFont = selected ? new Font(UiFont, FontStyle.Bold) : UiFont;
            try
            {
                TextRenderer.DrawText(
                    e.Graphics,
                    tabs.TabPages[e.Index].Text,
                    drawFont,
                    bounds,
                    selected ? AccentDark : Ink,
                    TextFormatFlags.HorizontalCenter |
                    TextFormatFlags.VerticalCenter |
                    TextFormatFlags.NoPadding
                );
            }
            finally
            {
                if (selected) drawFont.Dispose();
            }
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
            txtJsonYear = MakeTextBox(0, 0, 100);
            WrapModernInput(page, txtJsonYear, 154, y - 2, 112);
            txtJsonYear.Anchor = AnchorStyles.Top | AnchorStyles.Left;
            Label yearHint = MakeHint("留空则使用 JSON 中最后出现消息的年份", 282, y + 4);
            page.Controls.Add(yearHint);

            y += 38;
            chkJsonAnonymous = MakeCheck("群名匿名化", 158, y, false);
            chkJsonPdf = MakeCheck("生成 PDF", 292, y, true);
            chkJsonInitConfig = MakeCheck("生成配置骨架", 410, y, false);
            chkJsonOpenReport = MakeCheck("完成后打开报告", 545, y, true);
            page.Controls.Add(chkJsonAnonymous);
            page.Controls.Add(chkJsonPdf);
            page.Controls.Add(chkJsonInitConfig);
            page.Controls.Add(chkJsonOpenReport);

            y += 46;
            btnGenerateJson = MakePrimaryButton("生成年度报告", 158, y, 180);
            btnGenerateJson.Click += delegate { RunJsonReport(); };
            page.Controls.Add(btnGenerateJson);

            Button clear = MakeSecondaryButton("清空日志", 352, y, 112);
            clear.Click += delegate { txtLog.Clear(); };
            page.Controls.Add(clear);

            SoftPanel noteCard = MakeInfoCard(
                page,
                154,
                y + 52,
                774,
                68,
                "成员昵称与图片",
                "默认使用原始成员昵称，群名匿名化默认关闭。\r\n只有配置中 selected_images 明确列出的图片会进入公开报告。"
            );
            noteCard.SendToBack();
        }

        private void BuildQqntPage(Panel page)
        {
            int y = 8;
            txtQq = AddTextRow(page, "当前 QQ 号", ref y, "仅填数字");
            txtQqDb = AddPathRow(page, "nt_db 目录", ref y, true, null);

            SoftPanel guide = new SoftPanel();
            guide.Location = new Point(154, y);
            guide.Size = new Size(774, 66);
            guide.CornerRadius = 12;
            guide.FillColor = GuideFill;
            guide.BackColor = GuideFill;
            guide.BorderColor = GuideBorder;
            page.Controls.Add(guide);

            Label guideTitle = new Label();
            guideTitle.Text = "nt_db 在哪里找";
            guideTitle.ForeColor = AccentDark;
            guideTitle.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            guideTitle.AutoSize = true;
            guideTitle.Location = new Point(14, 8);
            guide.Controls.Add(guideTitle);

            Label guideStep = new Label();
            guideStep.Text = "电脑 QQ：左下角菜单 → 设置 → 存储管理 → “聊天消息默认保存到”";
            guideStep.ForeColor = Ink;
            guideStep.Font = new Font("Microsoft YaHei UI", 8.5F, FontStyle.Bold);
            guideStep.AutoSize = true;
            guideStep.Location = new Point(14, 27);
            guide.Controls.Add(guideStep);

            Label guidePath = new Label();
            guidePath.Text = "进入 <该目录>\\<你的 QQ 号>\\nt_qq\\nt_db；选 nt_db 文件夹，不要选 .db 文件或旧备份";
            guidePath.ForeColor = Muted;
            guidePath.Font = new Font("Microsoft YaHei UI", 8.2F);
            guidePath.AutoSize = true;
            guidePath.Location = new Point(14, 44);
            guide.Controls.Add(guidePath);
            y += 74;

            txtQqGroup = AddTextRow(page, "目标群号", ref y, "直接生成报告时必填");
            txtQqOutput = AddPathRow(page, "报告输出目录", ref y, true, null);
            txtQqExportDir = AddPathRow(page, "私有导出目录", ref y, true, null);
            txtPython = AddPathRow(page, "Python 路径", ref y, false, "python.exe|python.exe|所有文件|*.*");

            y += 6;
            chkQqAnonymous = MakeCheck("群名匿名化", 158, y, false);
            chkQqPdf = MakeCheck("生成 PDF", 286, y, true);
            chkQqInitConfig = MakeCheck("生成配置骨架", 400, y, false);
            chkQqInstallDeps = MakeCheck("缺少依赖时自动安装", 535, y, false);
            chkQqOpenReport = MakeCheck("完成后打开", 695, y, true);
            page.Controls.AddRange(new Control[] {
                chkQqAnonymous, chkQqPdf, chkQqInitConfig, chkQqInstallDeps, chkQqOpenReport
            });

            y += 28;
            chkQqResume = MakeCheck("续跑上次中断任务", 158, y, false);
            chkQqNoMedia = MakeCheck("不导出媒体", 340, y, false);
            chkQqKeepTemp = MakeCheck("保留解密临时目录（仅排查）", 468, y, false);
            page.Controls.Add(chkQqResume);
            page.Controls.Add(chkQqNoMedia);
            page.Controls.Add(chkQqKeepTemp);

            y += 36;
            btnGenerateQq = MakePrimaryButton("提取并生成报告", 154, y, 160);
            btnGenerateQq.Click += delegate { RunQqntReport(false); };
            btnExportOnly = MakeSecondaryButton("只导出 JSON / 媒体", 324, y, 150);
            btnExportOnly.Click += delegate { RunQqntReport(true); };
            btnQqDoctor = MakeSecondaryButton("检查环境", 484, y, 100);
            btnQqDoctor.Click += delegate { RunDoctor(); };
            btnFindDb = MakeSecondaryButton("查找 nt_db", 594, y, 125);
            btnFindDb.Click += delegate { LocateNtDb(); };
            btnInstallPython = MakeSecondaryButton("辅助安装 Python", 729, y, 170);
            btnInstallPython.Click += delegate { ConfirmInstallPython(); };
            page.Controls.Add(btnGenerateQq);
            page.Controls.Add(btnExportOnly);
            page.Controls.Add(btnQqDoctor);
            page.Controls.Add(btnFindDb);
            page.Controls.Add(btnInstallPython);

            Label privacy = new Label();
            privacy.Text = "原始 JSON、图片和语音只进入私有导出目录，不会自动复制到 report/。\r\n续跑时请保留私有目录；使用“保留临时目录”后务必人工清理。";
            privacy.ForeColor = Muted;
            privacy.AutoSize = true;
            privacy.Location = new Point(158, y + 43);
            page.Controls.Add(privacy);
        }

        private void BuildPrivatePage(Panel page)
        {
            int y = 8;
            txtPrivateQq = AddTextRow(page, "本机 QQ 号", ref y, "当前登录的 QQ");
            txtPrivateDb = AddPathRow(page, "nt_db 目录", ref y, true, null);

            SoftPanel guide = new SoftPanel();
            guide.Location = new Point(154, y);
            guide.Size = new Size(774, 66);
            guide.CornerRadius = 12;
            guide.FillColor = GuideFill;
            guide.BackColor = GuideFill;
            guide.BorderColor = GuideBorder;
            page.Controls.Add(guide);

            Label guideTitle = new Label();
            guideTitle.Text = "nt_db 在哪里找";
            guideTitle.ForeColor = AccentDark;
            guideTitle.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            guideTitle.AutoSize = true;
            guideTitle.Location = new Point(14, 8);
            guide.Controls.Add(guideTitle);

            Label guideStep = new Label();
            guideStep.Text = "电脑 QQ：左下角菜单 → 设置 → 存储管理 → “聊天消息默认保存到”";
            guideStep.ForeColor = Ink;
            guideStep.Font = new Font("Microsoft YaHei UI", 8.5F, FontStyle.Bold);
            guideStep.AutoSize = true;
            guideStep.Location = new Point(14, 27);
            guide.Controls.Add(guideStep);

            Label guidePath = new Label();
            guidePath.Text = "进入 <该目录>\\<本机 QQ 号>\\nt_qq\\nt_db；选 nt_db 文件夹，不要选 .db 文件";
            guidePath.ForeColor = Muted;
            guidePath.Font = new Font("Microsoft YaHei UI", 8.2F);
            guidePath.AutoSize = true;
            guidePath.Location = new Point(14, 44);
            guide.Controls.Add(guidePath);
            y += 74;

            txtPrivateTarget = AddTextRow(page, "目标 QQ 号", ref y, "要提取的对方 QQ");
            txtPrivateOutput = AddPathRow(page, "报告输出目录", ref y, true, null);
            txtPrivateExportDir = AddPathRow(page, "私有导出目录", ref y, true, null);
            txtPrivatePython = AddPathRow(page, "Python 路径", ref y, false, "python.exe|python.exe|所有文件|*.*");

            y += 6;
            chkPrivatePdf = MakeCheck("生成 PDF", 158, y, true);
            chkPrivateInstallDeps = MakeCheck("缺少依赖时自动安装", 276, y, false);
            chkPrivateOpenReport = MakeCheck("完成后打开", 440, y, true);
            page.Controls.Add(chkPrivatePdf);
            page.Controls.Add(chkPrivateInstallDeps);
            page.Controls.Add(chkPrivateOpenReport);

            y += 28;
            chkPrivateResume = MakeCheck("续跑上次中断任务", 158, y, false);
            chkPrivateNoMedia = MakeCheck("不导出媒体", 340, y, false);
            chkPrivateKeepTemp = MakeCheck("保留解密临时目录（仅排查）", 468, y, false);
            page.Controls.Add(chkPrivateResume);
            page.Controls.Add(chkPrivateNoMedia);
            page.Controls.Add(chkPrivateKeepTemp);

            y += 36;
            btnGeneratePrivate = MakePrimaryButton("提取并生成私聊报告", 154, y, 180);
            btnGeneratePrivate.Click += delegate { RunPrivateReport(false); };
            btnExportPrivate = MakeSecondaryButton("只导出 JSON / 媒体", 344, y, 150);
            btnExportPrivate.Click += delegate { RunPrivateReport(true); };
            Button doctor = MakeSecondaryButton("检查环境", 504, y, 100);
            doctor.Click += delegate { RunDoctor(txtPrivatePython); };
            Button findDb = MakeSecondaryButton("查找 nt_db", 614, y, 125);
            findDb.Click += delegate { LocateNtDb(txtPrivateQq, txtPrivateDb); };
            Button installPython = MakeSecondaryButton("辅助安装 Python", 749, y, 150);
            installPython.Click += delegate { ConfirmInstallPython(txtPrivatePython); };
            page.Controls.Add(btnGeneratePrivate);
            page.Controls.Add(btnExportPrivate);
            page.Controls.Add(doctor);
            page.Controls.Add(findDb);
            page.Controls.Add(installPython);

            Label privacy = new Label();
            privacy.Text = "目标 QQ 与原始私聊只留在本机和私有导出目录，公开报告使用“本机账号 / 对方账号”。\r\n续跑时保留私有目录；使用“保留临时目录”后务必人工清理。";
            privacy.ForeColor = Muted;
            privacy.AutoSize = true;
            privacy.Location = new Point(158, y + 43);
            page.Controls.Add(privacy);
        }

        private void BuildEnvironmentPage(Panel page)
        {
            SoftPanel card = new SoftPanel();
            card.Location = new Point(24, 16);
            card.Size = new Size(912, 430);
            card.CornerRadius = 18;
            card.FillColor = White;
            card.BackColor = White;
            card.BorderColor = BorderSoft;
            page.Controls.Add(card);

            Label title = new Label();
            title.Text = "运行前检查";
            title.Font = new Font("Microsoft YaHei UI", 13F, FontStyle.Bold);
            title.ForeColor = AccentDark;
            title.AutoSize = true;
            title.Location = new Point(22, 18);
            card.Controls.Add(title);

            Label text = new Label();
            text.Text =
                "报告模式\r\n" +
                "• 标准 Windows 包已附带 runtime\\node.exe；若该文件缺失，则需要 Node.js 18+。\r\n" +
                "• 群聊支持 QQNT 提取和 JSON 输入；私聊支持从 QQNT 提取本机账号与指定目标 QQ 的年度记录。\r\n" +
                "• 推荐先“生成配置骨架”，按需补主题、成员称呼和精选图片后再生成正式版。\r\n\r\n" +
                "QQNT 模式\r\n" +
                "• 只支持 Windows，并且需要当前已登录的 QQ 与 Python 3.11+。\r\n" +
                "• 没有 Python 时点击“辅助安装 Python”，会尝试用 winget 安装 Python 3.12 和导出依赖。\r\n" +
                "• 群聊页提取指定群；私聊页填写本机 QQ 和目标 QQ 后提取该私聊的 JSON。\r\n" +
                "• nt_db 应指向 ...\\nt_qq\\nt_db，不要指向单个 .db 或旧备份；可点击“查找 nt_db”。\r\n" +
                "• 已有 Python 但缺依赖时，点击“安装导出依赖”；安装依赖只访问包源，不上传聊天。\r\n" +
                "• 内置导出器有 QQ 版本适配范围；更新 QQ 后若解密失败，可改用 JSON 输入。\r\n\r\n" +
                "隐私\r\n" +
                "• 只处理本人有权读取的账号和数据。\r\n" +
                "• 对外分享只取 report 文件夹；不要分享私有导出目录、配置骨架或成员映射。";
            text.ForeColor = Color.FromArgb(68, 66, 88);
            text.Font = new Font("Microsoft YaHei UI", 9.5F);
            text.AutoSize = true;
            text.Location = new Point(24, 56);
            card.Controls.Add(text);

            btnNodeCheck = MakeSecondaryButton("检查 Node.js", 22, 372, 135);
            btnNodeCheck.Click += delegate { CheckNodeAndLog(); };
            card.Controls.Add(btnNodeCheck);

            btnInstallDeps = MakeSecondaryButton("安装导出依赖", 170, 372, 150);
            btnInstallDeps.Click += delegate { RunInstallDependencies(); };
            card.Controls.Add(btnInstallDeps);

            Button manual = MakeSecondaryButton("打开使用说明", 334, 372, 140);
            manual.Click += delegate { OpenFile(Path.Combine(appDir, "README.md")); };
            card.Controls.Add(manual);

            btnPythonDownload = MakeSecondaryButton("打开 Python 下载", 488, 372, 165);
            btnPythonDownload.Click += delegate { OpenFileOrUrl("https://www.python.org/downloads/windows/"); };
            card.Controls.Add(btnPythonDownload);
        }

        private Panel BuildFooter()
        {
            Panel footer = new Panel();
            footer.Dock = DockStyle.Bottom;
            footer.Height = 188;
            footer.BackColor = White;
            footer.Padding = new Padding(16);

            lblStatus = new Label();
            lblStatus.Text = "就绪";
            lblStatus.ForeColor = AccentDark;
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
            logLabel.ForeColor = AccentDark;
            footer.Controls.Add(logLabel);

            txtLog = new TextBox();
            txtLog.Multiline = true;
            txtLog.ReadOnly = true;
            txtLog.ScrollBars = ScrollBars.Vertical;
            txtLog.BackColor = Color.FromArgb(248, 247, 251);
            txtLog.ForeColor = Color.FromArgb(41, 39, 58);
            txtLog.Font = new Font("Consolas", 9F);
            txtLog.Location = new Point(18, 68);
            txtLog.Size = new Size(904, 104);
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
            page.Controls.Add(MakeLabel(labelText, 30, y + 4, 115));
            TextBox box = MakeTextBox(0, 0, 660);
            WrapModernInput(page, box, 154, y - 2, 680);

            Button browse = MakeSecondaryButton("浏览…", 846, y - 2, 82);
            browse.Click += delegate
            {
                string selected = directory
                    ? BrowseFolder(box.Text)
                    : BrowseFile(fileFilter, box.Text);
                if (!String.IsNullOrEmpty(selected)) box.Text = selected;
            };
            page.Controls.Add(browse);
            y += 34;
            return box;
        }

        private TextBox AddTextRow(Panel page, string labelText, ref int y, string hint)
        {
            page.Controls.Add(MakeLabel(labelText, 30, y + 4, 115));
            TextBox box = MakeTextBox(0, 0, 410);
            WrapModernInput(page, box, 154, y - 2, 430);
            page.Controls.Add(MakeHint(hint, 600, y + 4));
            y += 34;
            return box;
        }

        private void WrapModernInput(
            Panel parent,
            TextBox box,
            int x,
            int y,
            int width
        )
        {
            SoftPanel shell = new SoftPanel();
            shell.Location = new Point(x, y);
            shell.Size = new Size(width, 32);
            shell.CornerRadius = 9;
            shell.FillColor = White;
            shell.BackColor = White;
            shell.BorderColor = BorderSoft;
            box.BorderStyle = BorderStyle.None;
            box.BackColor = White;
            box.ForeColor = Ink;
            box.Font = new Font("Microsoft YaHei UI", 9.5F);
            box.Location = new Point(11, 5);
            box.Size = new Size(width - 22, 23);
            shell.Controls.Add(box);
            parent.Controls.Add(shell);
        }

        private SoftPanel MakeInfoCard(
            Panel parent,
            int x,
            int y,
            int width,
            int height,
            string title,
            string body
        )
        {
            SoftPanel card = new SoftPanel();
            card.Location = new Point(x, y);
            card.Size = new Size(width, height);
            card.CornerRadius = 12;
            card.FillColor = GuideFill;
            card.BackColor = GuideFill;
            card.BorderColor = GuideBorder;
            parent.Controls.Add(card);

            Label heading = new Label();
            heading.Text = title;
            heading.ForeColor = AccentDark;
            heading.Font = new Font("Microsoft YaHei UI", 8.8F, FontStyle.Bold);
            heading.AutoSize = true;
            heading.Location = new Point(14, 8);
            card.Controls.Add(heading);

            Label text = new Label();
            text.Text = body;
            text.ForeColor = Muted;
            text.Font = new Font("Microsoft YaHei UI", 8.3F);
            text.AutoSize = true;
            text.Location = new Point(14, 27);
            card.Controls.Add(text);
            return card;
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
            box.BorderStyle = BorderStyle.None;
            box.BackColor = White;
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
            SoftButton button = new SoftButton();
            button.Text = text;
            button.Location = new Point(x, y);
            button.Size = new Size(width, 34);
            button.FillColor = Lime;
            button.HoverColor = AccentDark;
            button.BorderColor = Lime;
            button.TextColor = White;
            button.CornerRadius = 10;
            button.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            return button;
        }

        private Button MakeSecondaryButton(string text, int x, int y, int width)
        {
            SoftButton button = new SoftButton();
            button.Text = text;
            button.Location = new Point(x, y);
            button.Size = new Size(width, 34);
            button.FillColor = White;
            button.HoverColor = AccentSoft;
            button.BorderColor = BorderSoft;
            button.TextColor = Ink;
            button.CornerRadius = 10;
            button.Font = UiFont;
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

        private void RunPrivateReport(bool exportOnly)
        {
            string qq = txtPrivateQq.Text.Trim();
            string db = txtPrivateDb.Text.Trim();
            string target = txtPrivateTarget.Text.Trim();
            string output = txtPrivateOutput.Text.Trim();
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
            if (String.IsNullOrEmpty(target))
            {
                ShowWarning("请填写要提取私聊记录的目标 QQ 号。");
                return;
            }
            if (String.IsNullOrEmpty(output))
            {
                ShowWarning("请选择私聊报告输出目录。");
                return;
            }

            List<string> args = new List<string>();
            args.Add("--private");
            args.Add("--qqnt");
            AddArg(args, "--qq", qq);
            AddArg(args, "--target-qq", target);
            AddArg(args, "--qq-db-dir", db);
            AddArg(args, "--output", output);
            AddOptional(args, "--qq-export-dir", txtPrivateExportDir.Text.Trim());
            AddOptional(args, "--python", txtPrivatePython.Text.Trim());
            if (exportOnly) args.Add("--qqnt-export-only");
            if (!exportOnly && chkPrivatePdf.Checked) args.Add("--pdf");
            if (chkPrivateInstallDeps.Checked) args.Add("--qqnt-install-deps");
            if (chkPrivateResume.Checked) args.Add("--qqnt-resume");
            if (chkPrivateNoMedia.Checked) args.Add("--qqnt-no-media");
            if (chkPrivateKeepTemp.Checked) args.Add("--qqnt-keep-temp");

            string exportDir = txtPrivateExportDir.Text.Trim();
            if (String.IsNullOrEmpty(exportDir))
            {
                exportDir = output.TrimEnd('\\', '/') + "-private-qqnt-export";
            }
            if (exportOnly)
            {
                StartNode(args, "private-export", exportDir, null, false);
            }
            else
            {
                StartNode(
                    args,
                    "private-report",
                    output,
                    Path.Combine(output, "report", "index.html"),
                    chkPrivateOpenReport.Checked
                );
            }
        }

        private void RunDoctor()
        {
            RunDoctor(txtPython);
        }

        private void RunDoctor(TextBox pythonBox)
        {
            List<string> args = new List<string>();
            args.Add("--qqnt-doctor");
            AddOptional(args, "--python", pythonBox == null ? "" : pythonBox.Text.Trim());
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
            ConfirmInstallPython(txtPython);
        }

        private void ConfirmInstallPython(TextBox pythonBox)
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
            AddOptional(args, "--python", pythonBox == null ? "" : pythonBox.Text.Trim());
            StartNode(args, "python-install", null, null, false);
        }

        private void LocateNtDb()
        {
            LocateNtDb(txtQq, txtQqDb);
        }

        private void LocateNtDb(TextBox qqBox, TextBox dbBox)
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

            string qq = qqBox == null ? "" : qqBox.Text.Trim();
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
            dbBox.Text = selected;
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
                if (e.Data != null) BeginTaskOutput(e.Data);
            };
            process.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e)
            {
                if (e.Data != null) BeginTaskOutput(e.Data);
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
            taskOutput.Clear();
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
                    string captured = taskOutput.ToString();
                    string failureText = captured.IndexOf("PDF", StringComparison.OrdinalIgnoreCase) >= 0 &&
                        (captured.IndexOf("打印 PDF 失败", StringComparison.OrdinalIgnoreCase) >= 0 ||
                         captured.IndexOf("PDF 输出", StringComparison.OrdinalIgnoreCase) >= 0 ||
                         captured.IndexOf("目标文件失败", StringComparison.OrdinalIgnoreCase) >= 0)
                        ? "HTML 报告已经生成，但 PDF 打印未完成。请查看底部日志中的浏览器路径、尝试模式和退出码；也可先打开 HTML 报告，或到“环境与说明”检查 Edge/Chrome。"
                        : currentTaskMode == "python-install"
                        ? "Python 辅助安装未完成。请查看日志；也可以到“环境与说明”页点击“打开 Python 下载”，手动安装 Python 3.12 并勾选 Add python.exe to PATH。"
                        : currentTaskMode == "install"
                        ? "QQNT 依赖安装未完成。请检查日志中的网络、代理或 pip 提示。"
                        : currentTaskMode == "private-report" || currentTaskMode == "private-export"
                        ? "私聊任务未完成。请查看日志，核对本机 QQ、目标 QQ、nt_db 和私有导出目录；失败目录可在修复后用于“续跑”。"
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
            btnGeneratePrivate.Enabled = !busy;
            btnExportOnly.Enabled = !busy;
            btnExportPrivate.Enabled = !busy;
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

        private void BeginTaskOutput(string text)
        {
            if (IsDisposed) return;
            try
            {
                BeginInvoke((MethodInvoker)delegate
                {
                    taskOutput.AppendLine(text);
                    AppendLog(text);
                });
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
            if (mode == "private-report") return "生成私聊年度报告";
            if (mode == "private-export") return "导出指定私聊";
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
