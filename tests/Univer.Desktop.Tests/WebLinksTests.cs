using System;
using System.IO;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    // The app's own browser window for other sites: what it may open, where Univer and files go, and what is never saved.
    public class WebLinksTests : IDisposable
    {
        private readonly string folder = Path.Combine(Path.GetTempPath(), "Univer.Desktop.UnitTests", Guid.NewGuid().ToString("N"));

        [Theory]
        [InlineData("https://moodle.kaznu.kz/course/view.php?id=5", true, "Allow")]
        [InlineData("http://teacher.example.org/page", true, "Allow")]
        [InlineData("https://univer.kaznu.kz/student/myschedule/", true, "Univer")]
        [InlineData("https://univer.kaznu.kz/student/myschedule/", false, "Block")]
        [InlineData("mailto:teacher@example.org", true, "Shell")]
        [InlineData("mailto:teacher@example.org", false, "Block")]
        [InlineData("tel:+77000000000", true, "Shell")]
        [InlineData("https://user:secret@moodle.kaznu.kz/", true, "Block")]
        [InlineData("file:///C:/Windows/win.ini", true, "Block")]
        [InlineData("javascript:alert(1)", true, "Block")]
        [InlineData("chrome://settings/", true, "Block")]
        [InlineData("ms-settings:privacy", true, "Block")]
        [InlineData("about:blank", true, "Allow")]
        [InlineData("about:srcdoc", false, "Allow")]
        [InlineData("data:text/html,hi", false, "Allow")]
        [InlineData("data:text/html,hi", true, "Block")]
        [InlineData("blob:https://moodle.kaznu.kz/0b8a", false, "Allow")]
        [InlineData("", true, "Block")]
        [InlineData("not a url", true, "Block")]
        public void NavigationsAreSortedSafely(string url, bool mainFrame, string expected)
        {
            Assert.Equal(expected, WebLinks.Decide(url, mainFrame).ToString());
        }

        // The window keeps to named study hosts: local and private network addresses and bare IPs stay out.
        [Theory]
        [InlineData("https://example.edu/", true, "Allow")]
        [InlineData("http://example.edu/page", true, "Allow")]
        [InlineData("https://example.edu/", false, "Allow")]
        [InlineData("http://teacher.example.org/page", false, "Allow")]
        [InlineData("https://127.0.0.1/", true, "Block")]
        [InlineData("http://127.0.0.1/", true, "Block")]
        [InlineData("https://127.0.0.1/", false, "Block")]
        [InlineData("https://localhost/", true, "Block")]
        [InlineData("http://localhost/", false, "Block")]
        [InlineData("https://169.254.169.254/latest/meta-data/", true, "Block")]
        [InlineData("http://192.168.1.1/", true, "Block")]
        [InlineData("http://192.168.1.1/", false, "Block")]
        [InlineData("http://10.0.0.1/", true, "Block")]
        [InlineData("https://[::1]/", true, "Block")]
        [InlineData("http://[::1]/", false, "Block")]
        [InlineData("https://router/", true, "Block")]
        public void OnlyStudyHostsOpenInsideTheWindow(string url, bool mainFrame, string expected)
        {
            Assert.Equal(expected, WebLinks.Decide(url, mainFrame).ToString());
        }

        // Logout, language and notice addresses change the session with a plain GET: a page in the window (a link with
        // target=_blank, window.open, a middle click) must not send the main window there.
        [Theory]
        [InlineData("https://univer.kaznu.kz/student/umkd/321/2026/1", "Univer")]
        [InlineData("https://univer.kaznu.kz/", "Univer")]
        [InlineData("https://univer.kaznu.kz/user/logout", "Block")]
        [InlineData("https://univer.kaznu.kz/User/Logout/", "Block")]
        [InlineData("https://univer.kaznu.kz/lang/change/kz/", "Block")]
        [InlineData("https://univer.kaznu.kz/user/setagree", "Block")]
        [InlineData("https://univer.kaznu.kz/student/attentionStudents/5", "Block")]
        [InlineData("https://moodle.kaznu.kz/course/view.php?id=5", "Allow")]
        [InlineData("https://example.edu/", "Allow")]
        [InlineData("http://teacher.example.org/page", "Allow")]
        [InlineData("https://127.0.0.1/", "Block")]
        [InlineData("http://localhost/", "Block")]
        [InlineData("http://169.254.169.254/", "Block")]
        [InlineData("http://192.168.1.1/", "Block")]
        [InlineData("https://[::1]/", "Block")]
        [InlineData("about:blank", "Block")]
        [InlineData("about:srcdoc", "Block")]
        [InlineData("mailto:teacher@example.org", "Shell")]
        [InlineData("javascript:alert(1)", "Block")]
        public void NewWindowsNeverSteerTheSignedInSession(string url, string expected)
        {
            Assert.Equal(expected, WebLinks.Opened(url).ToString());
            Assert.Equal(expected == "Univer", WebLinks.HandBack(url));
        }

        [Theory]
        [InlineData("https://moodle.kaznu.kz/login/index.php", true)]
        [InlineData("https://drive.google.com/drive/folders/x", true)]
        [InlineData("https://univer.kaznu.kz/student/umkd/", false)]
        [InlineData("https://127.0.0.1/", false)]
        [InlineData("http://localhost/", false)]
        [InlineData("mailto:teacher@example.org", false)]
        [InlineData("file:///C:/x.pdf", false)]
        public void OnlyNamedWebSitesOpenInside(string url, bool expected)
        {
            Assert.Equal(expected, WebLinks.InApp(url));
        }

        [Fact]
        public void HandOffPageLivesAtMoodlesOwnOriginOverHttpsOnly()
        {
            Assert.Equal("https://moodle.kaznu.kz/univer-desktop-handoff", WebLinks.HandOffAddress("https://moodle.kaznu.kz/login/index.php?x=1"));
            Assert.Equal("https://moodle.kaznu.kz:8443/univer-desktop-handoff", WebLinks.HandOffAddress("https://moodle.kaznu.kz:8443/login/"));
            Assert.Null(WebLinks.HandOffAddress("http://moodle.kaznu.kz/login/index.php"));
            Assert.Null(WebLinks.HandOffAddress("https://univer.kaznu.kz/user/login"));
            Assert.Null(WebLinks.HandOffAddress("not a url"));
            Assert.True(WebLinks.HandOff("https://moodle.kaznu.kz/univer-desktop-handoff"));
            Assert.False(WebLinks.HandOff("https://moodle.kaznu.kz/login/index.php"));
        }

        [Theory]
        [InlineData("setup.exe", true)]
        [InlineData("SETUP.EXE", true)]
        [InlineData("installer.exe. ", true)]
        [InlineData("run.ps1", true)]
        [InlineData("page.hta", true)]
        [InlineData("disk.iso", true)]
        [InlineData("link.url", true)]
        [InlineData("launch.rdp", true)]
        [InlineData("app.jnlp", true)]
        [InlineData("addin.xll", true)]
        [InlineData("shadow.shs", true)]
        [InlineData("shadow.shb", true)]
        [InlineData("script.ps2", true)]
        [InlineData("script.ps2xml", true)]
        [InlineData("script.psc1", true)]
        [InlineData("script.psc2", true)]
        [InlineData("config.psd1", true)]
        [InlineData("types.ps1xml", true)]
        [InlineData("look.theme", true)]
        [InlineData("pack.themepack", true)]
        [InlineData("desk.deskthemepack", true)]
        [InlineData("site.website", true)]
        [InlineData("module.vb", true)]
        [InlineData("script.ws", true)]
        [InlineData("db.mde", true)]
        [InlineData("app.ade", true)]
        [InlineData("project.adp", true)]
        [InlineData("transform.mst", true)]
        [InlineData("setup.ins", true)]
        [InlineData("host.isp", true)]
        [InlineData("notes.py", false)]
        [InlineData("run.sh", false)]
        [InlineData("macro.docm", false)]
        [InlineData("macro.xlsm", false)]
        [InlineData("macro.pptm", false)]
        [InlineData("addin.xlam", false)]
        [InlineData("diagram.svg", false)]
        [InlineData("lecture.pdf", false)]
        [InlineData("tasks.docx", false)]
        [InlineData("slides.pptx", false)]
        [InlineData("archive.zip", false)]
        [InlineData("", false)]
        [InlineData(null, false)]
        public void ProgramsAndScriptsAreNeverSaved(string name, bool expected)
        {
            Assert.Equal(expected, WebLinks.Blocked(name));
        }

        [Fact]
        public void SavedFilesNeverReplaceExistingOnes()
        {
            Directory.CreateDirectory(folder);
            var first = WebLinks.Target(folder, "lecture.pdf");
            Assert.Equal(Path.Combine(folder, "lecture.pdf"), first);
            File.WriteAllText(first, "x");
            File.WriteAllText(Path.Combine(folder, "lecture (2).pdf.crdownload"), "x");
            Assert.Equal(Path.Combine(folder, "lecture (3).pdf"), WebLinks.Target(folder, "lecture.pdf"));
            Assert.Equal(Path.Combine(folder, "download"), WebLinks.Target(folder, "  "));
            Assert.Null(WebLinks.Target(folder, "setup.exe"));
            var unsafeName = WebLinks.Target(folder, "..\\..\\evil.pdf");
            Assert.Equal(folder, Path.GetDirectoryName(unsafeName));
        }
        [Fact]
        public void TwoDownloadsOfOneNameAskedTogetherGetTwoPaths()
        {
            Directory.CreateDirectory(folder);
            var taken = new System.Collections.Generic.HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var first = WebLinks.Target(folder, "Notes.pdf", taken.Contains); taken.Add(first);
            var second = WebLinks.Target(folder, "notes.pdf", taken.Contains);
            Assert.Equal(Path.Combine(folder, "Notes.pdf"), first);
            Assert.Equal(Path.Combine(folder, "notes (2).pdf"), second);
        }

        [Theory]
        [InlineData("https://moodle.kaznu.kz/pluginfile.php/123/file.pdf?token=secret", null, "https://moodle.kaznu.kz/")]
        [InlineData("", "http://teacher.example.org:8080/files/lab.pdf", "http://teacher.example.org:8080/")]
        [InlineData("https://пример.рф/files/lecture.pdf", null, "https://xn--e1afmkfd.xn--p1ai/")]
        [InlineData("blob:https://moodle.kaznu.kz/550e8400-e29b-41d4-a716-446655440000", null, "https://moodle.kaznu.kz/")]
        [InlineData("data:application/octet-stream;base64,TVqQAAMAAAA=", null, "about:internet")]
        [InlineData("https://user:pass@moodle.kaznu.kz/file.pdf", null, "about:internet")]
        [InlineData(null, null, "about:internet")]
        public void DownloadOrigin_ExtractsSafeAsciiOriginOrInternetFallback(string originalUrl, string url, string expected)
        {
            Assert.Equal(expected, WebLinks.DownloadOrigin(originalUrl, url));
        }

        [Theory]
        [InlineData("lecture.pdf", "mz", "lecture.pdf.bin")]
        [InlineData("notes.txt", "elf", "notes.txt.bin")]
        [InlineData("download", "mz", "download.bin")]
        [InlineData("script.ps1", "text", "script.ps1.bin")]
        [InlineData("tool.bin", "mz", "tool.bin")]
        [InlineData("report.pdf", "pdf", "report.pdf")]
        [InlineData("mz-notes.txt", "mztext", "mz-notes.txt")]
        public void Finish_NeutralizesDisguisedProgramsAndMarksEveryDownload(string fileName, string kind, string expectedName)
        {
            Directory.CreateDirectory(folder);
            var path = Path.Combine(folder, fileName);
            byte[] payload;
            switch (kind)
            {
                case "mz": payload = new byte[128]; payload[0] = (byte)'M'; payload[1] = (byte)'Z'; payload[2] = 0x90; payload[4] = 3; payload[60] = 0x80; break;
                case "elf": payload = new byte[64]; payload[0] = 0x7f; payload[1] = (byte)'E'; payload[2] = (byte)'L'; payload[3] = (byte)'F'; payload[4] = 2; break;
                case "pdf": payload = System.Text.Encoding.ASCII.GetBytes("%PDF-1.7 fixture"); break;
                case "mztext": payload = System.Text.Encoding.ASCII.GetBytes("MZ is how these lecture notes happen to begin; the rest is plain text, well past the header."); break;
                default: payload = System.Text.Encoding.UTF8.GetBytes("Write-Host 'hi'"); break;
            }
            File.WriteAllBytes(path, payload);

            var saved = WebLinks.Finish(path, "https://moodle.kaznu.kz/pluginfile.php/1/file?token=secret");

            Assert.Equal(Path.Combine(folder, expectedName), saved);
            Assert.True(File.Exists(saved));
            Assert.Equal(payload, File.ReadAllBytes(saved));
            if (!string.Equals(fileName, expectedName, StringComparison.OrdinalIgnoreCase))
            {
                Assert.False(File.Exists(path));
                Assert.False(FileNames.CanOpen(saved));
            }
            var zone = SavedFile.Zone(saved);
            Assert.NotNull(zone);
            Assert.Equal(new[] { "[ZoneTransfer]", "ZoneId=3", "HostUrl=https://moodle.kaznu.kz/" }, zone.Split(new[] { "\r\n" }, StringSplitOptions.RemoveEmptyEntries));
        }

        [Fact]
        public void Finish_NeutralizedProgramNeverOverwritesExistingBinFile()
        {
            Directory.CreateDirectory(folder);
            var existing = Path.Combine(folder, "lecture.pdf.bin");
            File.WriteAllText(existing, "keep existing");
            var path = Path.Combine(folder, "lecture.pdf");
            var mz = new byte[64]; mz[0] = (byte)'M'; mz[1] = (byte)'Z'; mz[2] = 0x90;
            File.WriteAllBytes(path, mz);

            var saved = WebLinks.Finish(path, "https://moodle.kaznu.kz/file.pdf");

            Assert.Equal(Path.Combine(folder, "lecture.pdf (1).bin"), saved);
            Assert.False(File.Exists(path));
            Assert.Equal("keep existing", File.ReadAllText(existing));
            Assert.Null(SavedFile.Zone(existing));
            Assert.Equal(mz, File.ReadAllBytes(saved));
            Assert.Contains("ZoneId=3", SavedFile.Zone(saved) ?? "");
            Assert.False(FileNames.CanOpen(saved));
        }

        [Fact]
        public void Finish_VolumeWithoutStreamsStillKeepsNormalAndNeutralizedFiles()
        {
            Directory.CreateDirectory(folder);
            var pdf = Path.Combine(folder, "notes.pdf");
            File.WriteAllText(pdf, "%PDF-1.7 fixture");
            File.SetAttributes(pdf, FileAttributes.ReadOnly);
            var exe = Path.Combine(folder, "slides.pdf");
            var mz = new byte[64]; mz[0] = (byte)'M'; mz[1] = (byte)'Z'; mz[2] = 0x90;
            File.WriteAllBytes(exe, mz);
            File.SetAttributes(exe, FileAttributes.ReadOnly);
            try
            {
                var savedPdf = WebLinks.Finish(pdf, "https://moodle.kaznu.kz/notes.pdf", null, _ => true);
                Assert.Equal(pdf, savedPdf);
                Assert.True(File.Exists(savedPdf));
                Assert.Null(SavedFile.Zone(savedPdf));

                var savedExe = WebLinks.Finish(exe, "https://moodle.kaznu.kz/slides.pdf", null, _ => true);
                Assert.Equal(Path.Combine(folder, "slides.pdf.bin"), savedExe);
                Assert.False(File.Exists(exe));
                Assert.True(File.Exists(savedExe));
                Assert.Null(SavedFile.Zone(savedExe));
            }
            finally
            {
                foreach (var f in Directory.GetFiles(folder)) File.SetAttributes(f, FileAttributes.Normal);
            }
        }

        [Fact]
        public void Finish_FailedMarkOnStreamCapableVolumeFailsDownload()
        {
            Directory.CreateDirectory(folder);
            var pdf = Path.Combine(folder, "notes.pdf");
            File.WriteAllText(pdf, "%PDF-1.7 fixture");
            File.SetAttributes(pdf, FileAttributes.ReadOnly);
            try
            {
                Assert.Throws<IOException>(() => WebLinks.Finish(pdf, "https://moodle.kaznu.kz/notes.pdf", null, _ => false));
            }
            finally
            {
                foreach (var f in Directory.GetFiles(folder)) File.SetAttributes(f, FileAttributes.Normal);
            }
        }

        [Fact]
        public void Finish_FailedNeutralizeMoveDeletesDisguisedProgram()
        {
            Directory.CreateDirectory(folder);
            // A directory with the destination name prevents File.Move from succeeding.
            Directory.CreateDirectory(Path.Combine(folder, "lecture.pdf.bin"));
            var path = Path.Combine(folder, "lecture.pdf");
            var mz = new byte[64]; mz[0] = (byte)'M'; mz[1] = (byte)'Z'; mz[2] = 0x90;
            File.WriteAllBytes(path, mz);

            Assert.Throws<IOException>(() => WebLinks.Finish(path, "https://moodle.kaznu.kz/lecture.pdf"));
            Assert.False(File.Exists(path));
        }

        [Fact]
        public void Finish_NeutralizedProgramSkipsReservedAndInProgressBinNames()
        {
            Directory.CreateDirectory(folder);
            var reserved = Path.Combine(folder, "lecture.pdf.bin");
            File.WriteAllText(Path.Combine(folder, "lecture.pdf (1).bin.crdownload"), "part");
            var path = Path.Combine(folder, "lecture.pdf");
            var mz = new byte[64]; mz[0] = (byte)'M'; mz[1] = (byte)'Z'; mz[2] = 0x90;
            File.WriteAllBytes(path, mz);

            var saved = WebLinks.Finish(path, "data:application/octet-stream;base64,TVqQ", p => string.Equals(p, reserved, StringComparison.OrdinalIgnoreCase));

            Assert.Equal(Path.Combine(folder, "lecture.pdf (2).bin"), saved);
            Assert.False(File.Exists(path));
            var zone = SavedFile.Zone(saved);
            Assert.NotNull(zone);
            Assert.Equal(new[] { "[ZoneTransfer]", "ZoneId=3", "HostUrl=about:internet" }, zone.Split(new[] { "\r\n" }, StringSplitOptions.RemoveEmptyEntries));
        }

        [Theory]
        [InlineData("https://moodle.kaznu.kz/file.pdf", false, true)]
        [InlineData("blob:https://moodle.kaznu.kz/123", false, true)]
        [InlineData("data:application/octet-stream;base64,AA==", false, true)]
        [InlineData("https://univer.kaznu.kz/file.pdf", false, true)]
        [InlineData("https://univer.kaznu.kz/file.pdf", true, false)]
        [InlineData("https://moodle.kaznu.kz/file.pdf", true, false)]
        [InlineData("blob:https://moodle.kaznu.kz/123", true, false)]
        [InlineData("", false, false)]
        public void DownloadStartsAreRefusedWhileLocked(string url, bool locked, bool expected)
        {
            Assert.Equal(expected, WebLinks.DownloadStartAllowed(url, locked));
        }

        [Fact]
        public void WebPreferencesSurviveCopyAndSaving()
        {
            var original = new Preferences { ExternalLinks = true, PinOffered = true };
            var copy = original.Clone();
            Assert.True(copy.ExternalLinks); Assert.True(copy.PinOffered); Assert.Equal(original.WebProfile, copy.WebProfile);

            var storage = new Storage(folder);
            storage.SavePreferences(original);
            var loaded = storage.LoadPreferences();
            Assert.True(loaded.ExternalLinks); Assert.True(loaded.PinOffered); Assert.Equal(original.WebProfile, loaded.WebProfile);
            Assert.True(storage.WebProfileSaved(original.WebProfile));
            Assert.False(storage.WebProfileSaved(Guid.NewGuid().ToString("N")));
        }

        [Fact]
        public void BrokenWebProfileNameIsReplacedOnLoad()
        {
            var storage = new Storage(folder);
            storage.SavePreferences(new Preferences { WebProfile = "..\\..\\Windows" });
            var loaded = storage.LoadPreferences();
            Assert.NotEqual("..\\..\\Windows", loaded.WebProfile);
            Assert.StartsWith(storage.BrowserRoot, storage.WebProfilePath(loaded.WebProfile));
            Assert.Throws<ArgumentException>(() => storage.WebProfilePath("..\\x"));
        }

        public void Dispose()
        {
            try { if (Directory.Exists(folder)) Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
    }
}
