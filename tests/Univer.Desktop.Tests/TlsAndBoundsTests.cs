using System;
using System.IO;
using System.Net;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public sealed class TlsAndBoundsTests : IDisposable
    {
        private readonly string root = Path.Combine(Path.GetTempPath(), "Univer.Desktop.UnitTests", Guid.NewGuid().ToString("N"));
        public void Dispose() { try { Directory.Delete(root, true); } catch (Exception) { } }

        [Theory]
        [InlineData(6, 1, 7601, false)]   // Windows 7 SP1
        [InlineData(6, 3, 9600, false)]   // Windows 8.1
        [InlineData(10, 0, 19045, false)] // Windows 10 22H2: its Schannel client has no TLS 1.3
        [InlineData(10, 0, 22000, true)]  // Windows 11
        [InlineData(10, 0, 26200, true)]
        public void Tls13IsAskedForOnlyWhereWindowsSupportsIt(int major, int minor, int build, bool tls13)
        {
            var chosen = TlsChoice.For(new Version(major, minor, build));
            Assert.True(chosen.HasFlag(SecurityProtocolType.Tls12));
            Assert.Equal(tls13, chosen.HasFlag(TlsChoice.Tls13));
            Assert.False(chosen.HasFlag(SecurityProtocolType.Tls11) || chosen.HasFlag(SecurityProtocolType.Tls) || chosen.HasFlag(SecurityProtocolType.Ssl3));
        }

        [Fact]
        public void AnOversizedSettingsOrCredentialFileIsRefusedNotRead()
        {
            var storage = new Storage(root);
            var settings = Path.Combine(root, "preferences.json");
            using (var stream = File.Create(settings)) stream.SetLength(Storage.MaxSettingsBytes + 1);
            Assert.Throws<IOException>(() => storage.LoadPreferences());

            var record = Path.Combine(root, "credentials.dpapi");
            using (var stream = File.Create(record)) stream.SetLength(Storage.MaxRecordBytes + 1);
            Assert.Throws<InvalidDataException>(() => Storage.ReadRecord(record));
            File.WriteAllBytes(record, new byte[] { 1, 2, 3 });
            Assert.Equal(new byte[] { 1, 2, 3 }, Storage.ReadRecord(record));
            Assert.Throws<FileNotFoundException>(() => Storage.ReadRecord(Path.Combine(root, "missing.dpapi")));
        }
    }
}
