using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("Crazy_Batto Capture Studio")]
[assembly: AssemblyDescription("Eigenstaendige Windows-PC-Aufnahme")]
[assembly: AssemblyCompany("Crazy_Batto")]
[assembly: AssemblyProduct("Crazy_Batto Capture Studio")]
[assembly: AssemblyVersion("0.3.0.0")]

internal static class Launcher
{
    [STAThread]
    private static void Main()
    {
        string runtime = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "runtime", "CaptureStudioRuntime.exe");
        if (!File.Exists(runtime))
        {
            MessageBox.Show("Die Programmdateien fehlen. Bitte Capture Studio erneut installieren.", "Crazy_Batto Capture Studio", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        Process.Start(new ProcessStartInfo(runtime) { WorkingDirectory = Path.GetDirectoryName(runtime), UseShellExecute = false });
    }
}
