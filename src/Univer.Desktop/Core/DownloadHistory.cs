using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace Univer.Desktop.Core
{
    internal enum FilePresence { Present, Gone, Unknown }
    // A local list of files downloaded through the app. It contains names and local paths only,
    // never URLs with session state, cookies or credentials.
    internal sealed class DownloadHistory
    {
        public const int Limit = 1000;
        private readonly string path;
        private readonly AsyncOperationGate writes = new AsyncOperationGate();
        private readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 };
        private readonly List<DownloadRecord> items = new List<DownloadRecord>();
        // Records written by this session carry its generation, so a pending clear can tell them from the previous
        // account's records even after downloads.json has been written again.
        public int Generation { get; set; }
        public DownloadHistory(string root, int generation = 0) { path = System.IO.Path.Combine(root, "downloads.json"); Generation = generation < 0 ? 0 : generation; }
        public IList<DownloadRecord> Items { get { return items; } }
        // A network path outside folder loses its path, so the list never touches a remote share; local paths stay.
        public void Load(string folder = null)
        {
            items.Clear();
            if (!File.Exists(path)) return;
            List<DownloadRecord> loaded;
            try { loaded = json.Deserialize<List<DownloadRecord>>(File.ReadAllText(path, Encoding.UTF8)); }
            catch (Exception) { loaded = null; } // A damaged list must not stop the app; it is rebuilt from new downloads.
            if (loaded == null) return;
            foreach (var item in loaded) if (Normalize(item, folder)) items.Add(item);
            Trim();
        }
        // Makes a record read from disk safe to show; false drops it.
        private static bool Normalize(DownloadRecord item, string folder)
        {
            if (item == null || string.IsNullOrEmpty(item.Id)) return false;
            item.Path = item.Path ?? ""; item.FileName = item.FileName ?? ""; item.Source = item.Source ?? ""; item.Error = item.Error ?? ""; item.Key = item.Key ?? "";
            if (item.Generation < 0) item.Generation = 0;
            if (item.Path.Length > 0 && (!System.IO.Path.IsPathRooted(item.Path) || item.Path.IndexOfAny(System.IO.Path.GetInvalidPathChars()) >= 0)) return false;
            // Only a completed file has a path.
            if (item.State != DownloadState.Completed || (folder != null && Remote(item.Path) && !Inside(item.Path, folder) && !StudyFolders.Inside(item.Path, folder))) item.Path = "";
            // JavaScriptSerializer stores times as UTC and reads them back as UTC; the list shows local time.
            item.Started = Local(item.Started); if (item.Finished.HasValue) item.Finished = Local(item.Finished.Value);
            // A process that ended mid-download cannot resume it.
            if (item.State == DownloadState.Running) { item.State = DownloadState.Failed; item.Error = "downloadInterrupted"; }
            return true;
        }
        // UNC, \\?\ and \\.\ paths; checking one starts an SMB connection.
        internal static bool Remote(string path) { return path.StartsWith(@"\\", StringComparison.Ordinal) || path.StartsWith("//", StringComparison.Ordinal); }
        internal static bool Inside(string path, string folder)
        {
            try
            {
                var parent = System.IO.Path.GetFullPath(folder).TrimEnd(System.IO.Path.DirectorySeparatorChar) + System.IO.Path.DirectorySeparatorChar;
                var full = System.IO.Path.GetFullPath(path);
                return full.StartsWith(parent, StringComparison.OrdinalIgnoreCase) && full.IndexOf(System.IO.Path.DirectorySeparatorChar, parent.Length) < 0;
            }
            catch (Exception) { return false; }
        }
        private static DateTime Local(DateTime value) { return value.Kind == DateTimeKind.Utc ? value.ToLocalTime() : value; }
        public void Upsert(DownloadRecord item)
        {
            if (Generation > 0) item.Generation = Generation;
            var index = items.FindIndex(x => x.Id == item.Id);
            if (index >= 0) items[index] = item; else items.Insert(0, item);
            Trim();
        }
        public bool Remove(string id) { return items.RemoveAll(x => x.Id == id) > 0; }
        // A logout, Remove or account change clears the list and its file; the files in Downloads stay where they are.
        // Deleting the file means the pending-clear marker can be dropped as soon as this succeeds.
        public Task ClearAsync()
        {
            items.Clear();
            return writes.RunAsync(() => Task.Run(() => { if (File.Exists(path)) File.Delete(path); }));
        }
        // Selects the records a retried pending clear keeps: the ones added since the ended session. previousIds names
        // the ended session's records as they were when the clear began; null or empty keeps every record in memory.
        internal static List<DownloadRecord> KeepAfterClear(IEnumerable<DownloadRecord> items, ICollection<string> previousIds)
        {
            var kept = new List<DownloadRecord>();
            if (items == null) return kept;
            foreach (var item in items)
                if (item != null && (previousIds == null || !previousIds.Contains(item.Id))) kept.Add(item);
            return kept;
        }
        // Retries a pending clear after the new session may already have downloads of its own: only the ended
        // session's records leave, the new in-memory records stay and the remaining list is saved (or the file is
        // deleted when nothing is left). False while downloads.json still cannot be written or deleted.
        public async Task<bool> ClearPreviousAsync(ICollection<string> previousIds)
        {
            var kept = KeepAfterClear(items, previousIds);
            items.Clear(); items.AddRange(kept);
            try
            {
                if (items.Count == 0) await writes.RunAsync(() => Task.Run(() => { if (File.Exists(path)) File.Delete(path); }));
                else await SaveAsync();
                return true;
            }
            catch (Exception) { return false; }
        }
        // Records kept by a generated clear: those created at or after the boundary generation. An old marker without a
        // generation (zero) still clears every record.
        internal static List<DownloadRecord> KeepAfterGeneration(IEnumerable<DownloadRecord> items, int generation)
        {
            var kept = new List<DownloadRecord>();
            if (items == null || generation <= 0) return kept;
            foreach (var item in items)
                if (item != null && item.Generation >= generation) kept.Add(item);
            return kept;
        }
        // Retries a pending clear by generation: older records leave the in-memory list, records of the new session stay,
        // and the remaining list is persisted (or the file deleted when nothing is left). False while the file is busy.
        public async Task<bool> ClearPreviousAsync(int generation, string folder = null)
        {
            // While the clear was pending the list was not loaded, so the file may hold this generation's records that are
            // not in memory: they join the list first. A file that cannot be read now is a wait, never a delete.
            if (generation > 0)
            {
                List<DownloadRecord> stored = null;
                try { if (File.Exists(path)) stored = json.Deserialize<List<DownloadRecord>>(ReadTextShared()); }
                catch (IOException) { return false; }
                catch (UnauthorizedAccessException) { return false; }
                catch (Exception) { stored = null; } // A damaged list holds nothing to keep.
                if (stored != null)
                    foreach (var item in stored)
                        if (item != null && item.Generation >= generation && !items.Any(x => x.Id == item.Id) && Normalize(item, folder)) items.Add(item);
            }
            var kept = KeepAfterGeneration(items, generation);
            items.Clear(); items.AddRange(kept);
            try
            {
                if (items.Count == 0) await writes.RunAsync(() => Task.Run(() => { if (File.Exists(path)) File.Delete(path); }));
                else await SaveAsync();
                return true;
            }
            catch (Exception) { return false; }
        }
        private string ReadTextShared()
        {
            using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
            using (var reader = new StreamReader(stream, Encoding.UTF8, true)) return reader.ReadToEnd();
        }
        // Whether downloads.json still holds records a pending clear must remove. False when the file is missing or holds
        // only records of the current generation. An unreadable or damaged file keeps the marker, and so does an old
        // marker without a generation while the file exists.
        public bool HasPreviousRecords(int generation)
        {
            try
            {
                if (!File.Exists(path)) return false;
                if (generation <= 0) return true;
                List<DownloadRecord> loaded;
                try { loaded = json.Deserialize<List<DownloadRecord>>(ReadTextShared()); }
                catch (Exception) { return true; }
                if (loaded == null) return true;
                foreach (var item in loaded)
                    if (item != null && item.Generation < generation) return true;
                return false;
            }
            catch (Exception) { return true; }
        }
        // Removes only the records older than the generation boundary from downloads.json and saves those newer than it;
        // deletes the file when nothing is left. False while the file cannot be read, written or deleted.
        public bool ClearPreviousFile(int generation)
        {
            try
            {
                if (!File.Exists(path)) return true;
                if (generation <= 0) { File.Delete(path); return true; }
                List<DownloadRecord> loaded;
                try { loaded = json.Deserialize<List<DownloadRecord>>(ReadTextShared()); }
                catch (IOException) { return false; }
                catch (UnauthorizedAccessException) { return false; }
                catch (Exception) { loaded = null; }
                if (loaded == null) { File.Delete(path); return true; }
                var kept = KeepAfterGeneration(loaded, generation);
                if (kept.Count == loaded.Count) return true;
                if (kept.Count == 0) { File.Delete(path); return true; }
                AtomicFile.Write(path, new UTF8Encoding(false).GetBytes(json.Serialize(kept)));
                return true;
            }
            catch (IOException) { return false; }
            catch (UnauthorizedAccessException) { return false; }
        }
        // The newest completed download of the same address whose file is still on disk. Entries saved before addresses
        // were recognised fall back to the same caption from the same course.
        public DownloadRecord Downloaded(string key, string caption, string source)
        {
            var bare = string.IsNullOrWhiteSpace(caption) ? "" : DownloadKeys.Bare(FileNames.Safe(caption));
            return items.FirstOrDefault(x => x.State == DownloadState.Completed && x.Path.Length > 0 &&
                (key.Length > 0 && x.Key == key || x.Key.Length == 0 && bare.Length > 0 && DownloadKeys.Bare(x.FileName) == bare && string.Equals(x.Source, source ?? "", StringComparison.CurrentCultureIgnoreCase)) &&
                File.Exists(x.Path));
        }
        // Whether a downloaded file is still where the list says. Gone only when its drive or share answers and the path is
        // not found there (deleted, moved or renamed, or a folder now has its name); an unplugged drive, an offline share or a
        // path the app may not read are Unknown, and the list keeps such files.
        public static FilePresence Locate(string path)
        {
            if (string.IsNullOrWhiteSpace(path)) return FilePresence.Unknown;
            try
            {
                if (!System.IO.Path.IsPathRooted(path)) return FilePresence.Unknown;
                var root = System.IO.Path.GetPathRoot(path);
                if (string.IsNullOrEmpty(root) || !Directory.Exists(root)) return FilePresence.Unknown;
                return (File.GetAttributes(path) & FileAttributes.Directory) != 0 ? FilePresence.Gone : FilePresence.Present;
            }
            catch (FileNotFoundException) { return Missing(path); }
            catch (DirectoryNotFoundException) { return Missing(path); }
            catch (Exception) { return FilePresence.Unknown; }
        }
        // Gone at once and again a moment later, read off the calling thread: a file being replaced in place is not gone.
        public static async Task<bool> StillGoneAsync(string path, TimeSpan recheck)
        {
            if (await Task.Run(() => Locate(path)) != FilePresence.Gone) return false;
            await Task.Delay(recheck);
            return await Task.Run(() => Locate(path)) == FilePresence.Gone;
        }
        // Not found. The nearest folder of the path that still exists decides: a plain folder means the file is gone, but a
        // link (symbolic link, junction, a drive mounted in a folder) whose target does not answer may stand for an unplugged
        // drive, so nothing is known.
        private static FilePresence Missing(string path)
        {
            try
            {
                for (var folder = System.IO.Path.GetDirectoryName(path); !string.IsNullOrEmpty(folder); folder = System.IO.Path.GetDirectoryName(folder))
                {
                    FileAttributes attributes;
                    try { attributes = File.GetAttributes(folder); }
                    catch (FileNotFoundException) { continue; }
                    catch (DirectoryNotFoundException) { continue; }
                    if ((attributes & FileAttributes.ReparsePoint) != 0)
                        using (var entries = Directory.EnumerateFileSystemEntries(folder).GetEnumerator()) entries.MoveNext();
                    return FilePresence.Gone;
                }
                return FilePresence.Gone;
            }
            catch (Exception) { return FilePresence.Unknown; }
        }
        private void Trim() { if (items.Count > Limit) items.RemoveRange(Limit, items.Count - Limit); }
        public Task SaveAsync()
        {
            var snapshot = items.Select(x => x.Clone()).ToList();
            return writes.RunAsync(() => Task.Run(() =>
            {
                AtomicFile.Write(path, new UTF8Encoding(false).GetBytes(json.Serialize(snapshot)));
            }));
        }
    }
}
