using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class FileNamesTests
    {
        [Theory]
        [InlineData("../../file.pdf", "_.._file.pdf")]
        [InlineData("CON.pdf", "_CON.pdf")]
        [InlineData("NUL", "_NUL")]
        [InlineData("\"силлабус.pdf\"", "силлабус.pdf")]
        [InlineData("   ...", "Univer-document")]
        [InlineData("bad\r\nname.pdf", "bad__name.pdf")]
        public void Safe_UntrustedServerName_DoesNotEscapeDownloads(string value, string expected) { Assert.Equal(expected, FileNames.Safe(value)); }
        [Theory]
        [InlineData("\uFEFF  <!doctype html><title>Sign in</title>", true)]
        [InlineData("<HTML><body>Login</body></HTML>", true)]
        [InlineData("garbage <form id='login_frm'>", true)]
        [InlineData("%PDF-1.7 synthetic-fixture", false)]
        public void LoginHtml_MislabeledAttachment_RejectsLoginPage(string text, bool expected)
        { var bytes = Encoding.UTF8.GetBytes(text); Assert.Equal(expected, FileNames.LoginHtml(bytes, bytes.Length)); }
        [Theory]
        [InlineData(null, null, "application/octet-stream", "%PDF-1.4 fixture", "Univer-document.pdf")]
        [InlineData("attachment; filename=Lecture", null, "application/octet-stream", "%PDF-1.7 fixture", "Lecture.pdf")]
        [InlineData("attachment; filename=wrong.doc", null, "application/octet-stream", "%PDF-1.7 fixture", "wrong.pdf")]
        [InlineData(null, "Лекция 1", "application/pdf", "%PDF-1.4 fixture", "Лекция 1.pdf")]
        [InlineData(null, null, "application/msword", "fixture", "Univer-document.doc")]
        [InlineData("attachment; filename=table.xls", null, "application/octet-stream", "fixture", "table.xls")]
        public void Resolve_DownloadsRecoverUsableFileExtensions(string header, string hint, string type, string payload, string expected)
        {
            var bytes = Encoding.UTF8.GetBytes(payload);
            Assert.Equal(expected, FileNames.Resolve(header, hint, "https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", type, bytes, bytes.Length));
        }
        [Theory]
        [InlineData("attachment; filename*=UTF-8''%D0%9B%D0%B5%D0%BA%D1%86%D0%B8%D1%8F.pdf", "Лекция.pdf")]
        [InlineData("attachment; filename=fallback.pdf; filename*=UTF-8'ru'%D0%A2%D0%B5%D1%81%D1%82.pdf", "Тест.pdf")]
        [InlineData("inline; filename=\"course notes.pdf\"", "course notes.pdf")]
        [InlineData("attachment; filename=\"=?UTF-8?B?0KLQtdGB0YIucGRm?=\"", "Тест.pdf")]
        [InlineData("attachment; filename=\"=?UTF-8?Q?course_notes.pdf?=\"", "course notes.pdf")]
        [InlineData("attachment; filename=backup.pdf; filename*=UTF-8''%ZZ", "backup.pdf")]
        public void HeaderName_RealWorldHeaderEncodings(string header, string expected)
        { Assert.Equal(expected, FileNames.HeaderName(header)); }
        [Fact]
        public void HeaderName_RecoversTheSitesRawUtf8CyrillicHeader()
        {
            const string name = "силлабус виб 25-26.pdf";
            var raw = Encoding.GetEncoding(28591).GetString(Encoding.UTF8.GetBytes(name));
            Assert.Equal(name, FileNames.HeaderName("attachment; filename=\"" + raw + "\""));
            Assert.Equal("Ñandú.pdf", FileNames.HeaderName("attachment; filename=\"Ñandú.pdf\""));
        }
        [Theory]
        [InlineData("word/document.xml", ".docx")]
        [InlineData("xl/workbook.xml", ".xlsx")]
        [InlineData("ppt/presentation.xml", ".pptx")]
        [InlineData("fixture.txt", ".zip")]
        public void Resolve_ZipContainerDoesNotLoseOfficeType(string entry, string extension)
        {
            var path = Path.GetTempFileName();
            try
            {
                using (var stream = File.Create(path)) using (var archive = new ZipArchive(stream, ZipArchiveMode.Create))
                using (var writer = new StreamWriter(archive.CreateEntry(entry).Open())) writer.Write("synthetic fixture");
                var bytes = File.ReadAllBytes(path);
                Assert.Equal("Univer-document" + extension, FileNames.Resolve(null, null, null, "application/octet-stream", bytes, bytes.Length, path));
            }
            finally { File.Delete(path); }
        }
        [Fact]
        public void Resolve_ZipSniffingFallsBackToZipAboveThePreviewLimits()
        {
            var folder = Path.Combine(Path.GetTempPath(), "Univer.Desktop.Tests", Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(folder);
            try
            {
                var many = Path.Combine(folder, "many.zip");
                using (var stream = File.Create(many)) using (var archive = new ZipArchive(stream, ZipArchiveMode.Create))
                    for (var i = 0; i <= OfficePackage.ArchiveEntryLimit; i++) archive.CreateEntry(i == 0 ? "word/document.xml" : "entry" + i);
                var bytes = File.ReadAllBytes(many);
                Assert.Equal("Univer-document.zip", FileNames.Resolve(null, null, null, "application/octet-stream", bytes, bytes.Length, many));
                var huge = Path.Combine(folder, "huge.zip");
                using (var stream = File.Create(huge))
                {
                    stream.Write(new byte[] { 0x50, 0x4b, 3, 4 }, 0, 4);
                    stream.SetLength(OfficePackage.ArchiveFileLimit + 1);
                }
                Assert.Equal("Univer-document.zip", FileNames.Resolve(null, null, null, "application/octet-stream", new byte[] { 0x50, 0x4b, 3, 4 }, 4, huge));
            }
            finally
            {
                foreach (var file in Directory.GetFiles(folder)) File.SetAttributes(file, FileAttributes.Normal);
                Directory.Delete(folder, true);
            }
        }
        [Theory]
        [InlineData(null, "Лекция 1. Введение", "application/octet-stream", "%PDF-1.4 fixture", "Лекция 1. Введение.pdf")]
        [InlineData(null, "Тема 2. Основы", "application/msword", "fixture", "Тема 2. Основы.doc")]
        [InlineData("attachment; filename=\"Отчёт 08.10.2026\"", null, "application/pdf", "fixture", "Отчёт 08.10.2026.pdf")]
        [InlineData(null, "лекция 14 .pdf", "application/pdf", "%PDF-1.4 fixture", "лекция 14 .pdf")]
        [InlineData(null, "Report.PDF", "application/pdf", "%PDF-1.4 fixture", "Report.PDF")]
        public void Resolve_DottedTitleIsNotTruncatedToAFakeExtension(string header, string hint, string type, string payload, string expected)
        {
            var bytes = Encoding.UTF8.GetBytes(payload);
            Assert.Equal(expected, FileNames.Resolve(header, hint, "https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", type, bytes, bytes.Length));
        }
        [Theory]
        [InlineData("WordDocument", "Методичка", ".doc")]
        [InlineData("Workbook", "Ведомость", ".xls")]
        [InlineData("PowerPoint Document", "Лекция 3. Сети", ".ppt")]
        public void Resolve_LegacyOfficeCompoundFileGetsItsRealExtension(string stream, string hint, string extension)
        {
            var path = Path.GetTempFileName();
            try
            {
                WriteCompound(path, 9, stream, 0);
                var bytes = File.ReadAllBytes(path);
                Assert.Equal(hint + extension, FileNames.Resolve(null, hint, null, "application/octet-stream", bytes, bytes.Length, path));
                Assert.Equal("table.xls", FileNames.Resolve("attachment; filename=table.xls", null, null, "application/octet-stream", bytes, bytes.Length, path));
            }
            finally { File.Delete(path); }
        }
        // The stream names are read through the directory chain, not by loading the file: a workbook whose directory
        // sits after 70 MB of cells is still named .xls (reading the first 64 MB found nothing and said .doc).
        [Fact]
        public void Resolve_LargeCompoundFileIsNamedFromItsDirectoryAtTheEnd()
        {
            var path = Path.GetTempFileName();
            try
            {
                WriteCompound(path, 12, "Workbook", 70 * 256);
                var bytes = new byte[512];
                using (var file = File.OpenRead(path)) file.Read(bytes, 0, bytes.Length);
                var watch = System.Diagnostics.Stopwatch.StartNew();
                Assert.Equal("Ведомость.xls", FileNames.Resolve(null, "Ведомость", null, "application/octet-stream", bytes, bytes.Length, path));
                Assert.True(watch.ElapsedMilliseconds < 500, watch.ElapsedMilliseconds + " ms");
            }
            finally { File.Delete(path); }
        }
        [Fact]
        public void Resolve_UnreadableCompoundDirectoryIsStillNamedFromItsBytesThenTheServerType()
        {
            var path = Path.GetTempFileName();
            try
            {
                // The directory sector number points past the end of the file: the name is still found in the bytes.
                WriteCompound(path, 9, "Workbook", 0);
                var bytes = File.ReadAllBytes(path);
                BitConverter.GetBytes(0x7FFFFFF0u).CopyTo(bytes, 0x30);
                File.WriteAllBytes(path, bytes);
                Assert.Equal("Лекция.xls", FileNames.Resolve(null, "Лекция", null, "application/vnd.ms-powerpoint", bytes, bytes.Length, path));
                // The word in a document's text (not a directory entry) is not a stream name.
                WriteCompound(path, 9, "Other", 0);
                bytes = File.ReadAllBytes(path);
                BitConverter.GetBytes(0x7FFFFFF0u).CopyTo(bytes, 0x30);
                var text = Encoding.Unicode.GetBytes("Workbook PowerPoint Document WordDocument\0");
                var grown = new byte[bytes.Length + 1024]; bytes.CopyTo(grown, 0); text.CopyTo(grown, bytes.Length + 3);
                File.WriteAllBytes(path, grown);
                Assert.Equal("Лекция.ppt", FileNames.Resolve(null, "Лекция", null, "application/vnd.ms-powerpoint", grown, grown.Length, path));
                // With no known stream name anywhere, the server's type decides.
                WriteCompound(path, 9, "Other", 0);
                bytes = File.ReadAllBytes(path);
                BitConverter.GetBytes(0x7FFFFFF0u).CopyTo(bytes, 0x30);
                File.WriteAllBytes(path, bytes);
                Assert.Equal("Лекция.ppt", FileNames.Resolve(null, "Лекция", null, "application/vnd.ms-powerpoint", bytes, bytes.Length, path));
            }
            finally { File.Delete(path); }
        }
        // A broken chain with the directory in the middle of a large file (past its first and last megabyte): the whole
        // file is read, so it is still a workbook; a cancelled download stops the reading and the server's type decides.
        [Fact]
        public void Resolve_UnreadableCompoundDirectoryInTheMiddleIsFound_UntilTheDownloadIsCancelled()
        {
            var path = Path.GetTempFileName();
            try
            {
                WriteCompound(path, 9, "Workbook", 5000);
                var bytes = File.ReadAllBytes(path);
                BitConverter.GetBytes(0x7FFFFFF0u).CopyTo(bytes, 0x30);
                var grown = new byte[bytes.Length + 2 * 1024 * 1024 + 512]; bytes.CopyTo(grown, 0);
                File.WriteAllBytes(path, grown);
                Assert.Equal("Лекция.xls", FileNames.Resolve(null, "Лекция", null, "application/vnd.ms-powerpoint", grown, 512, path));
                using (var cancelled = new System.Threading.CancellationTokenSource())
                {
                    cancelled.Cancel();
                    Assert.Equal("Лекция.ppt", FileNames.Resolve(null, "Лекция", null, "application/vnd.ms-powerpoint", grown, 512, path, cancelled.Token));
                }
            }
            finally { File.Delete(path); }
        }
        // A cancel that comes while the file is being read (after the first window) ends the reading there: the name in a
        // later window is not looked for and nothing found so far is used. Without the cancel the same file is a workbook.
        [Fact]
        public void ScanNames_StopsBetweenWindows_WhenCancelledWhileReading()
        {
            const int Window = 1024;
            var bytes = new byte[Window * 3];
            var entry = Encoding.Unicode.GetBytes("Workbook\0");
            entry.CopyTo(bytes, Window * 2); BitConverter.GetBytes((ushort)entry.Length).CopyTo(bytes, Window * 2 + 64); bytes[Window * 2 + 66] = 2;
            using (var stop = new System.Threading.CancellationTokenSource())
            {
                var stream = new CancelOnRead(bytes, stop);
                Assert.Empty(FileNames.ScanNames(stream, Window, stop.Token));
                Assert.Equal(1, stream.Reads);
            }
            using (var file = new MemoryStream(bytes))
                Assert.Equal(new[] { "Workbook" }, FileNames.ScanNames(file, Window, System.Threading.CancellationToken.None));
        }
        private sealed class CancelOnRead : MemoryStream
        {
            private readonly System.Threading.CancellationTokenSource stop;
            public int Reads;
            public CancelOnRead(byte[] bytes, System.Threading.CancellationTokenSource stop) : base(bytes) { this.stop = stop; }
            public override int Read(byte[] buffer, int offset, int count) { Reads++; stop.Cancel(); return base.Read(buffer, offset, count); }
        }
        // A minimal compound file: FAT sectors first, then `pad` unused sectors, then one directory sector holding the
        // root entry and one stream entry named `stream`.
        private static void WriteCompound(string path, int shift, string stream, int pad)
        {
            int size = 1 << shift, per = size / 4, fatCount = 1;
            while ((long)fatCount * per < fatCount + pad + 1) fatCount++;
            var directoryAt = (uint)(fatCount + pad);
            var header = new byte[size];
            new byte[] { 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1 }.CopyTo(header, 0);
            BitConverter.GetBytes((ushort)shift).CopyTo(header, 0x1E);
            BitConverter.GetBytes((ushort)6).CopyTo(header, 0x20);
            BitConverter.GetBytes((uint)fatCount).CopyTo(header, 0x2C);
            BitConverter.GetBytes(directoryAt).CopyTo(header, 0x30);
            BitConverter.GetBytes(0xFFFFFFFEu).CopyTo(header, 0x3C);
            BitConverter.GetBytes(0xFFFFFFFEu).CopyTo(header, 0x44);
            for (var i = 0; i < 109; i++) BitConverter.GetBytes(i < fatCount ? (uint)i : 0xFFFFFFFFu).CopyTo(header, 0x4C + i * 4);
            var fat = new byte[fatCount * size];
            for (var i = 0; i < fatCount * per; i++) BitConverter.GetBytes(i < fatCount ? 0xFFFFFFFDu : i == directoryAt ? 0xFFFFFFFEu : 0xFFFFFFFFu).CopyTo(fat, i * 4);
            var directory = new byte[size];
            Entry(directory, 0, "Root Entry", 5);
            Entry(directory, 128, stream, 2);
            using (var file = File.Create(path))
            {
                file.Write(header, 0, size);
                file.Write(fat, 0, fat.Length);
                file.Position = ((long)directoryAt + 1) * size;
                file.Write(directory, 0, size);
            }
        }
        private static void Entry(byte[] directory, int at, string name, byte type)
        {
            var bytes = Encoding.Unicode.GetBytes(name + "\0");
            bytes.CopyTo(directory, at);
            BitConverter.GetBytes((ushort)bytes.Length).CopyTo(directory, at + 64);
            directory[at + 66] = type;
            BitConverter.GetBytes(0xFFFFFFFEu).CopyTo(directory, at + 116);
        }
        [Theory]
        [InlineData("notes.pdf", ".pdf")]
        [InlineData("Лекция 1. Введение", "")]
        [InlineData("Отчёт 08.10.2026", "")]
        [InlineData("archive.tar.gz", ".gz")]
        public void Extension_OnlyRecognisesRealSuffixes(string name, string expected) { Assert.Equal(expected, FileNames.Extension(name)); }
        // A program or a script from the site is never kept under a name that one double click in Downloads would run.
        // Its own name stays in front of ".bin", so the student still sees what the file is.
        [Theory]
        [InlineData("attachment; filename=setup.exe", null, "program", "setup.exe.bin")]
        [InlineData("attachment; filename=report.pdf", null, "program", "report.pdf.bin")]
        [InlineData(null, "Лабораторная 3", "program", "Лабораторная 3.bin")]
        [InlineData("attachment; filename=tool", null, "elf", "tool.bin")]
        [InlineData("attachment; filename=archive.bin", null, "program", "archive.bin")]
        [InlineData("attachment; filename=run.bat", null, "text", "run.bat.bin")]
        [InlineData("attachment; filename=\"macro.JS\"", null, "text", "macro.JS.bin")]
        [InlineData("attachment; filename=lib.jar", null, "zip", "lib.jar.bin")]
        [InlineData("attachment; filename=console.msc", null, "text", "console.msc.bin")]
        [InlineData("attachment; filename=fix.diagcab", null, "text", "fix.diagcab.bin")]
        [InlineData("attachment; filename=find.search-ms", null, "text", "find.search-ms.bin")]
        [InlineData("attachment; filename=notes.txt", null, "text", "notes.txt")]
        [InlineData("attachment; filename=report.pdf", null, "pdf", "report.pdf")]
        public void Resolve_ProgramsAndScriptsGetANameThatDoesNotRun(string header, string hint, string payload, string expected)
        {
            byte[] bytes;
            switch (payload)
            {
                case "program": bytes = new byte[256]; bytes[0] = (byte)'M'; bytes[1] = (byte)'Z'; bytes[2] = 0x90; bytes[4] = 3; bytes[60] = 0x80; break;
                case "elf": bytes = new byte[64]; bytes[0] = 0x7f; bytes[1] = (byte)'E'; bytes[2] = (byte)'L'; bytes[3] = (byte)'F'; bytes[4] = 2; break;
                case "zip": bytes = new byte[] { (byte)'P', (byte)'K', 3, 4, 20, 0, 0, 0 }; break;
                case "pdf": bytes = Encoding.ASCII.GetBytes("%PDF-1.4 fixture"); break;
                // A text that only starts with the letters of a program header.
                default: bytes = Encoding.ASCII.GetBytes("MZ is how these lecture notes happen to begin; the rest is plain text, well past the header."); break;
            }
            Assert.Equal(expected, FileNames.Resolve(header, hint, "https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", "application/octet-stream", bytes, bytes.Length));
        }
        [Fact]
        public void Safe_LongServerNameKeepsTheExtension()
        { var result = FileNames.Safe(new string('я', 200) + ".docx"); Assert.EndsWith(".docx", result); Assert.True(result.Length <= 150); }
        [Theory]
        [InlineData("test.pdf", true)]
        [InlineData("test.docx", true)]
        [InlineData("test.ics", true)]
        [InlineData("test.exe", false)]
        [InlineData("test.cmd", false)]
        [InlineData("test.html", false)]
        public void CanOpen_NoExecutableOrHtmlAttachments(string name, bool expected)
        { Assert.Equal(expected, FileNames.CanOpen(name)); }
    }
}
