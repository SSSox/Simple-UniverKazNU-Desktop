using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Univer.Desktop.Core;
using Univer.Desktop.Web;

namespace Univer.Desktop.UI
{
    // The diagnostics file (Core/DiagnosticFile.cs): Settings' button writes it to Downloads and shows it in its folder. The
    // app keeps no log on disk; the last events of this run live in memory only (statuses other than loading and ready,
    // failed loads with their code and the page's address shape).
    internal sealed partial class MainForm
    {
        private static readonly HashSet<string> RoutineStatus = new HashSet<string>(StringComparer.Ordinal) { "loading", "ready", "saving" };
        private static readonly object diagnosticsSync = new object();
        private static volatile MainForm diagnosticsOwner;
        private static DiagnosticLog processLog;
        private DiagnosticLog diagnosticLog;
        private readonly DateTime startedAt = DateTime.Now;
        // Self-test keeps Explorer closed and reads where the file went.
        private Action<string> showDiagnosticsForQa;
        private string diagnosticsFolderForQa;
        private DiagnosticLog DiagnosticEvents { get { return diagnosticLog ?? (diagnosticLog = SharedDiagnosticLog()); } }
        private static DiagnosticLog SharedDiagnosticLog()
        {
            lock (diagnosticsSync)
            {
                if (processLog == null) processLog = new DiagnosticLog(ProcessSecrets, ProcessPasswords);
                return processLog;
            }
        }
        internal static void ResetDiagnosticsForQa() { lock (diagnosticsSync) { processLog = null; } }
        // AppDomain and unobserved-task exceptions land here on any thread: one cleaned line in the run's in-memory log.
        internal static void NoteProcessException(string source, Exception error)
        {
            if (error == null) return;
            try
            {
                var form = diagnosticsOwner;
                var log = form == null || form.IsDisposed ? SharedDiagnosticLog() : form.DiagnosticEvents;
                log.AddFailure(DateTime.Now, source, error);
            }
            catch (Exception) { /* A fault while noting a fault must not end the handler. */ }
        }
        private void NoteEvent(string text) { DiagnosticEvents.Add(DateTime.Now, text); }
        private void NoteStatus(string key) { if (key != null && !RoutineStatus.Contains(key)) NoteEvent("status " + key); }
        private void NoteFailure(string source, Exception error) { NoteEvent(DiagnosticFile.Failure(source, error)); }
        // What could name the student or this computer, removed from every line wherever it appears.
        private IEnumerable<string> DiagnosticSecrets()
        {
            var secrets = new List<string> { credentials?.Login };
            secrets.AddRange(DefaultDiagnosticSecrets());
            return secrets.Where(s => !string.IsNullOrWhiteSpace(s));
        }
        // The saved password is matched literally and separately from whole-word secrets, so short or embedded forms are removed.
        private IEnumerable<string> DiagnosticPasswords()
        {
            var password = credentials?.Password;
            return string.IsNullOrEmpty(password) ? Enumerable.Empty<string>() : new[] { password };
        }
        private static IEnumerable<string> ProcessPasswords()
        {
            var form = diagnosticsOwner;
            return form == null || form.IsDisposed ? Enumerable.Empty<string>() : form.DiagnosticPasswords();
        }
        private static IEnumerable<string> DefaultDiagnosticSecrets()
        {
            var secrets = new List<string> { Environment.UserName, Environment.MachineName, Environment.UserDomainName };
            try { secrets.Add(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile)); } catch (Exception) { }
            return secrets.Where(s => !string.IsNullOrWhiteSpace(s));
        }
        private static IEnumerable<string> ProcessSecrets()
        {
            var form = diagnosticsOwner;
            return form == null || form.IsDisposed ? DefaultDiagnosticSecrets() : form.DiagnosticSecrets();
        }
        // Settings and state as names and numbers: no addresses but the shown page's shape, no texts of the site.
        private List<KeyValuePair<string, string>> DiagnosticFacts()
        {
            Func<bool, string> on = value => value ? "on" : "off";
            var facts = new List<KeyValuePair<string, string>>();
            Action<string, object> add = (name, value) => facts.Add(new KeyValuePair<string, string>(name, Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture)));
            add("App", AppInfo.Version + " " + AppInfo.Flavor + " " + AppInfo.Architecture + (updates == null ? "" : updates.Installed ? ", installed" : ", portable"));
            add("Chromium", AppInfo.Chromium);
            add("Windows", Environment.OSVersion.VersionString + (Environment.Is64BitOperatingSystem ? ", 64-bit" : ", 32-bit"));
            add(".NET", Environment.Version);
            add("Culture", System.Globalization.CultureInfo.CurrentUICulture.Name + " / " + System.Globalization.CultureInfo.CurrentCulture.Name);
            add("Display", Screen.AllScreens.Length + " screen(s), primary " + Screen.PrimaryScreen.Bounds.Width + "x" + Screen.PrimaryScreen.Bounds.Height + ", scale " + Math.Round(Native.WindowScale(Handle) * 100) + "%");
            add("Window", WindowState + ", " + ClientSize.Width + "x" + ClientSize.Height + (Visible ? "" : ", hidden in the tray"));
            add("Running", Math.Round((DateTime.Now - startedAt).TotalMinutes) + " min");
            add("Language", prefs.Language);
            add("Theme", prefs.Theme + (Theme.Dark ? " (dark now)" : " (light now)"));
            add("Zoom", prefs.Zoom + "%");
            add("Reading view", on(prefs.Readable));
            add("Animations", on(prefs.Animations));
            add("Tray", on(prefs.Tray));
            add("Start with Windows", ReadAutostart().ToString().ToLowerInvariant());
            add("Class reminders", on(prefs.Reminders) + ", " + prefs.ReminderLead + " min");
            add("Start page", prefs.StartPage);
            add("Downloads order", prefs.DownloadsOrder);
            add("New grades", on(prefs.Grades) + ", every " + prefs.GradeInterval + " min");
            add("Links in the system browser", on(prefs.ExternalLinks));
            add("Saved sign-in", credentials == null ? (credentialsUnreadable ? "unreadable" : "none") : credentials.Sealed ? "sealed by the PIN" : "saved");
            add("PIN", on(PinSet));
            add("Automatic sign-in", prefs.AutoLoginPaused || guard.Stopped ? "paused" : "on");
            add("Settings storage", storageFailed ? "failed" : "ok");
            add("Shown page", main == null ? "none" : DiagnosticFile.Address(main.Address));
            add("Document viewer", document == null ? "closed" : "open");
            add("Page state", (error ? "failed " + failureCode : "loaded") + (OfflineShown ? ", offline week shown" : "") + (loading.Visible ? ", placeholder shown" : ""));
            add("Banner", messages.Current?.Key ?? "none");
            add("Kept week", scheduleWeek == null ? "none" : scheduleWeek.Classes.Count + " classes");
            add("Downloads listed", downloadsView?.Count ?? 0);
            add("Update check", updates == null ? "off" : updates.Phase + (updates.Available != null ? ", " + updates.Available + " offered" : ""));
            return facts;
        }
        // Settings' button: the file goes to Downloads under a name that never replaces another, then its folder opens with
        // it selected. Returns the file's name, or null when it could not be written.
        private async Task<string> SaveDiagnosticsAsync()
        {
            var now = DateTime.Now;
            var text = DiagnosticFile.Build(DiagnosticFacts(), DiagnosticEvents.Items, DiagnosticSecrets(), now, DiagnosticPasswords());
            var folder = diagnosticsFolderForQa ?? DownloadService.DownloadsFolder();
            try
            {
                var path = await Task.Run(() =>
                {
                    Directory.CreateDirectory(folder);
                    var temp = Path.Combine(folder, PartialDownloads.NewName());
                    try
                    {
                        File.WriteAllText(temp, text, new UTF8Encoding(true));
                        return SavedFile.Keep(temp, folder, DiagnosticFile.FileName(now), null);
                    }
                    finally { try { if (File.Exists(temp)) File.Delete(temp); } catch (Exception) { } }
                });
                if (showDiagnosticsForQa != null) showDiagnosticsForQa(path);
                else try { Process.Start(new ProcessStartInfo("explorer.exe", "/select,\"" + path + "\"") { UseShellExecute = true }); } catch (Exception) { /* The file is saved; only its folder did not open. */ }
                return Path.GetFileName(path);
            }
            catch (Exception) { return null; }
        }
    }
}
