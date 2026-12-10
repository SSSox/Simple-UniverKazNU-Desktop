using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;

namespace Univer.Desktop.Core
{
    internal static class ProfileCleanup
    {
        // GetFullPath is lexical: check every existing ancestor before following directory entries.
        public static bool IsPlainPath(string path)
        {
            try
            {
                for (var directory = new DirectoryInfo(Path.GetFullPath(path)); directory != null; directory = directory.Parent)
                    if (directory.Exists && (directory.Attributes & FileAttributes.ReparsePoint) != 0) return false;
                return true;
            }
            catch (IOException) { return false; }
            catch (UnauthorizedAccessException) { return false; }
        }
        public static bool IsPlainTree(string root)
        {
            if (!IsPlainPath(root)) return false;
            try
            {
                var pending = new Stack<string>(); pending.Push(root);
                while (pending.Count > 0)
                    foreach (var directory in Directory.GetDirectories(pending.Pop()))
                    {
                        if ((File.GetAttributes(directory) & FileAttributes.ReparsePoint) != 0) return false;
                        pending.Push(directory);
                    }
                return true;
            }
            catch (IOException) { return false; }
            catch (UnauthorizedAccessException) { return false; }
        }
        // Deletes a plain tree deepest first and stops between directories when asked, so a closing window does not wait
        // for a large profile; the stale rest goes at the next start. Nothing is deleted if a reparse point turns up while
        // the tree is listed, and none is ever followed. IO errors reach the caller, as from Directory.Delete.
        public static void DeleteTree(string root, CancellationToken stop) { DeleteTree(root, stop, null, null); }
        // listed runs between the listing and the deletion (the tests swap a directory for a junction there), deleted
        // after each file goes (the tests stop the run there).
        internal static void DeleteTree(string root, CancellationToken stop, Action listed, Action deleted = null)
        {
            if (!IsPlainPath(root)) return;
            var order = new List<string>(); var pending = new Stack<string>(); pending.Push(root);
            while (pending.Count > 0)
            {
                if (stop.IsCancellationRequested) return;
                var current = pending.Pop(); order.Add(current);
                foreach (var directory in Directory.GetDirectories(current))
                {
                    if ((File.GetAttributes(directory) & FileAttributes.ReparsePoint) != 0) return;
                    pending.Push(directory);
                }
            }
            if (listed != null) listed();
            // A directory is listed before everything under it, so walking the list backwards empties children first.
            // Each is checked again, with every directory above it, just before its files go: one of them swapped for a junction since the listing stops it all.
            for (var i = order.Count - 1; i >= 0; i--)
            {
                if (stop.IsCancellationRequested) return;
                if (!IsPlainPath(order[i])) return;
                foreach (var file in Directory.GetFiles(order[i]))
                {
                    if (stop.IsCancellationRequested) return;
                    File.Delete(file);
                    if (deleted != null) deleted();
                }
                Directory.Delete(order[i], false);
            }
        }
    }
}
