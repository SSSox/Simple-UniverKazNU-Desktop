using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

namespace Univer.Desktop.Core
{
    // Read-only reader for OLE compound files (the Word 97-2003 .doc container).
    // Every sector chain is bounded by the file itself, so damaged or looping tables stop with InvalidDataException.
    internal sealed class CompoundFile
    {
        private const uint EndOfChain = 0xFFFFFFFE, FreeSector = 0xFFFFFFFF;
        private const int MiniSectorSize = 64;
        private readonly byte[] data;
        private readonly int sectorSize;
        private readonly long miniCutoff;
        private readonly uint[] fat, miniFat;
        private readonly byte[] miniStream;
        private readonly List<Entry> entries = new List<Entry>();
        private struct Entry { public string Name; public int Type; public uint Start; public long Size; }
        public CompoundFile(byte[] data)
        {
            this.data = data;
            if (data.Length < 512 || U32(data, 0) != 0xE011CFD0 || U32(data, 4) != 0xE11AB1A1) throw new InvalidDataException("Not a compound file");
            var shift = U16(data, 0x1E);
            if (shift != 9 && shift != 12 || U16(data, 0x20) != 6) throw new InvalidDataException("Unsupported compound file");
            sectorSize = 1 << shift;
            var sectors = (data.Length + sectorSize - 1) / sectorSize;
            var fatCount = U32(data, 0x2C); miniCutoff = U32(data, 0x38);
            if (fatCount > sectors) throw new InvalidDataException("Damaged compound file");
            var fatSectors = new List<uint>();
            for (var i = 0; i < 109 && fatSectors.Count < fatCount; i++) { var sector = U32(data, 0x4C + i * 4); if (sector != FreeSector) fatSectors.Add(sector); }
            var next = U32(data, 0x44); var per = sectorSize / 4 - 1;
            for (var guard = 0; fatSectors.Count < fatCount && next != EndOfChain && next != FreeSector; guard++)
            {
                if (guard > sectors) throw new InvalidDataException("Damaged compound file");
                var offset = Offset(next);
                for (var j = 0; j < per && fatSectors.Count < fatCount; j++) fatSectors.Add(U32(data, offset + j * 4));
                next = U32(data, offset + per * 4);
            }
            fat = new uint[fatSectors.Count * (sectorSize / 4)];
            for (var i = 0; i < fatSectors.Count; i++)
            {
                var offset = Offset(fatSectors[i]);
                for (var j = 0; j < sectorSize / 4; j++) fat[i * (sectorSize / 4) + j] = U32(data, offset + j * 4);
            }
            var directory = Chain(U32(data, 0x30), long.MaxValue, fat, sectorSize, data, Offset);
            for (var offset = 0; offset + 128 <= directory.Length; offset += 128)
            {
                var length = Math.Min(64, (int)U16(directory, offset + 64));
                var name = length >= 2 ? Encoding.Unicode.GetString(directory, offset, length - 2) : "";
                var size = sectorSize == 512 ? U32(directory, offset + 120) : (long)BitConverter.ToUInt64(directory, offset + 120);
                entries.Add(new Entry { Name = name, Type = directory[offset + 66], Start = U32(directory, offset + 116), Size = size });
            }
            if (entries.Count == 0 || entries[0].Type != 5) throw new InvalidDataException("Damaged compound file");
            var miniFatStart = U32(data, 0x3C);
            var miniFatBytes = miniFatStart == EndOfChain || miniFatStart == FreeSector ? new byte[0] : Chain(miniFatStart, long.MaxValue, fat, sectorSize, data, Offset);
            miniFat = new uint[miniFatBytes.Length / 4];
            for (var i = 0; i < miniFat.Length; i++) miniFat[i] = U32(miniFatBytes, i * 4);
            var root = entries[0];
            miniStream = root.Size == 0 || root.Start == EndOfChain ? new byte[0] : Chain(root.Start, root.Size, fat, sectorSize, data, Offset);
        }
        // Returns the named stream, or null when the file has none.
        public byte[] Stream(string name)
        {
            foreach (var entry in entries)
            {
                if (entry.Type != 2 || !string.Equals(entry.Name, name, StringComparison.Ordinal)) continue;
                if (entry.Size == 0) return new byte[0];
                if (entry.Size < miniCutoff) return Chain(entry.Start, entry.Size, miniFat, MiniSectorSize, miniStream, s => checked((int)s * MiniSectorSize));
                return Chain(entry.Start, entry.Size, fat, sectorSize, data, Offset);
            }
            return null;
        }
        private int Offset(uint sector)
        {
            var offset = ((long)sector + 1) * sectorSize;
            if (offset >= data.Length) throw new InvalidDataException("Damaged compound file");
            return (int)offset;
        }
        private static byte[] Chain(uint start, long size, uint[] table, int unit, byte[] source, Func<uint, int> offsetOf)
        {
            if (size != long.MaxValue && (size < 0 || size > source.Length)) throw new InvalidDataException("Damaged compound file");
            var result = new MemoryStream();
            var sector = start;
            for (var guard = 0; sector != EndOfChain && result.Length < size; guard++)
            {
                if (guard > table.Length || sector >= table.Length) throw new InvalidDataException("Damaged compound file");
                var offset = offsetOf(sector);
                if (offset < 0 || offset >= source.Length) throw new InvalidDataException("Damaged compound file");
                var count = (int)Math.Min(Math.Min(unit, source.Length - offset), size - result.Length);
                // A valid chain visits each sector once, so it can never be longer than its source. A looping table
                // in a damaged file would otherwise grow up to the guard (many times the file) before stopping.
                if (result.Length + count > source.Length) throw new InvalidDataException("Damaged compound file");
                result.Write(source, offset, count);
                sector = table[sector];
            }
            if (size != long.MaxValue && result.Length < size) throw new InvalidDataException("Truncated compound file");
            return result.ToArray();
        }
        // Stream names from the directory alone, read with seeks: the header, the FAT locations, one FAT entry per
        // directory sector and the directory sectors themselves, so a large file costs a few kilobytes, not its size.
        internal static List<string> StreamNames(Stream file, int maxDirectorySectors = 4096)
        {
            var header = ReadAt(file, 0, 512);
            if (U32(header, 0) != 0xE011CFD0 || U32(header, 4) != 0xE11AB1A1) throw new InvalidDataException("Not a compound file");
            var shift = U16(header, 0x1E);
            if (shift != 9 && shift != 12) throw new InvalidDataException("Unsupported compound file");
            var size = 1 << shift; var per = size / 4;
            var sectors = (file.Length + size - 1) / size;
            var fatCount = U32(header, 0x2C);
            if (fatCount > sectors) throw new InvalidDataException("Damaged compound file");
            Func<uint, long> offset = s => { var o = ((long)s + 1) * size; if (o + size > file.Length) throw new InvalidDataException("Damaged compound file"); return o; };
            var fatSectors = new List<uint>();
            for (var i = 0; i < 109 && fatSectors.Count < fatCount; i++) fatSectors.Add(U32(header, 0x4C + i * 4));
            var next = U32(header, 0x44);
            for (var guard = 0; fatSectors.Count < fatCount && next != EndOfChain && next != FreeSector; guard++)
            {
                if (guard > sectors) throw new InvalidDataException("Damaged compound file");
                var difat = ReadAt(file, offset(next), size);
                for (var j = 0; j < per - 1 && fatSectors.Count < fatCount; j++) fatSectors.Add(U32(difat, j * 4));
                next = U32(difat, (per - 1) * 4);
            }
            var names = new List<string>();
            var sector = U32(header, 0x30);
            for (var guard = 0; sector != EndOfChain; guard++)
            {
                if (guard >= maxDirectorySectors || guard > sectors) throw new InvalidDataException("Damaged compound file");
                var directory = ReadAt(file, offset(sector), size);
                for (var at = 0; at + 128 <= size; at += 128)
                {
                    var length = Math.Min(64, (int)U16(directory, at + 64));
                    if (directory[at + 66] == 2 && length >= 2) names.Add(Encoding.Unicode.GetString(directory, at, length - 2));
                }
                var index = sector / (uint)per;
                if (index >= fatSectors.Count) throw new InvalidDataException("Damaged compound file");
                sector = U32(ReadAt(file, offset(fatSectors[(int)index]) + sector % per * 4, 4), 0);
            }
            return names;
        }
        private static byte[] ReadAt(Stream file, long position, int count)
        {
            if (position < 0 || position + count > file.Length) throw new InvalidDataException("Damaged compound file");
            file.Position = position;
            var buffer = new byte[count]; var read = 0;
            while (read < count) { var n = file.Read(buffer, read, count - read); if (n == 0) throw new InvalidDataException("Truncated compound file"); read += n; }
            return buffer;
        }
        internal static ushort U16(byte[] buffer, int offset)
        {
            if (offset < 0 || offset + 2 > buffer.Length) throw new InvalidDataException("Damaged document");
            return BitConverter.ToUInt16(buffer, offset);
        }
        internal static uint U32(byte[] buffer, int offset)
        {
            if (offset < 0 || offset + 4 > buffer.Length) throw new InvalidDataException("Damaged document");
            return BitConverter.ToUInt32(buffer, offset);
        }
    }
}
