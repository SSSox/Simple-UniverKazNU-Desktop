using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Threading;
using System.Xml;
using System.Xml.Linq;

namespace Univer.Desktop.Core
{
    // Parts of an Office Open XML package (XLSX, PPTX): relationships with their targets resolved to entry names, and
    // pictures read within the preview's budget.
    internal static class OfficePackage
    {
        // A preview of a zipped Office package is bounded like the binary converters (64 MB): the file itself and the
        // number of entries in its central directory, checked with a bounded scan of the actual directory before
        // ZipArchive reads all entries into memory.
        internal const long ArchiveFileLimit = 64L * 1024 * 1024;
        internal const int ArchiveEntryLimit = 10000;
        private const int EndOfCentralDirectorySize = 22, Zip64LocatorSize = 20, Zip64EndSize = 56, CentralHeaderSize = 46;
        private static readonly XNamespace Rel = "http://schemas.openxmlformats.org/package/2006/relationships";
        internal sealed class Relation { public string Type, Target; public bool External; }
        public static ZipArchive Open(string path)
        {
            var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
            try
            {
                var length = file.Length;
                if (length > ArchiveFileLimit) throw new PreviewLimitException();
                ValidateArchive(file, length);
                // Validation and ZipArchive share the one open stream, so the file checked is the file parsed.
                file.Position = 0;
                var archive = new ZipArchive(file, ZipArchiveMode.Read);
                try { Check(archive); return archive; }
                catch (Exception) { archive.Dispose(); throw; }
            }
            catch (Exception) { file.Dispose(); throw; }
        }
        public static void Check(ZipArchive archive)
        {
            if (archive.Entries.Count > ArchiveEntryLimit) throw new PreviewLimitException();
        }
        // Walks the real central directory record by record before ZipArchive sees it: a forged entry count in the
        // end record cannot hide an oversized directory, and malformed metadata is refused as InvalidDataException.
        private static void ValidateArchive(FileStream file, long length)
        {
            long entries, cdOffset, cdSize;
            ReadEndRecord(file, length, out entries, out cdOffset, out cdSize);
            if (entries > ArchiveEntryLimit) throw new PreviewLimitException();
            if (cdOffset < 0 || cdSize < 0 || cdOffset > length || cdSize > length - cdOffset) throw new InvalidDataException("Damaged archive");
            var at = cdOffset;
            var end = cdOffset + cdSize;
            var scanned = 0L;
            var header = new byte[CentralHeaderSize];
            while (at < end)
            {
                if (end - at < CentralHeaderSize) throw new InvalidDataException("Damaged archive");
                file.Position = at;
                if (!ReadExactly(file, header, 0, CentralHeaderSize) ||
                    header[0] != 0x50 || header[1] != 0x4b || header[2] != 0x01 || header[3] != 0x02) throw new InvalidDataException("Damaged archive");
                long record = CentralHeaderSize + (header[28] | (header[29] << 8)) + (header[30] | (header[31] << 8)) + (header[32] | (header[33] << 8));
                if (record > end - at) throw new InvalidDataException("Damaged archive");
                if (++scanned > ArchiveEntryLimit) throw new PreviewLimitException();
                at += record;
            }
            if (scanned != entries) throw new InvalidDataException("Damaged archive");
            // ZipArchive reads central records for as long as their signature follows, not up to the stated size: a
            // directory size forged short would let it parse records this walk never counted.
            if (length - end >= 4)
            {
                var next = new byte[4];
                file.Position = end;
                if (ReadExactly(file, next, 0, 4) && next[0] == 0x50 && next[1] == 0x4b && next[2] == 0x01 && next[3] == 0x02)
                    throw new InvalidDataException("Damaged archive");
            }
        }
        private static void ReadEndRecord(FileStream file, long length, out long entries, out long cdOffset, out long cdSize)
        {
            if (length < EndOfCentralDirectorySize) throw new InvalidDataException("Damaged archive");
            var tailLength = (int)Math.Min(length, EndOfCentralDirectorySize + 65535L);
            var tail = new byte[tailLength];
            file.Position = length - tailLength;
            if (!ReadExactly(file, tail, 0, tailLength)) throw new InvalidDataException("Damaged archive");
            // Take the last end record signature ZipArchive itself would find, then require it to end at the file end.
            var found = -1;
            for (var at = tailLength - EndOfCentralDirectorySize; at >= 0; at--)
            {
                if (tail[at] == 0x50 && tail[at + 1] == 0x4b && tail[at + 2] == 0x05 && tail[at + 3] == 0x06) { found = at; break; }
            }
            if (found < 0 || found + EndOfCentralDirectorySize + (tail[found + 20] | (tail[found + 21] << 8)) != tailLength)
                throw new InvalidDataException("Damaged archive");
            if ((tail[found + 4] | (tail[found + 5] << 8)) != 0 || (tail[found + 6] | (tail[found + 7] << 8)) != 0) throw new InvalidDataException("Damaged archive");
            long diskEntries = tail[found + 8] | (tail[found + 9] << 8);
            long total = tail[found + 10] | (tail[found + 11] << 8);
            long size = BitConverter.ToUInt32(tail, found + 12);
            long offset = BitConverter.ToUInt32(tail, found + 16);
            if (total == 0xFFFF || diskEntries == 0xFFFF || size == 0xFFFFFFFF || offset == 0xFFFFFFFF)
                ReadZip64EndRecord(file, length, length - tailLength + found, out total, out size, out offset);
            else if (diskEntries != total) throw new InvalidDataException("Damaged archive");
            entries = total; cdOffset = offset; cdSize = size;
        }
        private static void ReadZip64EndRecord(FileStream file, long length, long eocdOffset, out long entries, out long cdSize, out long cdOffset)
        {
            if (eocdOffset < Zip64LocatorSize) throw new InvalidDataException("Damaged archive");
            var locator = new byte[Zip64LocatorSize];
            file.Position = eocdOffset - Zip64LocatorSize;
            if (!ReadExactly(file, locator, 0, locator.Length) ||
                locator[0] != 0x50 || locator[1] != 0x4b || locator[2] != 0x06 || locator[3] != 0x07) throw new InvalidDataException("Damaged archive");
            if (BitConverter.ToUInt32(locator, 4) != 0 || BitConverter.ToUInt32(locator, 16) > 1) throw new InvalidDataException("Damaged archive");
            var recordOffset = BitConverter.ToUInt64(locator, 8);
            if (length < Zip64EndSize || recordOffset > (ulong)(length - Zip64EndSize)) throw new InvalidDataException("Damaged archive");
            var record = new byte[Zip64EndSize];
            file.Position = (long)recordOffset;
            if (!ReadExactly(file, record, 0, record.Length) ||
                record[0] != 0x50 || record[1] != 0x4b || record[2] != 0x06 || record[3] != 0x06) throw new InvalidDataException("Damaged archive");
            if (BitConverter.ToUInt64(record, 4) < 44) throw new InvalidDataException("Damaged archive");
            if (BitConverter.ToUInt32(record, 16) != 0 || BitConverter.ToUInt32(record, 20) != 0) throw new InvalidDataException("Damaged archive");
            var diskEntries = BitConverter.ToUInt64(record, 24);
            var total = BitConverter.ToUInt64(record, 32);
            if (diskEntries != total) throw new InvalidDataException("Damaged archive");
            if (total > (ulong)ArchiveEntryLimit) throw new PreviewLimitException();
            var size = BitConverter.ToUInt64(record, 40);
            var offset = BitConverter.ToUInt64(record, 48);
            if (total > (ulong)long.MaxValue || size > (ulong)long.MaxValue || offset > (ulong)long.MaxValue) throw new InvalidDataException("Damaged archive");
            entries = (long)total; cdSize = (long)size; cdOffset = (long)offset;
        }
        private static bool ReadExactly(Stream stream, byte[] buffer, int offset, int count)
        {
            var read = 0;
            while (read < count)
            {
                var got = stream.Read(buffer, offset + read, count - read);
                if (got == 0) return false;
                read += got;
            }
            return true;
        }
        public static Dictionary<string, Relation> Relations(ZipArchive archive, string part, CancellationToken cancellation)
        {
            var result = new Dictionary<string, Relation>(StringComparer.Ordinal);
            var folder = part.Contains("/") ? part.Substring(0, part.LastIndexOf('/')) : "";
            var entry = archive.GetEntry((folder.Length > 0 ? folder + "/" : "") + "_rels/" + part.Substring(part.LastIndexOf('/') + 1) + ".rels");
            if (entry == null) return result;
            XDocument document;
            try { document = DocxHtml.ReadXml(entry, 4L * 1024 * 1024, cancellation); }
            catch (XmlException) { return result; }
            foreach (var relation in document.Root?.Elements(Rel + "Relationship") ?? Enumerable.Empty<XElement>())
            {
                var id = (string)relation.Attribute("Id"); var target = (string)relation.Attribute("Target");
                if (id == null || target == null) continue;
                var external = (string)relation.Attribute("TargetMode") == "External";
                result[id] = new Relation { Type = (string)relation.Attribute("Type") ?? "", Target = external ? target : Resolve(folder, target), External = external };
            }
            return result;
        }
        // "../media/image1.png" from folder "ppt/slides" is "ppt/media/image1.png"; "/xl/worksheets/sheet1.xml" is absolute.
        public static string Resolve(string folder, string target)
        {
            var parts = new List<string>();
            if (!target.StartsWith("/", StringComparison.Ordinal) && folder.Length > 0) parts.AddRange(folder.Split('/'));
            foreach (var piece in Uri.UnescapeDataString(target).Split('/'))
            {
                if (piece.Length == 0 || piece == ".") continue;
                if (piece == "..") { if (parts.Count > 0) parts.RemoveAt(parts.Count - 1); continue; }
                parts.Add(piece);
            }
            return string.Join("/", parts);
        }
        public static string ImageType(string name)
        {
            switch (Path.GetExtension(name ?? "").ToLowerInvariant())
            {
                case ".png": return "image/png";
                case ".jpg": case ".jpeg": return "image/jpeg";
                case ".gif": return "image/gif";
                case ".bmp": return "image/bmp";
                default: return null;
            }
        }
        // Adds a picture part. Returns false for parts this viewer does not show (missing or another format); path is
        // null when the picture is larger than the viewer takes.
        public static bool Image(ZipArchive archive, string name, PreviewImages images, CancellationToken cancellation, out string path)
        {
            path = null;
            var entry = name == null ? null : archive.GetEntry(name);
            var mime = entry == null ? null : ImageType(entry.Name);
            if (mime == null) return false;
            path = images.Find(entry.FullName);
            if (path != null || !images.Fits(entry.Length)) return true;
            cancellation.ThrowIfCancellationRequested();
            // The header's size can understate the data: .NET Framework inflates entries without checking it.
            using (var stream = entry.Open()) using (var memory = new MemoryStream())
            {
                var buffer = new byte[81920]; int read;
                while ((read = stream.Read(buffer, 0, buffer.Length)) > 0)
                {
                    cancellation.ThrowIfCancellationRequested();
                    if (!images.Fits(memory.Length + read)) return true;
                    memory.Write(buffer, 0, read);
                }
                path = images.Add(entry.FullName, memory.ToArray(), mime);
                return true;
            }
        }
    }
}
