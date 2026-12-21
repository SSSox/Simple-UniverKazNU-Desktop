using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32.SafeHandles;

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
            // While a directory's files go, it and every directory above it are held open without delete sharing: none of
            // them can be renamed or swapped for a junction meanwhile, and one that already is stops it all.
            for (var i = order.Count - 1; i >= 0; i--)
            {
                if (stop.IsCancellationRequested) return;
                var held = HoldChain(order[i]);
                if (held == null) return;
                try
                {
                    foreach (var file in Directory.GetFiles(order[i]))
                    {
                        if (stop.IsCancellationRequested) return;
                        File.Delete(file);
                        if (deleted != null) deleted();
                    }
                }
                finally { foreach (var handle in held) handle.Dispose(); }
                // The emptied directory goes while its ancestors are held again, and only if it is still a plain directory.
                var parents = HoldChain(Path.GetDirectoryName(order[i]));
                if (parents == null) return;
                try
                {
                    if ((File.GetAttributes(order[i]) & FileAttributes.ReparsePoint) != 0) return;
                    Directory.Delete(order[i], false);
                }
                finally { foreach (var handle in parents) handle.Dispose(); }
            }
        }
        // Opens the path and each of its ancestors, from the drive down, as the entries themselves (a junction is opened,
        // not followed) with read and write sharing but no delete sharing, and checks that none is a reparse point. Null
        // when one is, or cannot be opened (another holder with delete access): nothing is deleted then.
        private static List<SafeFileHandle> HoldChain(string path)
        {
            var chain = new List<string>();
            for (var directory = new DirectoryInfo(Path.GetFullPath(path)); directory != null; directory = directory.Parent) chain.Add(directory.FullName);
            chain.Reverse();
            var held = new List<SafeFileHandle>();
            foreach (var entry in chain)
            {
                var handle = CreateFile(entry, ListDirectory | ReadAttributes, ShareRead | ShareWrite, IntPtr.Zero, OpenExisting, BackupSemantics | OpenReparsePoint, IntPtr.Zero);
                FileInformation info;
                if (handle.IsInvalid || !GetFileInformationByHandle(handle, out info) || (info.Attributes & (uint)FileAttributes.ReparsePoint) != 0)
                {
                    handle.Dispose(); foreach (var other in held) other.Dispose();
                    return null;
                }
                held.Add(handle);
            }
            return held;
        }
        // Listing access makes the handle count in Windows' sharing checks; attribute access alone does not, and the
        // directory itself could then still be renamed.
        private const uint ListDirectory = 0x1, ReadAttributes = 0x80, ShareRead = 1, ShareWrite = 2, OpenExisting = 3, BackupSemantics = 0x02000000, OpenReparsePoint = 0x00200000;
        [StructLayout(LayoutKind.Sequential)]
        private struct FileInformation
        {
            public uint Attributes;
            public System.Runtime.InteropServices.ComTypes.FILETIME Created, Accessed, Written;
            public uint Volume, SizeHigh, SizeLow, Links, IndexHigh, IndexLow;
        }
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern SafeFileHandle CreateFile(string path, uint access, uint share, IntPtr security, uint creation, uint flags, IntPtr template);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool GetFileInformationByHandle(SafeFileHandle handle, out FileInformation information);
    }
}
