using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    // Files come from the site, so a crafted one must cost the preview a bounded amount of work: no recursion as deep as
    // the file says, and no loop whose length the file multiplies. Each case here used to end the process or never end.
    public sealed class ParserBoundsTests
    {
        private static readonly PreviewOptions Options = new PreviewOptions("Fixture", "Table hint");
        private static string Fixture(string name) { return Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Fixtures", name); }
        // Runs on a pool thread, as the preview does, and fails instead of waiting for work that does not end.
        private static T Within<T>(int seconds, Func<CancellationToken, T> work)
        {
            using (var stop = new CancellationTokenSource())
            {
                var task = Task.Run(() => work(stop.Token));
                if (!task.Wait(TimeSpan.FromSeconds(seconds))) { stop.Cancel(); Assert.Fail("the parser did not finish in " + seconds + " s"); }
                return task.Result;
            }
        }
        private static void Put(byte[] data, int at, int value) { BitConverter.GetBytes(value).CopyTo(data, at); }
        private static void Put16(byte[] data, int at, int value) { BitConverter.GetBytes((ushort)value).CopyTo(data, at); }

        // ---- PowerPoint 97-2003 ----
        private static byte[] Record(int type, bool container, params byte[][] parts)
        {
            var body = parts.SelectMany(p => p).ToArray(); var record = new byte[8 + body.Length];
            Put16(record, 0, container ? 0xF : 0); Put16(record, 2, type); Put(record, 4, body.Length); body.CopyTo(record, 8);
            return record;
        }
        // Shape groups nested one inside another, the innermost holding the given records.
        private static byte[] Nested(int depth, byte[] inner)
        {
            var data = new byte[depth * 8 + inner.Length];
            for (var i = 0; i < depth; i++) { Put16(data, i * 8, 0xF); Put16(data, i * 8 + 2, 0xF003); Put(data, i * 8 + 4, data.Length - (i + 1) * 8); }
            inner.CopyTo(data, depth * 8);
            return data;
        }
        private static byte[] TextShape(string text)
        { return Record(0xF004, true, Record(0xF00D, true, Record(0x0F9F, false, BitConverter.GetBytes(4)), Record(0x0FA0, false, System.Text.Encoding.Unicode.GetBytes(text)))); }
        // A one-slide PowerPoint Document stream around the slide's shape tree, and its Current User stream.
        private static byte[] Presentation(byte[] tree, out byte[] current, int unusedEntries = 0, bool selfLoop = false)
        {
            var persist = new byte[20]; Put(persist, 0, 2);
            var document = Record(0x03E8, true, Record(0x0FF0, true, Record(0x03F3, false, persist)));
            var slide = Record(0x03EE, true, Record(0x040C, true, Record(0xF002, true, Record(0xF003, true, tree))));
            var entries = new List<byte>();
            entries.AddRange(BitConverter.GetBytes(1 | 2 << 20)); entries.AddRange(BitConverter.GetBytes(0)); entries.AddRange(BitConverter.GetBytes(document.Length));
            for (var i = 0; i < unusedEntries; i++) { entries.AddRange(BitConverter.GetBytes(100 | 4095 << 20)); entries.AddRange(new byte[4095 * 4]); }
            var directory = Record(0x1772, false, entries.ToArray());
            var edit = new byte[28]; var editAt = document.Length + slide.Length + directory.Length;
            Put(edit, 8, selfLoop ? editAt : 0); Put(edit, 12, document.Length + slide.Length); Put(edit, 16, 1);
            current = new byte[20]; Put(current, 12, unchecked((int)0xE391C05F)); Put(current, 16, editAt);
            return document.Concat(slide).Concat(directory).Concat(Record(0x0FF5, false, edit)).ToArray();
        }
        private static string Slides(byte[] tree)
        {
            byte[] current; var document = Presentation(tree, out current);
            return Within(20, stop => SlideMarkup.Write(PptHtml.Read(document, current, null, stop), Options, stop).Html);
        }

        [Fact]
        public void Ppt_GroupsNestedWithoutEndDoNotOverflowTheStack()
        {
            // 100 000 groups inside one another: recursion that deep is a stack overflow, which no handler can catch.
            var html = Slides(Nested(100000, new byte[0]));
            Assert.Contains("class=\"slide\"", html);
        }

        [Fact]
        public void Ppt_GroupsOfARealFileKeepTheirText()
        {
            var head = Record(0xF004, true);
            Assert.Contains("Вложенный текст", Slides(Nested(16, head.Concat(TextShape("Вложенный текст")).ToArray())));
            Assert.DoesNotContain("Слишком глубоко", Slides(Nested(17, head.Concat(TextShape("Слишком глубоко")).ToArray())));
        }

        [Fact]
        public void Ppt_EditThatNamesItselfIsRejectedWithoutRereadingTheDirectory()
        {
            // Four million directory entries, and a last edit whose "previous edit" is itself.
            byte[] current; var document = Presentation(new byte[0], out current, 1000, true);
            var error = Within(15, stop => Xunit.Record.Exception(() => PptHtml.Read(document, current, null, stop)));
            Assert.IsType<InvalidDataException>(error);
        }

        [Fact]
        public void Ppt_DirectoriesLaidOverOneAnotherAreNotReadOncePerEdit()
        {
            // 4 000 edits, each naming its own directory, and every directory runs to the end of the same 4 MB of entries.
            const int count = 4000;
            byte[] current; var start = Presentation(new byte[0], out current);
            var shared = new byte[250 * 4096 * 4];
            for (var at = 0; at < shared.Length; at += 4096 * 4) Put(shared, at, 100 | 4095 << 20);
            var headers = new byte[count * 8];
            for (var i = 0; i < count; i++) { Put16(headers, i * 8 + 2, 0x1772); Put(headers, i * 8 + 4, (count - 1 - i) * 8 + shared.Length); }
            var edits = new List<byte>(); var first = start.Length + headers.Length + shared.Length;
            for (var i = 0; i < count; i++)
            {
                var edit = new byte[28];
                Put(edit, 8, i == 0 ? 0 : first + (i - 1) * 36); Put(edit, 12, start.Length + i * 8); Put(edit, 16, 1);
                edits.AddRange(Record(0x0FF5, false, edit));
            }
            Put(current, 16, first + (count - 1) * 36);
            var document = start.Concat(headers).Concat(shared).Concat(edits).ToArray();
            var error = Within(15, stop => Xunit.Record.Exception(() => PptHtml.Read(document, current, null, stop)));
            Assert.IsType<InvalidDataException>(error);
        }

        [Fact]
        public void Ppt_LaterEditWithItsOwnDirectoryReplacesTheSlide()
        {
            // A file saved twice: the second edit's directory names a new copy of the slide, the first still lists the old.
            var head = Record(0xF004, true);
            byte[] current; var start = Presentation(head.Concat(TextShape("Старый текст")).ToArray(), out current);
            var slide = Record(0x03EE, true, Record(0x040C, true, Record(0xF002, true, Record(0xF003, true, head.Concat(TextShape("Новый текст")).ToArray()))));
            var directory = Record(0x1772, false, BitConverter.GetBytes(2 | 1 << 20), BitConverter.GetBytes(start.Length));
            var edit = new byte[28]; Put(edit, 8, BitConverter.ToInt32(current, 16)); Put(edit, 12, start.Length + slide.Length); Put(edit, 16, 1);
            Put(current, 16, start.Length + slide.Length + directory.Length);
            var document = start.Concat(slide).Concat(directory).Concat(Record(0x0FF5, false, edit)).ToArray();
            var html = Within(20, stop => SlideMarkup.Write(PptHtml.Read(document, current, null, stop), Options, stop).Html);
            Assert.Contains("Новый текст", html);
            Assert.DoesNotContain("Старый текст", html);
        }

        // ---- Word 97-2003 ----
        private sealed class Word
        {
            public byte[] Document, Table, Data; public int Lengths, Blob;
            public void Pair(int index, int offset, int size) { Put(Document, Blob + index * 8, offset); Put(Document, Blob + index * 8 + 4, size); }
            public int Append(byte[] bytes) { var at = Table.Length; Table = Table.Concat(bytes).ToArray(); return at; }
            public string Html(int seconds = 20)
            { return Within(seconds, stop => DocHtml.Convert(Document, name => name == "Data" ? Data : Table, Options, stop).Html); }
            // Replaces the style sheet with character styles that have the given properties.
            public void Styles(int count, Func<int, byte[]> properties)
            {
                var sheet = new List<byte>(); var header = new byte[20]; Put16(header, 0, 18); Put16(header, 2, count); Put16(header, 4, 10);
                sheet.AddRange(header);
                for (var i = 0; i < count; i++)
                {
                    var sprms = properties(i); var style = new byte[2 + 10 + 4 + 2 + sprms.Length];
                    Put16(style, 0, style.Length - 2); Put16(style, 2, 0x0FFE); Put16(style, 4, 0xFFF2); Put16(style, 6, 1);
                    Put16(style, 16, sprms.Length); sprms.CopyTo(style, 18);
                    sheet.AddRange(style);
                }
                Pair(1, Append(sheet.ToArray()), sheet.Count);
            }
            // Replaces the text with 8-bit characters, mapped by a piece table of the given character positions.
            public void Text(byte[] characters, int[] positions)
            {
                var origin = Document.Length; Document = Document.Concat(characters).ToArray(); var count = positions.Length - 1;
                var clx = new byte[5 + (count + 1) * 4 + count * 8]; clx[0] = 2; Put(clx, 1, clx.Length - 5);
                for (var i = 0; i <= count; i++) Put(clx, 5 + i * 4, positions[i]);
                for (var i = 0; i < count; i++) Put(clx, 5 + (count + 1) * 4 + i * 8 + 2, 0x40000000 | origin * 2);
                Pair(33, Append(clx), clx.Length); Put(Document, Lengths + 12, characters.Length);
            }
        }
        private static Word Doc()
        {
            var container = new CompoundFile(File.ReadAllBytes(Fixture("synthetic.doc")));
            var word = (byte[])container.Stream("WordDocument").Clone();
            var lengths = 34 + BitConverter.ToUInt16(word, 32) * 2 + 2;
            return new Word
            {
                Document = word, Data = container.Stream("Data"), Lengths = lengths, Blob = lengths + BitConverter.ToUInt16(word, lengths - 2) * 4 + 2,
                Table = container.Stream((BitConverter.ToUInt16(word, 0x0A) & 0x0200) != 0 ? "1Table" : "0Table")
            };
        }
        private static byte[] Follow(int style) { return new byte[] { 0x30, 0x4A, (byte)style, (byte)(style >> 8) }; }

        [Fact]
        public void Doc_SeamReadsTheFixtureAsTheFileDoes()
        { Assert.Equal(DocHtml.Convert(Fixture("synthetic.doc"), Options).Html, Doc().Html()); }

        [Fact]
        public void Doc_ChainOfStylesNamingOneAnotherDoesNotOverflowTheStack()
        {
            // 60 000 character styles, each applying the next: resolving them one inside another is a stack overflow.
            var word = Doc(); word.Styles(60000, i => Follow((i + 1) % 60000));
            Assert.Contains("Методические указания QA", word.Html());
        }

        [Fact]
        public void Doc_StyleApplyingItselfManyTimesStops()
        {
            // Sixteen self-references fan out sixteenfold at every level of the allowed depth.
            var word = Doc(); word.Styles(4, i => Enumerable.Repeat(Follow(i), 16).SelectMany(b => b).ToArray());
            Assert.Contains("Методические указания QA", word.Html());
        }

        [Fact]
        public void Doc_OverlappingPiecesAreCopiedOnce()
        {
            // 20 000 pieces that each claim the whole text of 200 000 characters.
            var text = Enumerable.Range(0, 200000).Select(i => i % 80 == 79 ? (byte)'\r' : (byte)'x').ToArray();
            var word = Doc(); word.Text(text, Enumerable.Range(0, 40001).Select(i => i % 2 == 0 ? 0 : text.Length).ToArray());
            Assert.Contains("<p>" + new string('x', 79) + "</p>", word.Html());
        }

        [Fact]
        public void Doc_FieldsOpenedWithoutEndStayCheapToRead()
        {
            // One field left open, 100 000 more with a result inside it, then 100 000 characters of text.
            var text = new List<byte> { 0x13 };
            for (var i = 0; i < 100000; i++) { text.Add(0x13); text.Add(0x14); }
            text.AddRange(Enumerable.Repeat((byte)'a', 100000)); text.Add((byte)'\r'); text.AddRange(System.Text.Encoding.ASCII.GetBytes("after\r"));
            var word = Doc(); word.Text(text.ToArray(), new[] { 0, text.Count });
            Assert.Contains("</body>", word.Html());
        }

        // A document of the given text in runs of one character, each naming character style 10, which has these properties.
        private static string StyledRuns(byte[] text, byte[] properties)
        {
            var word = Doc(); word.Styles(16, i => properties);
            var origin = word.Document.Length; word.Text(text, new[] { 0, text.Length });
            const int runs = 100; var pages = text.Length / runs;
            var first = (word.Document.Length + 511) / 512; var formatted = new byte[first * 512 + pages * 512]; word.Document.CopyTo(formatted, 0);
            var table = new byte[(pages + 1) * 4 + pages * 4];
            for (var page = 0; page < pages; page++)
            {
                var at = (first + page) * 512;
                for (var run = 0; run <= runs; run++) Put(formatted, at + run * 4, origin + page * runs + run);
                for (var run = 0; run < runs; run++) formatted[at + (runs + 1) * 4 + run] = 253;
                formatted[at + 506] = 4; Follow(10).CopyTo(formatted, at + 507); formatted[at + 511] = runs;
                Put(table, page * 4, origin + page * runs); Put(table, (pages + 1) * 4 + page * 4, first + page);
            }
            Put(table, pages * 4, origin + text.Length);
            word.Document = formatted; word.Pair(12, word.Append(table), table.Length);
            return word.Html();
        }
        private static byte[] Lines(int length) { return Enumerable.Range(0, length).Select(i => i % 80 == 79 ? (byte)'\r' : (byte)'x').ToArray(); }

        [Fact]
        public void Doc_StyleAsLargeAsItsRecordAllowsIsNotReadForEveryRun()
        {
            // 200 000 runs, each naming a character style of 63 KB of properties.
            var html = StyledRuns(Lines(200000), Enumerable.Repeat(new byte[] { 0x35, 0x08, 1 }, 21000).SelectMany(b => b).ToArray());
            Assert.Contains(new string('x', 79) + "</", html);
            Assert.Contains("</body>", html);
        }

        [Fact]
        public void Doc_CharacterStyleOfARealSizeStillShapesItsRuns()
        {
            // Bold and italic set by the style a run names: an ordinary style, of 1 KB at most, is applied in full.
            var plain = StyledRuns(Lines(400), new byte[0]);
            var bold = StyledRuns(Lines(400), new byte[] { 0x35, 0x08, 1 });
            var padded = StyledRuns(Lines(400), Enumerable.Repeat(new byte[] { 0x36, 0x08, 0 }, 340).SelectMany(b => b).Concat(new byte[] { 0x35, 0x08, 1 }).ToArray());
            Assert.NotEqual(plain, bold);
            Assert.Equal(bold, padded);
        }

        [Theory]
        [InlineData(false)]
        [InlineData(true)] // one pair out of order must not bring the linear search back
        public void Doc_ManyFkpPageBoundsStayCheapToLocate(bool unsorted)
        {
            // 40 000 one-character paragraphs after 159 200 earlier FKP entries: linear Locate scans them for every run.
            const int paragraphs = 40000, prefixPages = 159200, runsPerPage = 50, textPages = paragraphs / runsPerPage;
            var word = Doc(); word.Styles(1, _ => new byte[0]);
            var text = new byte[paragraphs * 2];
            for (var i = 0; i < paragraphs; i++) { text[i * 2] = (byte)'x'; text[i * 2 + 1] = (byte)'\r'; }
            var origin = word.Document.Length;
            word.Text(text, new[] { 0, text.Length });
            var first = (word.Document.Length + 511) / 512;
            var formatted = new byte[first * 512 + textPages * 512];
            word.Document.CopyTo(formatted, 0);
            var totalPages = prefixPages + textPages;
            var table = new byte[(totalPages + 1) * 4 + totalPages * 4];
            for (var i = 0; i < prefixPages; i++)
            {
                Put(table, i * 4, (int)((long)origin * i / prefixPages));
                Put(table, (totalPages + 1) * 4 + i * 4, first);
            }
            if (unsorted) { Put(table, 0, 1); Put(table, 4, 0); }
            for (var p = 0; p < textPages; p++)
            {
                var at = (first + p) * 512;
                for (var r = 0; r <= runsPerPage; r++) Put(formatted, at + r * 4, origin + (p * runsPerPage + r) * 2);
                for (var r = 0; r < runsPerPage; r++) formatted[at + (runsPerPage + 1) * 4 + r] = (byte)(r % 2 == 0 ? 250 : 252);
                formatted[at + 500] = 3; formatted[at + 501] = 0x35; formatted[at + 502] = 0x08; formatted[at + 503] = 1;
                formatted[at + 504] = 3; formatted[at + 505] = 0x35; formatted[at + 506] = 0x08; formatted[at + 507] = 0;
                formatted[at + 511] = runsPerPage;
                Put(table, (prefixPages + p) * 4, origin + p * runsPerPage * 2);
                Put(table, (totalPages + 1) * 4 + (prefixPages + p) * 4, first + p);
            }
            Put(table, totalPages * 4, origin + text.Length);
            word.Document = formatted; word.Pair(12, word.Append(table), table.Length); word.Pair(13, 0, 0);
            var html = Within(5, stop => DocHtml.Convert(word.Document, name => name == "Data" ? word.Data : word.Table, Options, stop).Html);
            Assert.Contains("<p><b>x</b></p><p>x</p>", html);
        }

        // ---- Workbooks ----
        private static Workbook Xlsx(string[] targets, Action<ZipArchive> parts, CancellationToken stop, bool understateWorksheetLengths = false)
        {
            using (var memory = new MemoryStream())
            {
                using (var zip = new ZipArchive(memory, ZipArchiveMode.Create, true))
                {
                    const string relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
                    using (var writer = new StreamWriter(zip.CreateEntry("xl/workbook.xml").Open(), new UTF8Encoding(false)))
                    {
                        writer.Write("<workbook xmlns:r='" + relationships + "'><sheets>");
                        for (var i = 0; i < targets.Length; i++) writer.Write("<sheet name='Sheet" + i + "' r:id='rId" + i + "'/>");
                        writer.Write("</sheets></workbook>");
                    }
                    using (var writer = new StreamWriter(zip.CreateEntry("xl/_rels/workbook.xml.rels").Open(), new UTF8Encoding(false)))
                    {
                        writer.Write("<Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'>");
                        for (var i = 0; i < targets.Length; i++) writer.Write("<Relationship Id='rId" + i + "' Type='" + relationships + "/worksheet' Target='" + targets[i] + "'/>");
                        writer.Write("</Relationships>");
                    }
                    parts(zip);
                }
                if (understateWorksheetLengths)
                {
                    // Leave compressed sizes intact, but make worksheet lengths in the central directory lie.
                    var bytes = memory.GetBuffer();
                    var at = BitConverter.ToInt32(bytes, (int)memory.Length - 6);
                    while (BitConverter.ToInt32(bytes, at) == 0x02014B50)
                    {
                        var nameLength = BitConverter.ToUInt16(bytes, at + 28);
                        if (Encoding.UTF8.GetString(bytes, at + 46, nameLength).StartsWith("xl/worksheets/", StringComparison.Ordinal)) Put(bytes, at + 24, 1);
                        at += 46 + nameLength + BitConverter.ToUInt16(bytes, at + 30) + BitConverter.ToUInt16(bytes, at + 32);
                    }
                }
                memory.Position = 0;
                using (var zip = new ZipArchive(memory, ZipArchiveMode.Read)) return XlsxHtml.Read(zip, Options, stop);
            }
        }
        private static void Worksheet(ZipArchive zip, string target, Action<TextWriter> content)
        {
            using (var writer = new StreamWriter(zip.CreateEntry("xl/" + target).Open(), new UTF8Encoding(false)))
            {
                writer.Write("<worksheet><sheetData>");
                content(writer);
                writer.Write("</sheetData></worksheet>");
            }
        }

        [Theory]
        [InlineData("worksheets/sheet.xml")]
        [InlineData("worksheets/../worksheets/%73heet.xml")]
        public void Xlsx_RepeatedWorksheetTargetsAreNotReparsed(string repeatedTarget)
        {
            var targets = new[] { "worksheets/sheet.xml" }.Concat(Enumerable.Repeat(repeatedTarget, 15)).ToArray();
            var rows = string.Concat(Enumerable.Repeat("<row/>", 20000));
            var error = Within(20, stop => Xunit.Record.Exception(() => Xlsx(targets,
                zip => Worksheet(zip, targets[0], writer => writer.Write(rows)), stop)));
            Assert.IsType<InvalidDataException>(error);
        }

        [Fact]
        public void Xlsx_TooManyDistinctEmptyWorksheetsAreRejected()
        {
            var targets = Enumerable.Range(0, 257).Select(i => "worksheets/sheet" + i + ".xml").ToArray();
            var error = Within(20, stop => Xunit.Record.Exception(() => Xlsx(targets, zip =>
            {
                foreach (var target in targets) Worksheet(zip, target, writer => { });
            }, stop)));
            Assert.IsType<PreviewLimitException>(error);
        }

        private static byte[] BiffRecord(int type, params byte[] body)
        {
            var record = new byte[4 + body.Length];
            Put16(record, 0, type); Put16(record, 2, body.Length);
            body.CopyTo(record, 4);
            return record;
        }
        private static byte[] XlsContainer(byte[] workbook)
        {
            // Minimal 512-byte-sector compound file: the FAT sectors, one directory sector and the Workbook stream.
            const int sectorSize = 512;
            var streamSectors = Math.Max(8, (workbook.Length + sectorSize - 1) / sectorSize);
            var fatSectors = 1;
            while (fatSectors * 128 < fatSectors + 1 + streamSectors) fatSectors++;
            var first = fatSectors + 1;
            var data = new byte[(1 + first + streamSectors) * sectorSize];
            Put(data, 0, unchecked((int)0xE011CFD0)); Put(data, 4, unchecked((int)0xE11AB1A1));
            Put16(data, 0x1E, 9); Put16(data, 0x20, 6);
            Put(data, 0x2C, fatSectors); Put(data, 0x30, fatSectors); Put(data, 0x38, 4096);
            Put(data, 0x3C, unchecked((int)0xFFFFFFFE)); Put(data, 0x44, unchecked((int)0xFFFFFFFE));
            for (var i = 0; i < 109; i++) Put(data, 0x4C + i * 4, i < fatSectors ? i : -1);
            var fat = sectorSize;
            for (var i = 0; i < fatSectors; i++) Put(data, fat + i * 4, unchecked((int)0xFFFFFFFD));
            Put(data, fat + fatSectors * 4, unchecked((int)0xFFFFFFFE));
            for (var i = 0; i < streamSectors; i++)
                Put(data, fat + (first + i) * 4, i + 1 < streamSectors ? first + i + 1 : unchecked((int)0xFFFFFFFE));
            // Directory (Root Entry + Workbook)
            var dir = (1 + fatSectors) * sectorSize;
            var rootName = Encoding.Unicode.GetBytes("Root Entry\0");
            rootName.CopyTo(data, dir); Put16(data, dir + 64, rootName.Length); data[dir + 66] = 5;
            Put(data, dir + 116, unchecked((int)0xFFFFFFFE));
            var bookName = Encoding.Unicode.GetBytes("Workbook\0");
            bookName.CopyTo(data, dir + 128); Put16(data, dir + 128 + 64, bookName.Length); data[dir + 128 + 66] = 2;
            Put(data, dir + 128 + 116, first); Put(data, dir + 128 + 120, workbook.Length);
            workbook.CopyTo(data, (1 + first) * sectorSize);
            return data;
        }
        private static byte[] XlsWorkbook(int sheetCount, bool shareOffset, int sheetPaddingRecords = 0, int hidden = 0)
        {
            var bof = BiffRecord(0x0809, 0x00, 0x06, 0x05, 0x00, 0x00, 0x00, 0x00, 0x00);
            var eof = BiffRecord(0x000A);
            var sheetStream = new List<byte>();
            sheetStream.AddRange(bof);
            for (var i = 0; i < sheetPaddingRecords; i++) sheetStream.AddRange(BiffRecord(0x0201, 0, 0, 0, 0, 0, 0));
            sheetStream.AddRange(eof);
            var sheetBytes = sheetStream.ToArray();
            var sheetName = new byte[] { 1, 0, (byte)'S' }; // ShortXLUnicodeString "S"
            var boundSize = 4 + 6 + sheetName.Length;
            var sheetsStart = bof.Length + sheetCount * boundSize + eof.Length;
            var stream = new List<byte>(sheetsStart + (shareOffset ? 1 : sheetCount) * sheetBytes.Length);
            stream.AddRange(bof);
            for (var i = 0; i < sheetCount; i++)
            {
                var offset = shareOffset ? sheetsStart : sheetsStart + i * sheetBytes.Length;
                var body = new byte[6 + sheetName.Length];
                Put(body, 0, offset); body[4] = (byte)(i < hidden ? 1 : 0); sheetName.CopyTo(body, 6);
                stream.AddRange(BiffRecord(0x0085, body));
            }
            stream.AddRange(eof);
            var copies = shareOffset ? 1 : sheetCount;
            for (var i = 0; i < copies; i++) stream.AddRange(sheetBytes);
            return XlsContainer(stream.ToArray());
        }

        [Fact]
        public void Xls_TooManyWorksheetsAreRejected()
        {
            var file = XlsWorkbook(257, false);
            var error = Within(20, stop => Xunit.Record.Exception(() => XlsHtml.Read(file, Options, stop)));
            Assert.IsType<PreviewLimitException>(error);
        }

        [Fact]
        public void Xls_WorkbookAtTheSheetLimitStillReads()
        {
            var file = XlsWorkbook(256, false);
            var book = Within(20, stop => XlsHtml.Read(file, Options, stop));
            Assert.Equal(256, book.Sheets.Count);
        }

        [Fact]
        public void Xls_RepeatedWorksheetOffsetsAreNotReparsed()
        {
            var file = XlsWorkbook(16, true, 3000);
            var error = Within(20, stop => Xunit.Record.Exception(() => XlsHtml.Read(file, Options, stop)));
            Assert.IsType<InvalidDataException>(error);
        }

        // Sheets that start at their own offsets but run into one formula text split over CONTINUE records.
        private static byte[] XlsSharedTail(int sheetCount, int continues)
        {
            var bof = BiffRecord(0x0809, 0x00, 0x06, 0x05, 0x00, 0x00, 0x00, 0x00, 0x00);
            var eof = BiffRecord(0x000A);
            var sheetName = new byte[] { 1, 0, (byte)'S' };
            var prefix = bof.Length + 4;
            var sheetsStart = bof.Length + sheetCount * (4 + 6 + sheetName.Length) + eof.Length;
            var stream = new List<byte>();
            stream.AddRange(bof);
            for (var i = 0; i < sheetCount; i++)
            {
                var body = new byte[6 + sheetName.Length];
                Put(body, 0, sheetsStart + i * prefix); sheetName.CopyTo(body, 6);
                stream.AddRange(BiffRecord(0x0085, body));
            }
            stream.AddRange(eof);
            for (var i = 0; i < sheetCount; i++)
            {
                // An unknown record whose body covers the later prefixes, so every sheet reaches the shared tail.
                var skip = (sheetCount - 1 - i) * prefix;
                stream.AddRange(bof);
                stream.Add(0xEE); stream.Add(0x0E); stream.Add((byte)skip); stream.Add((byte)(skip >> 8));
            }
            var formula = new byte[20]; formula[12] = 0xFF; formula[13] = 0xFF;
            stream.AddRange(BiffRecord(0x0006, formula));
            stream.AddRange(BiffRecord(0x0207, 1, 0, 0, (byte)'x'));
            var more = new byte[8000];
            for (var i = 0; i < continues; i++) stream.AddRange(BiffRecord(0x003C, more));
            stream.AddRange(eof);
            return XlsContainer(stream.ToArray());
        }

        [Fact]
        public void Xls_ContinuedFormulaTextCountsAgainstTheSheetBudget()
        {
            var file = XlsSharedTail(200, 90);
            var error = Within(20, stop => Xunit.Record.Exception(() => XlsHtml.Read(file, Options, stop)));
            Assert.IsType<PreviewLimitException>(error);
        }

        [Fact]
        public void Xls_HiddenSheetsDoNotCountAgainstTheSheetLimit()
        {
            var file = XlsWorkbook(300, false, 0, 299);
            var book = Within(20, stop => XlsHtml.Read(file, Options, stop));
            Assert.Single(book.Sheets);
        }

        [Fact]
        public void Xlsx_EmptyRowsAcrossWorksheetsShareAParsingBudget()
        {
            var targets = new[] { "worksheets/first.xml", "worksheets/second.xml" };
            var rows = string.Concat(Enumerable.Repeat("<row r='1'/>", 1000));
            var error = Within(20, stop => Xunit.Record.Exception(() => Xlsx(targets, zip =>
            {
                foreach (var target in targets) Worksheet(zip, target, writer =>
                {
                    for (var i = 0; i < 1000; i++) writer.Write(rows);
                    writer.Write("<row r='1'/>");
                });
            }, stop)));
            Assert.IsType<PreviewLimitException>(error);
        }

        [Theory]
        [InlineData(false)]
        [InlineData(true)]
        public void Xlsx_DecompressedWorksheetBytesShareAParsingBudget(bool understateWorksheetLengths)
        {
            var targets = Enumerable.Range(0, 3).Select(i => "worksheets/sheet" + i + ".xml").ToArray();
            var whitespace = new string(' ', 1024 * 1024);
            var error = Within(20, stop => Xunit.Record.Exception(() => Xlsx(targets, zip =>
            {
                foreach (var target in targets) Worksheet(zip, target, writer =>
                {
                    for (var i = 0; i < 48; i++) writer.Write(whitespace);
                });
            }, stop, understateWorksheetLengths)));
            Assert.IsType<PreviewLimitException>(error);
        }

        [Fact]
        public void Sheet_MergedAreasBeyondARealSheetStayCheapToDraw()
        {
            var book = new Workbook(); book.Styles.Add(new SheetStyle());
            var sheet = new SheetData { Name = "Лист" }; book.Sheets.Add(sheet);
            sheet.Cells[SheetData.Key(0, 0)] = new SheetCell { Text = "Начало" };
            sheet.Cells[SheetData.Key(4999, 255)] = new SheetCell { Text = "Конец" };
            // Overlapping areas that each end at the last cell, and areas as tall as the whole sheet.
            for (var top = 4999; top >= 0; top--) sheet.Merge(book, top, 0, 4999, 255);
            for (var i = 0; i < 14000; i++) sheet.Merge(book, 0, 1 + i % 200, 1048575, 255);
            // And as many small ones as a workbook keeps.
            for (var i = 0; book.Merged < SheetData.MergeLimit; i++) sheet.Merge(book, i % 5000, i % 200, i % 5000, i % 200 + 1);
            var html = Within(20, stop => SheetMarkup.Write(book, Options, stop).Html);
            Assert.Contains("Начало", html);
            Assert.Contains("rowspan=", html);
        }

        [Fact]
        public void Sheet_KeepsNoMoreMergedAreasThanARealWorkbookHas()
        {
            // The same sheet named many times over must not multiply what is kept.
            var book = new Workbook();
            for (var s = 0; s < 4; s++)
            {
                var sheet = new SheetData(); book.Sheets.Add(sheet);
                for (var i = 0; i < SheetData.MergeLimit / 2; i++) sheet.Merge(book, i, 0, i, 1);
            }
            Assert.Equal(SheetData.MergeLimit, book.Sheets.Sum(sheet => sheet.Merges.Count));
            Assert.Equal(0, book.Sheets[2].Merges.Count);
        }

        [Fact]
        public void Sheet_ManyDistinctStylesStayCheapToDraw()
        {
            const int count = 60000;
            var book = new Workbook();
            var sheet = new SheetData { Name = "Лист" };
            book.Sheets.Add(sheet);
            for (var i = 0; i < count; i++)
            {
                book.Styles.Add(new SheetStyle { Color = i.ToString("x6", System.Globalization.CultureInfo.InvariantCulture) });
                sheet.Cells[SheetData.Key(i / 100, i % 100)] = new SheetCell { Text = "x", Style = i };
            }
            var html = Within(5, stop => SheetMarkup.Write(book, Options, stop).Html);
            Assert.Contains(".grid .s59999{color:#00ea5f}", html);
        }
    }
}
