// Agent office.exe: pick your projects, press Run.
// Plain Windows Forms, C# 5, so the compiler that ships with Windows can build it (see build.bat).
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Agent office")]
[assembly: AssemblyProduct("Agent office")]
[assembly: AssemblyDescription("Choose projects and start the agent office")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Program
{
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    [STAThread]
    static void Main()
    {
        bool first;
        using (new Mutex(true, "AgentOfficeLauncher", out first))
        {
            try { SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            if (!first) { MessageBox.Show("Agent office is already open. Look for it in the taskbar.", "Agent office"); return; }
            if (!File.Exists(Path.Combine(Office.Home, "server.js")))
            {
                MessageBox.Show("Agent office cannot find its other files.\n\nUnzip the whole folder first, and keep this app inside it.", "Agent office", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }
            Application.Run(new MainForm());
        }
    }
}

/// <summary>The saved project list, and everything that talks to Node.js.</summary>
static class Office
{
    public static readonly string Home = AppDomain.CurrentDomain.BaseDirectory;
    public static readonly bool Windows = Environment.OSVersion.Platform == PlatformID.Win32NT;
    static readonly string ListFile = Path.Combine(Home, "projects.txt");
    static readonly string Port = Environment.GetEnvironmentVariable("PORT") ?? "4141";
    public static readonly string Url = "http://localhost:" + Port;
    static string node = "node";

    // ---- projects.txt: one folder per line, shared with "Start office.bat"
    static string Clean(string line) { return line.Trim().Trim('"', '\'').Trim(); }
    static string[] Lines() { return File.Exists(ListFile) ? File.ReadAllLines(ListFile, Encoding.UTF8) : new string[0]; }
    public static bool Same(string a, string b)
    {
        try { a = Path.GetFullPath(a); b = Path.GetFullPath(b); } catch { }
        return string.Equals(a.TrimEnd('\\', '/'), b.TrimEnd('\\', '/'), Windows ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);
    }
    public static List<string> Load() { return Lines().Select(Clean).Where(l => l != "" && !l.StartsWith("#")).ToList(); }
    static void Save(IEnumerable<string> lines) { File.WriteAllLines(ListFile, lines.ToArray(), new UTF8Encoding(false)); }
    public static void Add(string folder)
    {
        var lines = Lines().ToList();
        if (lines.Count == 0) lines.Add("# Projects the office watches, one folder per line. Lines that start with # are ignored.");
        lines.Add(folder);
        Save(lines);
    }
    public static void Remove(string folder) { Save(Lines().Where(l => l.TrimStart().StartsWith("#") || !Same(Clean(l), folder))); }

    // ---- Node.js
    // Windows argument rules: double the backslashes that come before a quote.
    static string Quote(string a)
    {
        var s = new StringBuilder("\"");
        int slashes = 0;
        foreach (char c in a)
        {
            if (c == '\\') { slashes++; continue; }
            s.Append('\\', c == '"' ? slashes * 2 + 1 : slashes); slashes = 0; s.Append(c);
        }
        return s.Append('\\', slashes * 2).Append('"').ToString();
    }

    static ProcessStartInfo Info(params string[] args)
    {
        var i = new ProcessStartInfo(node, string.Join(" ", args.Select(Quote).ToArray()));
        i.WorkingDirectory = Home;
        i.UseShellExecute = false;
        i.CreateNoWindow = true;
        i.RedirectStandardInput = i.RedirectStandardOutput = i.RedirectStandardError = true;
        i.StandardOutputEncoding = i.StandardErrorEncoding = Encoding.UTF8;
        return i;
    }

    static string RunNode(params string[] args)
    {
        var text = new StringBuilder();
        using (var p = new Process())
        {
            p.StartInfo = Info(args);
            DataReceivedEventHandler keep = (s, e) => { if (e.Data != null) lock (text) text.AppendLine(e.Data); };
            p.OutputDataReceived += keep; p.ErrorDataReceived += keep;
            p.Start(); p.StandardInput.Close(); p.BeginOutputReadLine(); p.BeginErrorReadLine();
            if (!p.WaitForExit(20000)) { p.Kill(); throw new Problem("Node.js did not answer. Try again."); }
            p.WaitForExit();
        }
        lock (text) return text.ToString();
    }

    public class Problem : Exception { public bool Node; public Problem(string m, bool node = false) : base(m) { Node = node; } }

    static void FindNode()
    {
        var places = new List<string> { "node" };
        var own = Path.Combine(Home, "node", "node.exe"); // the download for friends brings its own copy
        if (File.Exists(own)) places.Insert(0, own);
        if (Windows) // a fresh install may not be on the PATH of programs that are already open
            foreach (var v in new[] { "ProgramFiles", "ProgramW6432", "LOCALAPPDATA" })
            {
                var root = Environment.GetEnvironmentVariable(v);
                if (!string.IsNullOrEmpty(root)) places.Add(Path.Combine(root, v == "LOCALAPPDATA" ? "Programs\\nodejs\\node.exe" : "nodejs\\node.exe"));
            }
        foreach (var place in places)
        {
            string version;
            try { node = place; version = RunNode("--version").Trim(); }
            catch (Win32Exception) { continue; }
            int major;
            if (!int.TryParse(version.TrimStart('v').Split('.')[0], out major)) continue;
            if (major < 18) throw new Problem("Agent office needs Node.js 18 or newer. You have " + version + ".", true);
            return;
        }
        throw new Problem("Agent office needs Node.js, which is free. Install the LTS version, then press Run again.", true);
    }

    static bool Answers()
    {
        try
        {
            var r = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + Port + "/api/projects");
            r.Proxy = null; r.Timeout = 1000;
            using (var a = r.GetResponse()) using (var s = new StreamReader(a.GetResponseStream())) return s.ReadToEnd().StartsWith("[");
        }
        catch (WebException) { return false; }
    }

    /// <summary>Connects the projects and starts the server. Returns once the office answers.</summary>
    public static Process Start(List<string> folders, Action<string> stopped)
    {
        FindNode();
        if (Answers()) throw new Problem("An office is already running in another window. Close that one, then press Run.");
        var skipped = RunNode(new[] { Path.Combine(Home, "install.js") }.Concat(folders).ToArray()).Split('\n').Where(l => l.StartsWith("Skipped")).ToArray();
        if (skipped.Length > 0) throw new Problem(skipped[0].Trim());

        var last = "";
        var p = new Process();
        p.StartInfo = Info(new[] { Path.Combine(Home, "server.js") }.Concat(folders).ToArray());
        p.StartInfo.EnvironmentVariables["AGENT_OFFICE_LAUNCHER"] = "1"; // the server then closes with this app
        p.OutputDataReceived += (s, e) => { };
        p.ErrorDataReceived += (s, e) => { if (!string.IsNullOrEmpty(e.Data)) last = e.Data; };
        p.EnableRaisingEvents = true;
        p.Start(); p.BeginOutputReadLine(); p.BeginErrorReadLine();
        for (int i = 0; i < 60; i++)
        {
            if (p.HasExited) throw new Problem("The office could not start. " + last);
            if (Answers())
            {
                p.Exited += (s, e) => stopped(last);
                if (p.HasExited) throw new Problem("The office stopped right away. " + last);
                return p;
            }
            Thread.Sleep(150);
        }
        Stop(p);
        throw new Problem("The office took too long to start. Try again.");
    }

    public static void Stop(Process p)
    {
        try { p.StandardInput.Close(); if (!p.WaitForExit(2000)) p.Kill(); } catch { }
    }

    public static void Disconnect(string folder)
    {
        if (!Directory.Exists(folder)) return;
        FindNode();
        RunNode(Path.Combine(Home, "install.js"), "--remove", folder);
    }

    public static void Open(string url) { try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { } }
}

class MainForm : Form
{
    static readonly Color Night = Color.FromArgb(0x11, 0x1a, 0x2e), Panel_ = Color.FromArgb(0x18, 0x24, 0x3e), Field = Color.FromArgb(0x22, 0x32, 0x53),
        Line = Color.FromArgb(0x38, 0x50, 0x79), Paper = Color.FromArgb(0xff, 0xf6, 0xe3), Soft = Color.FromArgb(0xb9, 0xc7, 0xe0),
        Accent = Color.FromArgb(0x7c, 0xc8, 0xff), Ink = Color.FromArgb(0x06, 0x21, 0x3a), Good = Color.FromArgb(0x7f, 0xd0, 0x8a), Bad = Color.FromArgb(0xff, 0x9d, 0x8e);

    readonly float scale;
    readonly ListBox list = new ListBox();
    readonly Label empty = new Label(), status = new Label();
    readonly LinkLabel getNode = new LinkLabel();
    readonly Button add, remove, run, open;
    readonly Font bold, small;
    Process server;
    bool busy, closing;

    int S(int n) { return (int)Math.Round(n * scale); }

    public MainForm()
    {
        using (var g = CreateGraphics()) scale = Math.Max(1f, g.DpiX / 96f);
        AutoScaleMode = AutoScaleMode.None;
        Text = "Agent office";
        Font = new Font("Segoe UI", 10f);
        bold = new Font("Segoe UI", 11f, FontStyle.Bold);
        small = new Font("Segoe UI", 9f);
        BackColor = Panel_; ForeColor = Paper;
        ClientSize = new Size(S(560), S(540));
        MinimumSize = new Size(S(480), S(500));
        StartPosition = FormStartPosition.CenterScreen;
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

        var banner = new Banner { Dock = DockStyle.Top, Height = S(150), BackColor = Night };
        int w = ClientSize.Width, h = ClientSize.Height, m = S(20);
        var title = new Label { Text = "Projects to watch", Font = new Font("Segoe UI", 14f, FontStyle.Bold), AutoSize = true, Location = new Point(m - S(3), S(164)) };

        list.SetBounds(m, S(202), w - 2 * m, h - S(202) - S(176));
        list.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
        list.BackColor = Night; list.ForeColor = Paper; list.BorderStyle = BorderStyle.FixedSingle;
        list.DrawMode = DrawMode.OwnerDrawFixed; list.ItemHeight = S(50); list.IntegralHeight = false;
        list.AccessibleName = "Projects to watch";
        list.DrawItem += DrawProject;
        list.SelectedIndexChanged += (s, e) => Refresh_();
        list.KeyDown += (s, e) => { if (e.KeyCode == Keys.Delete) RemoveSelected(); };
        list.Resize += (s, e) => list.Invalidate();

        empty.Text = "No projects yet.\nPress Add folder and choose your Unity project,\nor drag the folder here.";
        empty.TextAlign = ContentAlignment.MiddleCenter; empty.ForeColor = Soft; empty.BackColor = Night;
        empty.SetBounds(m + 2, S(204), w - 2 * m - 4, list.Height - 4); empty.Anchor = list.Anchor;

        var bottom = AnchorStyles.Bottom | AnchorStyles.Left;
        add = MakeButton("Add folder...", m, h - S(164), S(130), bottom, false); add.Click += (s, e) => Browse();
        remove = MakeButton("Remove", m + S(140), h - S(164), S(100), bottom, false); remove.Click += (s, e) => RemoveSelected();

        status.SetBounds(m - S(3), h - S(114), w - 2 * m + S(6), S(44)); status.Anchor = bottom | AnchorStyles.Right; status.ForeColor = Soft;
        getNode.Text = "Get Node.js"; getNode.AutoSize = true; getNode.LinkColor = getNode.ActiveLinkColor = Accent; getNode.Visible = false;
        getNode.Location = new Point(m + S(260), h - S(155)); getNode.Anchor = bottom; getNode.LinkClicked += (s, e) => Office.Open("https://nodejs.org");

        run = MakeButton("Run", m, h - S(62), w - 2 * m - S(160), bottom | AnchorStyles.Right, true); run.Font = bold; run.Click += (s, e) => { if (server == null) Run(true); else Halt(); };
        open = MakeButton("Open office", w - m - S(150), h - S(62), S(150), AnchorStyles.Bottom | AnchorStyles.Right, false); open.Click += (s, e) => Office.Open(Office.Url);

        Controls.AddRange(new Control[] { empty, list, title, add, remove, getNode, status, run, open, banner });
        AcceptButton = run;
        AllowDrop = true;
        DragEnter += (s, e) => { if (e.Data.GetDataPresent(DataFormats.FileDrop)) e.Effect = DragDropEffects.Copy; };
        DragDrop += (s, e) => AddFolders((string[])e.Data.GetData(DataFormats.FileDrop));
        FormClosing += (s, e) => { closing = true; if (server != null) Office.Stop(server); };

        foreach (var p in Office.Load()) list.Items.Add(p);
        if (list.Items.Count > 0) Say("Ready. Press Run to open the office.", Soft);
        Refresh_();
    }

    Button MakeButton(string text, int x, int y, int w, AnchorStyles anchor, bool main)
    {
        var b = new FlatButton { Text = text, FlatStyle = FlatStyle.Flat, Anchor = anchor, BackColor = main ? Accent : Field, ForeColor = main ? Ink : Paper, UseVisualStyleBackColor = false };
        b.SetBounds(x, y, w, S(main || text == "Open office" ? 42 : 36));
        b.FlatAppearance.BorderColor = main ? Accent : Line;
        b.FlatAppearance.MouseOverBackColor = main ? Color.FromArgb(0xa3, 0xd8, 0xff) : Line;
        return b;
    }

    void DrawProject(object sender, DrawItemEventArgs e)
    {
        if (e.Index < 0) return;
        var folder = (string)list.Items[e.Index];
        bool there = Directory.Exists(folder), on = (e.State & DrawItemState.Selected) != 0;
        using (var b = new SolidBrush(on ? Field : Night)) e.Graphics.FillRectangle(b, e.Bounds);
        if (on) using (var b = new SolidBrush(Accent)) e.Graphics.FillRectangle(b, e.Bounds.X, e.Bounds.Y, S(3), e.Bounds.Height);
        var name = Path.GetFileName(folder.TrimEnd('\\', '/')); if (name == "") name = folder;
        var flags = TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix;
        TextRenderer.DrawText(e.Graphics, name, bold, new Rectangle(e.Bounds.X + S(12), e.Bounds.Y + S(4), e.Bounds.Width - S(20), S(22)), Paper, flags | TextFormatFlags.EndEllipsis);
        TextRenderer.DrawText(e.Graphics, there ? folder : "Folder not found: " + folder, small, new Rectangle(e.Bounds.X + S(12), e.Bounds.Y + S(26), e.Bounds.Width - S(20), S(19)), there ? Soft : Bad, flags | TextFormatFlags.PathEllipsis);
    }

    void Say(string text, Color color) { status.Text = text; status.ForeColor = color; }

    void Refresh_()
    {
        empty.Visible = list.Items.Count == 0; if (empty.Visible) empty.BringToFront();
        add.Enabled = !busy;
        remove.Enabled = !busy && list.SelectedIndex >= 0;
        run.Enabled = !busy && list.Items.Count > 0;
        run.Text = busy ? "Please wait..." : server == null ? "Run" : "Stop";
        open.Enabled = !busy && server != null;
        foreach (var b in new[] { add, remove, open }) b.BackColor = b.Enabled ? Field : Panel_;
        run.BackColor = run.Enabled ? Accent : Field; run.FlatAppearance.BorderColor = run.BackColor;
    }

    // ---- choosing folders
    void Browse()
    {
        string folder = null;
        try { if (Office.Windows) { if (!FolderPicker.Show(Handle, "Choose a project folder", out folder)) return; } } catch { folder = null; }
        if (folder == null)
            using (var d = new FolderBrowserDialog { Description = "Choose a project folder", ShowNewFolderButton = false })
            { if (d.ShowDialog(this) != DialogResult.OK) return; folder = d.SelectedPath; }
        AddFolders(new[] { folder });
    }

    void AddFolders(string[] folders)
    {
        if (busy || folders == null) return;
        var added = new List<string>();
        string note = null;
        foreach (var f in folders)
        {
            if (!Directory.Exists(f)) { note = "Please choose a folder, not a file."; continue; }
            // people often pick Assets, one level too deep
            var folder = Path.GetFileName(f.TrimEnd('\\', '/')) == "Assets" && Directory.Exists(Path.Combine(Path.GetDirectoryName(f.TrimEnd('\\', '/')), "ProjectSettings")) ? Path.GetDirectoryName(f.TrimEnd('\\', '/')) : f;
            if (list.Items.Cast<string>().Any(p => Office.Same(p, folder))) { note = Path.GetFileName(folder) + " is already on the list."; continue; }
            try { Office.Add(folder); } catch (Exception e) { note = "Could not save the list. " + e.Message; continue; }
            list.Items.Add(folder); list.SelectedIndex = list.Items.Count - 1; added.Add(Path.GetFileName(folder.TrimEnd('\\', '/')));
        }
        if (added.Count > 0) { Say("Added " + string.Join(" and ", added.ToArray()) + (server == null ? ". Press Run to open the office." : "."), Soft); if (server != null) Restart(); }
        else if (note != null) Say(note, Bad);
        Refresh_();
    }

    void RemoveSelected()
    {
        if (busy || list.SelectedIndex < 0) return;
        var folder = (string)list.SelectedItem; var name = Path.GetFileName(folder.TrimEnd('\\', '/'));
        try { Office.Remove(folder); } catch (Exception e) { Say("Could not save the list. " + e.Message, Bad); return; }
        list.Items.RemoveAt(list.SelectedIndex);
        Work("Disconnecting " + name + "...", () => Office.Disconnect(folder), () =>
        {
            Say(name + " is no longer watched.", Soft);
            if (server != null) { if (list.Items.Count > 0) Restart(); else Halt(); }
        });
    }

    // ---- running
    void Work(string message, Action job, Action then)
    {
        busy = true; getNode.Visible = false; Say(message, Soft); Refresh_();
        ThreadPool.QueueUserWorkItem(_ =>
        {
            Exception wrong = null;
            try { job(); } catch (Exception e) { wrong = e; }
            Later(() =>
            {
                busy = false;
                if (wrong == null) then();
                else { var p = wrong as Office.Problem; Say(p != null ? p.Message : "Something went wrong. " + wrong.Message, Bad); getNode.Visible = p != null && p.Node; }
                Refresh_();
            });
        });
    }
    void Later(Action a) { try { if (!closing && IsHandleCreated) BeginInvoke(a); } catch (InvalidOperationException) { } }

    void Run(bool browser)
    {
        var folders = list.Items.Cast<string>().Where(Directory.Exists).ToList();
        if (folders.Count == 0) { Say("None of these folders can be found. Add your project again.", Bad); return; }
        Process started = null;
        Work("Opening the office...", () =>
        {
            Process p = null;
            p = Office.Start(folders, why => Later(() => { if (server != p) return; server = null; Say("The office stopped. " + why, Bad); Refresh_(); }));
            started = p;
            if (closing) Office.Stop(p);
        }, () =>
        {
            server = started;
            Say("The office is open. Keep this window open while you work.\nNew here? Start a new Claude Code session in each project.", Good);
            if (browser) Office.Open(Office.Url);
        });
    }
    void Halt() { var p = server; server = null; Work("Closing the office...", () => Office.Stop(p), () => Say("The office is closed.", Soft)); }
    void Restart() { var p = server; server = null; Work("Updating the office...", () => Office.Stop(p), () => Run(false)); }
}

/// <summary>A button whose text stays readable on a dark background when it is disabled.</summary>
class FlatButton : Button
{
    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        if (Enabled) return;
        var inside = Rectangle.Inflate(ClientRectangle, -2, -2);
        using (var b = new SolidBrush(BackColor)) e.Graphics.FillRectangle(b, inside);
        TextRenderer.DrawText(e.Graphics, Text, Font, inside, Color.FromArgb(0x93, 0xa3, 0xc2), TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
    }
}

/// <summary>A strip of the office, drawn with sharp pixels.</summary>
class Banner : Control
{
    readonly Image picture;
    public Banner()
    {
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
        TabStop = false; AccessibleRole = AccessibleRole.Graphic; AccessibleName = "The agent office";
        var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("banner.png");
        if (s != null) picture = Image.FromStream(s);
    }
    protected override void OnPaint(PaintEventArgs e)
    {
        if (picture == null) return;
        e.Graphics.InterpolationMode = InterpolationMode.NearestNeighbor; e.Graphics.PixelOffsetMode = PixelOffsetMode.Half;
        float f = Math.Max(Width / (float)picture.Width, Height / (float)picture.Height), w = picture.Width * f, h = picture.Height * f;
        e.Graphics.DrawImage(picture, (Width - w) / 2, (Height - h) / 2, w, h);
    }
}

/// <summary>The modern Windows folder window. Browse() falls back to the old one if this is missing.</summary>
static class FolderPicker
{
    public static bool Show(IntPtr owner, string title, out string folder)
    {
        folder = null;
        var d = (IFileDialog)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7"), true));
        try
        {
            uint options; d.GetOptions(out options);
            d.SetOptions(options | 0x20 | 0x40); // pick folders, real folders only
            d.SetTitle(title);
            int r = d.Show(owner);
            if (r == unchecked((int)0x800704C7)) return false; // cancelled
            Marshal.ThrowExceptionForHR(r);
            IShellItem item; d.GetResult(out item);
            item.GetDisplayName(0x80058000, out folder);
            return true;
        }
        finally { Marshal.ReleaseComObject(d); }
    }

    [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IFileDialog
    {
        [PreserveSig] int Show(IntPtr owner);
        void SetFileTypes(uint count, IntPtr types);
        void SetFileTypeIndex(uint i);
        void GetFileTypeIndex(out uint i);
        void Advise(IntPtr events, out uint cookie);
        void Unadvise(uint cookie);
        void SetOptions(uint options);
        void GetOptions(out uint options);
        void SetDefaultFolder(IShellItem item);
        void SetFolder(IShellItem item);
        void GetFolder(out IShellItem item);
        void GetCurrentSelection(out IShellItem item);
        void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string name);
        void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string name);
        void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string title);
        void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string text);
        void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string text);
        void GetResult(out IShellItem item);
    }

    [ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItem
    {
        void BindToHandler(IntPtr context, ref Guid handler, ref Guid iid, out IntPtr result);
        void GetParent(out IShellItem item);
        void GetDisplayName(uint kind, [MarshalAs(UnmanagedType.LPWStr)] out string name);
    }
}
