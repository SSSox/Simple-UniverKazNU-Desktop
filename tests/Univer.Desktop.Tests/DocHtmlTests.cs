using System;
using System.IO;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class DocHtmlTests
    {
        // The same synthetic document saved by Word as .doc and .docx: heading, bold/italic, a web link,
        // colour, size, highlight, a numbered list, a first-line indent, a picture and a table with merged cells.
        private static readonly string Doc = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Fixtures", "synthetic.doc");
        private static readonly string Docx = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Fixtures", "synthetic.docx");
        private static readonly PreviewOptions Options = new PreviewOptions("Fixture", "Table hint");
        private static string Body(string html) { return html.Substring(html.IndexOf("<body>", StringComparison.Ordinal)); }
        [Fact]
        public void LegacyWordDocumentRendersWithoutOffice()
        {
            var document = DocHtml.Convert(Doc, Options);
            var body = Body(document.Html);
            Assert.Contains("<h1><span style=\"color:#2f5496\">Методические указания QA</span></h1>", body);
            Assert.Contains("Обычный текст и <b>жирный фрагмент</b> и <i>курсив</i>.", body);
            Assert.Contains("<a href=\"https://example.com/qa\">", body);
            Assert.Contains("<p style=\"text-align:center\"><span style=\"color:#ff0000\">Красный по центру</span></p>", body);
            Assert.Contains("<span style=\"font-size:1.64em\">Крупный</span> обычный", body);
            Assert.Contains("<span style=\"background:#ffff00\">Выделено</span>", body);
            Assert.Contains("<span class=\"marker\">1.</span>Первый пункт", body);
            Assert.Contains("<span class=\"marker\">2.</span>Второй пункт", body);
            Assert.Contains("<p style=\"text-indent:48px\">Абзац с отступом</p>", body);
            // The picture is served beside the page instead of being inlined into the markup.
            Assert.Contains("<img alt=\"\" style=\"width:48px\" src=\"images/1.png\">", body);
            Assert.DoesNotContain("data:image", body);
            var picture = Assert.Single(document.Images);
            Assert.Equal("images/1.png", picture.Path);
            Assert.Equal("image/png", picture.MimeType);
            Assert.Equal(new byte[] { 0x89, (byte)'P', (byte)'N', (byte)'G' }, new[] { picture.Data[0], picture.Data[1], picture.Data[2], picture.Data[3] });
            Assert.Contains("<td rowspan=\"2\"><p>1</p></td>", body);
            Assert.Contains("<td colspan=\"2\"><p>Итог</p></td>", body);
            Assert.Contains("<p class=\"table-help\" role=\"note\" data-text=\"Table hint\"></p>", body);
            Assert.True(body.IndexOf("</table>", StringComparison.Ordinal) < body.IndexOf("Текст после таблицы", StringComparison.Ordinal));
            Assert.DoesNotContain("HYPERLINK", body);
        }
        [Fact]
        public void DocAndDocxOfTheSameDocumentLookTheSame()
        {
            var docx = DocxHtml.Convert(Docx, Options); var doc = DocHtml.Convert(Doc, Options);
            Assert.Equal(Body(docx.Html), Body(doc.Html));
            Assert.Equal(docx.Images.Count, doc.Images.Count);
            Assert.Equal(docx.Images[0].Data, doc.Images[0].Data);
        }
        // A picture header (PICF) without a horizontal scale means 100%, not a thousandth of the goal width.
        [Fact]
        public void PictureWithoutAScaleKeepsItsWidth()
        {
            var file = File.ReadAllBytes(Doc); var found = 0;
            for (var i = 0; i + 0x22 <= file.Length; i++)
            {
                // cbHeader 0x44 at +4, mx 1000 (100%) at +0x20 and a goal width of 48 px (720 twips) at +0x1C.
                if (file[i + 4] != 0x44 || file[i + 5] != 0 || BitConverter.ToUInt16(file, i + 0x20) != 1000 || BitConverter.ToUInt16(file, i + 0x1C) != 720) continue;
                file[i + 0x20] = 0; file[i + 0x21] = 0; found++;
            }
            Assert.Equal(1, found);
            Assert.Contains("<img alt=\"\" style=\"width:48px\" src=\"images/1.png\">", DocHtml.Convert(file, Options).Html);
        }
        [Fact]
        public void NonCompoundFilesAreRejected()
        {
            Assert.Throws<InvalidDataException>(() => DocHtml.Convert(new byte[4096], Options));
            Assert.Throws<InvalidDataException>(() => DocHtml.Convert(System.Text.Encoding.ASCII.GetBytes("{\rtf1 not a binary document}"), Options));
        }
        [Fact]
        public void DamagedDocumentsFailCleanly()
        {
            var original = File.ReadAllBytes(Doc);
            var random = new Random(7);
            // Truncated or corrupted files either still render or fail with a data error, never a hang or an unrelated crash.
            foreach (var length in new[] { 512, 1024, original.Length / 2, original.Length - 100 })
            {
                var cut = new byte[length]; Array.Copy(original, cut, length);
                var error = Record.Exception(() => DocHtml.Convert(cut, Options));
                Assert.True(error == null || error is InvalidDataException || error is IOException, error?.GetType().Name);
            }
            for (var round = 0; round < 200; round++)
            {
                var copy = (byte[])original.Clone();
                for (var i = 0; i < 24; i++) copy[512 + random.Next(copy.Length - 512)] = (byte)random.Next(256);
                try { DocHtml.Convert(copy, Options); }
                catch (InvalidDataException) { }
                catch (IOException) { }
            }
        }
        [Fact]
        public void FormattingFollowsFkpBoundsAtEdgesEmptyIntervalsAndUnsortedBounds()
        {
            var sorted = RenderWithChpxBounds(
                "ABCDEFGH\r",
                origin => new[] { origin + 1, origin + 3, origin + 3, origin + 3, origin + 5, origin + 7, origin + 7 },
                origin => new[]
                {
                    ChpxRun(origin + 1, origin + 3, 0x35, 0x08, 1), // Bold
                    ChpxRun(origin + 3, origin + 3, 0x36, 0x08, 1), // Empty interval must never match
                    ChpxRun(origin + 3, origin + 3, 0x3E, 0x2A, 1),
                    ChpxRun(origin + 3, origin + 5, 0x36, 0x08, 1), // Italic
                    ChpxRun(origin + 5, origin + 7, 0x3E, 0x2A, 1), // Underline
                    ChpxRun(origin + 7, origin + 7, 0x35, 0x08, 1)  // Trailing empty interval
                });
            Assert.Contains("<p>A<b>BC</b><i>DE</i><u>FG</u>H</p>", sorted);

            // Unsorted overlapping intervals: the first matching interval in table order wins.
            var overlapping = RenderWithChpxBounds(
                "ABCDEFGH\r",
                origin => new[] { origin + 4, origin + 1, origin + 5, origin + 2, origin + 7 },
                origin => new[]
                {
                    ChpxRun(origin + 1, origin + 4, 0x3E, 0x2A, 1), // Reversed [origin+4, origin+1) is empty
                    ChpxRun(origin + 1, origin + 5, 0x35, 0x08, 1), // Matches [origin+1, origin+5) first
                    ChpxRun(origin + 5, origin + 2, 0x3E, 0x2A, 1), // Reversed [origin+5, origin+2) is empty
                    ChpxRun(origin + 2, origin + 7, 0x36, 0x08, 1)  // Only [origin+5, origin+7) reaches this
                });
            Assert.Contains("<p>A<b>BCDE</b><i>FG</i>H</p>", overlapping);

            // Unsorted bounds where the first matching interval points to a damaged FKP page: stops without falling through.
            var damagedFirst = RenderWithChpxBounds(
                "ABCDEFGH\r",
                origin => new[] { origin + 1, origin + 4, origin + 2, origin + 6 },
                origin => new[]
                {
                    null, // Out-of-bounds page number
                    ChpxRun(origin + 2, origin + 4, 0x36, 0x08, 1),
                    ChpxRun(origin + 2, origin + 6, 0x35, 0x08, 1)
                });
            Assert.Contains("<p>ABCD<b>EF</b>GH</p>", damagedFirst);
        }
        private static byte[] ChpxRun(int first, int next, byte sprmLo, byte sprmHi, byte value)
        {
            var page = new byte[512];
            BitConverter.GetBytes(first).CopyTo(page, 0);
            BitConverter.GetBytes(next).CopyTo(page, 4);
            page[8] = 250; // Offset * 2 = 500
            page[500] = 3; // cb
            page[501] = sprmLo; page[502] = sprmHi; page[503] = value;
            page[511] = 1; // crun
            return page;
        }
        private static string RenderWithChpxBounds(string text, Func<int, int[]> makeBounds, Func<int, byte[][]> makePages)
        {
            var container = new CompoundFile(File.ReadAllBytes(Doc));
            var word = (byte[])container.Stream("WordDocument").Clone();
            var lengths = 34 + BitConverter.ToUInt16(word, 32) * 2 + 2;
            var blob = lengths + BitConverter.ToUInt16(word, lengths - 2) * 4 + 2;
            var table = container.Stream((BitConverter.ToUInt16(word, 0x0A) & 0x0200) != 0 ? "1Table" : "0Table");

            var chars = System.Text.Encoding.ASCII.GetBytes(text);
            var origin = (word.Length + 511) / 512 * 512;
            var bounds = makeBounds(origin);
            var pages = makePages(origin);
            var firstPage = (origin + chars.Length + 511) / 512;
            var totalSize = firstPage * 512;
            for (var i = 0; i < pages.Length; i++) if (pages[i] != null) totalSize += 512;
            var padded = new byte[totalSize];
            word.CopyTo(padded, 0);
            chars.CopyTo(padded, origin);

            var nextPage = firstPage;
            var plcf = new byte[(pages.Length + 1) * 4 + pages.Length * 4];
            for (var i = 0; i < bounds.Length; i++) BitConverter.GetBytes(bounds[i]).CopyTo(plcf, i * 4);
            for (var i = 0; i < pages.Length; i++)
            {
                int pageIndex;
                if (pages[i] == null) { pageIndex = firstPage + pages.Length + 10; }
                else { pages[i].CopyTo(padded, nextPage * 512); pageIndex = nextPage++; }
                BitConverter.GetBytes(pageIndex).CopyTo(plcf, (pages.Length + 1) * 4 + i * 4);
            }

            // Minimal style sheet with one plain Normal style, no PAPX table, and a single-piece CLX for the text.
            var stsh = new byte[20];
            BitConverter.GetBytes((ushort)18).CopyTo(stsh, 0);
            BitConverter.GetBytes((ushort)0).CopyTo(stsh, 2);
            BitConverter.GetBytes((ushort)10).CopyTo(stsh, 4);
            var clx = new byte[5 + 8 + 8];
            clx[0] = 2;
            BitConverter.GetBytes(clx.Length - 5).CopyTo(clx, 1);
            BitConverter.GetBytes(0).CopyTo(clx, 5);
            BitConverter.GetBytes(chars.Length).CopyTo(clx, 9);
            BitConverter.GetBytes(0x40000000 | origin * 2).CopyTo(clx, 15);

            var combined = new byte[table.Length + stsh.Length + clx.Length + plcf.Length];
            table.CopyTo(combined, 0);
            var stshAt = table.Length; stsh.CopyTo(combined, stshAt);
            var clxAt = stshAt + stsh.Length; clx.CopyTo(combined, clxAt);
            var plcfAt = clxAt + clx.Length; plcf.CopyTo(combined, plcfAt);

            BitConverter.GetBytes(stshAt).CopyTo(padded, blob + 1 * 8);
            BitConverter.GetBytes(stsh.Length).CopyTo(padded, blob + 1 * 8 + 4);
            BitConverter.GetBytes(plcfAt).CopyTo(padded, blob + 12 * 8);
            BitConverter.GetBytes(plcf.Length).CopyTo(padded, blob + 12 * 8 + 4);
            BitConverter.GetBytes(0).CopyTo(padded, blob + 13 * 8);
            BitConverter.GetBytes(0).CopyTo(padded, blob + 13 * 8 + 4);
            BitConverter.GetBytes(clxAt).CopyTo(padded, blob + 33 * 8);
            BitConverter.GetBytes(clx.Length).CopyTo(padded, blob + 33 * 8 + 4);
            BitConverter.GetBytes(chars.Length).CopyTo(padded, lengths + 12);

            return Body(DocHtml.Convert(padded, name => name == "Data" ? container.Stream("Data") : combined, Options, System.Threading.CancellationToken.None).Html);
        }
    }
}
