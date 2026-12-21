using System;
using System.Threading;

namespace Univer.Desktop.Core
{
    internal enum DownloadState { Running, Completed, Failed, Canceled }
    // One file in the downloads list: its name, local path, progress and the course it came from.
    internal sealed class DownloadRecord
    {
        private long received;
        public string Id { get; set; } = Guid.NewGuid().ToString("N");
        public string FileName { get; set; } = "";
        public string Path { get; set; } = "";
        public DownloadState State { get; set; }
        // Written on a worker while the UI reads progress: 64-bit access must be atomic on x86 too.
        public long Received
        {
            get { return Interlocked.Read(ref received); }
            set { Interlocked.Exchange(ref received, value); }
        }
        public long Total { get; set; } = -1;
        public DateTime Started { get; set; } = DateTime.Now;
        public DateTime? Finished { get; set; }
        public string Error { get; set; } = "";
        public string Source { get; set; } = "";
        // A hash of the address the file came from, so a repeated download can be recognised without storing the address.
        public string Key { get; set; } = "";
        // The history generation (Preferences.DownloadsGeneration) that created this record; older files have none (0).
        public int Generation { get; set; }
        public DownloadRecord Clone() { var copy = (DownloadRecord)MemberwiseClone(); copy.Received = Received; return copy; }
    }
    // The status key shown for a failed download: known causes keep their own message, anything else is a plain failure.
    internal static class DownloadOutcome
    {
        public static string Key(string message)
        {
            if (message == "downloadLogin" || message == "offOrigin" || message == "downloadTooLarge") return message;
            return "downloadFailed";
        }
    }
}
