using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Crazy_Batto Capture Studio Setup")]
[assembly: AssemblyDescription("Installationsprogramm")]
[assembly: AssemblyCompany("Crazy_Batto")]
[assembly: AssemblyProduct("Crazy_Batto Capture Studio")]
[assembly: AssemblyVersion("0.2.0.0")]

internal sealed class SetupForm : Form
{
    private const string Product = "Crazy_Batto Capture Studio";
    private const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\CrazyBattoCaptureStudio";
    private readonly string payload;
    private readonly TextBox location;
    private readonly CheckBox accept;
    private readonly CheckBox desktop;
    private readonly CheckBox startMenu;
    private readonly CheckBox launchAfter;
    private readonly Button install;

    private SetupForm(string payloadDirectory)
    {
        payload = payloadDirectory;
        Text = Product + " Setup";
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        ClientSize = new Size(840, 690);
        BackColor = Color.FromArgb(10, 12, 16);
        ForeColor = Color.FromArgb(244, 239, 227);
        Font = new Font("Segoe UI", 9F);
        Icon = LoadIcon(payload);

        Panel header = new Panel();
        header.SetBounds(0, 0, 840, 104);
        header.BackColor = Color.FromArgb(20, 22, 27);
        Controls.Add(header);
        PictureBox logo = new PictureBox();
        logo.SetBounds(24, 16, 68, 68);
        logo.SizeMode = PictureBoxSizeMode.Zoom;
        string logoPath = Path.Combine(payload, "assets", "brand-logo.png");
        if (File.Exists(logoPath)) logo.Image = Image.FromFile(logoPath);
        header.Controls.Add(logo);
        Label title = MakeLabel(Product, 20F, true, Color.FromArgb(226, 189, 111));
        title.SetBounds(112, 22, 680, 34);
        header.Controls.Add(title);
        Label subtitle = MakeLabel("Windows-Installation  |  Version 0.2.0", 10F, false, Color.FromArgb(169, 174, 181));
        subtitle.SetBounds(114, 59, 680, 22);
        header.Controls.Add(subtitle);

        Label intro = MakeLabel("Installationsordner auswählen und Nutzungsbedingungen lesen.", 11F, false, ForeColor);
        intro.SetBounds(28, 120, 780, 26);
        Controls.Add(intro);

        Label licenseTitle = MakeLabel("NUTZUNGSBEDINGUNGEN", 9F, true, Color.FromArgb(226, 189, 111));
        licenseTitle.SetBounds(28, 154, 780, 22);
        Controls.Add(licenseTitle);
        RichTextBox eula = new RichTextBox();
        eula.SetBounds(28, 180, 784, 278);
        eula.ReadOnly = true;
        eula.BorderStyle = BorderStyle.FixedSingle;
        eula.BackColor = Color.FromArgb(18, 20, 25);
        eula.ForeColor = Color.FromArgb(224, 225, 228);
        eula.Font = new Font("Segoe UI", 9F);
        string eulaPath = Path.Combine(payload, "LICENSES", "EULA.txt");
        eula.Text = File.Exists(eulaPath) ? File.ReadAllText(eulaPath) : "Die Nutzungsbedingungen fehlen. Installation abgebrochen.";
        Controls.Add(eula);

        accept = new CheckBox();
        accept.Text = "Ich habe die Nutzungsbedingungen gelesen und akzeptiere sie.";
        accept.SetBounds(30, 468, 770, 26);
        accept.ForeColor = ForeColor;
        accept.CheckedChanged += delegate { install.Enabled = accept.Checked; };
        Controls.Add(accept);

        Label folderLabel = MakeLabel("Installationsordner", 9F, true, ForeColor);
        folderLabel.SetBounds(28, 505, 780, 20);
        Controls.Add(folderLabel);
        location = new TextBox();
        location.SetBounds(28, 529, 660, 30);
        location.Text = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Product);
        location.BackColor = Color.FromArgb(22, 24, 29);
        location.ForeColor = ForeColor;
        location.BorderStyle = BorderStyle.FixedSingle;
        Controls.Add(location);
        Button browse = MakeButton("Durchsuchen…", false);
        browse.SetBounds(698, 527, 114, 34);
        browse.Click += Browse;
        Controls.Add(browse);

        desktop = MakeCheck("Desktop-Verknüpfung", 30, 570, true);
        startMenu = MakeCheck("Startmenü", 252, 570, true);
        launchAfter = MakeCheck("Nach der Installation starten", 435, 570, true);

        Label footer = MakeLabel("Eigenständige PC-Aufnahme. OBS ist nicht erforderlich.", 8.5F, false, Color.FromArgb(155, 160, 168));
        footer.SetBounds(28, 625, 570, 20);
        Controls.Add(footer);
        install = MakeButton("Installieren", true);
        install.SetBounds(642, 614, 170, 48);
        install.Enabled = false;
        install.Click += Install;
        Controls.Add(install);
    }

    private static Label MakeLabel(string text, float size, bool bold, Color color)
    {
        return new Label { Text = text, AutoSize = false, Font = new Font("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular), ForeColor = color, BackColor = Color.Transparent };
    }

    private static Button MakeButton(string text, bool primary)
    {
        Button button = new Button();
        button.Text = text;
        button.FlatStyle = FlatStyle.Flat;
        button.FlatAppearance.BorderColor = Color.FromArgb(192, 154, 79);
        button.FlatAppearance.BorderSize = 1;
        button.BackColor = primary ? Color.FromArgb(211, 172, 91) : Color.FromArgb(28, 30, 35);
        button.ForeColor = primary ? Color.FromArgb(20, 18, 13) : Color.FromArgb(244, 239, 227);
        button.Font = new Font("Segoe UI", 9F, FontStyle.Bold);
        button.Cursor = Cursors.Hand;
        return button;
    }

    private CheckBox MakeCheck(string text, int x, int y, bool isChecked)
    {
        CheckBox check = new CheckBox();
        check.Text = text;
        check.Checked = isChecked;
        check.SetBounds(x, y, 220, 25);
        check.ForeColor = ForeColor;
        Controls.Add(check);
        return check;
    }

    private static Icon LoadIcon(string source)
    {
        string icon = Path.Combine(source, "assets", "brand.ico");
        return File.Exists(icon) ? new Icon(icon) : SystemIcons.Application;
    }

    private void Browse(object sender, EventArgs e)
    {
        using (FolderBrowserDialog dialog = new FolderBrowserDialog())
        {
            dialog.Description = "Installationsordner auswählen";
            dialog.SelectedPath = Directory.Exists(location.Text) ? location.Text : Path.GetDirectoryName(location.Text);
            if (dialog.ShowDialog(this) == DialogResult.OK)
            {
                string selected = Path.GetFullPath(dialog.SelectedPath.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar));
                location.Text = Path.GetFileName(selected).Equals(Product, StringComparison.OrdinalIgnoreCase) ? selected : Path.Combine(selected, Product);
            }
        }
    }

    private void Install(object sender, EventArgs e)
    {
        if (String.IsNullOrWhiteSpace(location.Text))
        {
            MessageBox.Show(this, "Bitte wähle einen Installationsordner.", Product, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        string destination;
        try { destination = Path.GetFullPath(location.Text.Trim()); }
        catch (Exception ex)
        {
            MessageBox.Show(this, "Der Installationsordner ist ungültig: " + ex.Message, Product, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        string source = Path.GetFullPath(payload);
        string sourcePrefix = source.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        string destinationPrefix = destination.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        if (String.IsNullOrWhiteSpace(location.Text) || destination.Equals(source, StringComparison.OrdinalIgnoreCase) || destination.StartsWith(sourcePrefix, StringComparison.OrdinalIgnoreCase) || source.StartsWith(destinationPrefix, StringComparison.OrdinalIgnoreCase))
        {
            MessageBox.Show(this, "Bitte wähle einen gültigen Installationsordner.", Product, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        string appExe = Path.Combine(destination, Product + ".exe");
        string sourceMain = Path.Combine(source, "runtime", "resources", "app", "src", "main", "main.cjs");
        if (!File.Exists(Path.Combine(source, "runtime", "CaptureStudioRuntime.exe")) ||
            !File.Exists(sourceMain) ||
            !File.Exists(Path.Combine(source, Product + ".exe")) ||
            !File.Exists(Path.Combine(source, "LICENSES", "EULA.txt")))
        {
            MessageBox.Show(this, "Die Installationsdateien im ZIP sind unvollständig.", Product, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        try
        {
            install.Enabled = false;
            Cursor = Cursors.WaitCursor;
            CopyTree(source, destination);
            if (!File.Exists(Path.Combine(destination, "runtime", "resources", "app", "src", "main", "main.cjs")) || !File.Exists(appExe))
                throw new IOException("Die PC-App-Dateien wurden nicht vollständig installiert.");
            string uninstaller = Path.Combine(destination, "Uninstall Crazy_Batto Capture Studio.exe");
            File.Copy(Application.ExecutablePath, uninstaller, true);
            if (desktop.Checked) CreateShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Product + ".lnk"), appExe, destination, Path.Combine(destination, "assets", "brand.ico"));
            string menu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Microsoft", "Windows", "Start Menu", "Programs", Product);
            if (startMenu.Checked)
            {
                Directory.CreateDirectory(menu);
                CreateShortcut(Path.Combine(menu, Product + ".lnk"), appExe, destination, Path.Combine(destination, "assets", "brand.ico"));
                CreateShortcut(Path.Combine(menu, "Deinstallieren.lnk"), uninstaller, destination, Path.Combine(destination, "assets", "brand.ico"), "/uninstall");
            }
            using (RegistryKey key = Registry.CurrentUser.CreateSubKey(UninstallKey))
            {
                key.SetValue("DisplayName", Product);
                key.SetValue("DisplayVersion", "0.2.0");
                key.SetValue("Publisher", "Crazy_Batto");
                key.SetValue("InstallLocation", destination);
                key.SetValue("DisplayIcon", appExe);
                key.SetValue("UninstallString", "\"" + uninstaller + "\" /uninstall");
            }
            Cursor = Cursors.Default;
            DialogResult result = MessageBox.Show(this, "Crazy_Batto Capture Studio wurde installiert.", Product, MessageBoxButtons.OK, MessageBoxIcon.Information);
            if (launchAfter.Checked) Process.Start(new ProcessStartInfo(appExe) { WorkingDirectory = destination, UseShellExecute = false });
            Close();
        }
        catch (Exception ex)
        {
            Cursor = Cursors.Default;
            install.Enabled = true;
            MessageBox.Show(this, "Installation fehlgeschlagen: " + ex.Message, Product, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static void CopyTree(string source, string destination)
    {
        Directory.CreateDirectory(destination);
        foreach (string file in Directory.GetFiles(source)) File.Copy(file, Path.Combine(destination, Path.GetFileName(file)), true);
        foreach (string directory in Directory.GetDirectories(source)) CopyTree(directory, Path.Combine(destination, Path.GetFileName(directory)));
    }

    private static void CreateShortcut(string shortcutPath, string target, string workingDirectory, string icon, string arguments = "")
    {
        Type type = Type.GetTypeFromProgID("WScript.Shell");
        object shell = Activator.CreateInstance(type);
        object shortcut = type.InvokeMember("CreateShortcut", System.Reflection.BindingFlags.InvokeMethod, null, shell, new object[] { shortcutPath });
        Type shortcutType = shortcut.GetType();
        shortcutType.InvokeMember("TargetPath", System.Reflection.BindingFlags.SetProperty, null, shortcut, new object[] { target });
        shortcutType.InvokeMember("WorkingDirectory", System.Reflection.BindingFlags.SetProperty, null, shortcut, new object[] { workingDirectory });
        shortcutType.InvokeMember("IconLocation", System.Reflection.BindingFlags.SetProperty, null, shortcut, new object[] { icon });
        shortcutType.InvokeMember("Arguments", System.Reflection.BindingFlags.SetProperty, null, shortcut, new object[] { arguments });
        shortcutType.InvokeMember("Save", System.Reflection.BindingFlags.InvokeMethod, null, shortcut, null);
        Marshal.ReleaseComObject(shortcut);
        Marshal.ReleaseComObject(shell);
    }

    private static void Uninstall()
    {
        string directory = Path.GetDirectoryName(Application.ExecutablePath);
        if (MessageBox.Show("Crazy_Batto Capture Studio und seine Programmdateien entfernen? Persönliche Aufnahmen und Einstellungen bleiben bestehen.", Product, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
        try { Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false); } catch { }
        string menu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Microsoft", "Windows", "Start Menu", "Programs", Product);
        try { if (Directory.Exists(menu)) Directory.Delete(menu, true); } catch { }
        try { File.Delete(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Product + ".lnk")); } catch { }
        Process.Start(new ProcessStartInfo("cmd.exe", "/c timeout /t 2 /nobreak >nul & rmdir /s /q \"" + directory + "\"") { UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden });
    }

    [STAThread]
    private static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        if (args.Length > 0 && args[0].Equals("/uninstall", StringComparison.OrdinalIgnoreCase)) { Uninstall(); return; }
        string root = AppDomain.CurrentDomain.BaseDirectory;
        string payload = Path.Combine(root, "payload", "Crazy_Batto Capture Studio");
        if (!Directory.Exists(payload))
        {
            MessageBox.Show("Der Ordner payload\\Crazy_Batto Capture Studio fehlt. Bitte die ZIP vollständig entpacken und Setup erneut starten.", Product, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        Application.Run(new SetupForm(payload));
    }
}
