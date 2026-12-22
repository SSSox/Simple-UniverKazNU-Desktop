using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Univer.Desktop.UI;

namespace Univer.Desktop.Core
{
    // One course row of «Текущая аттестация» (/student/attestation/): the discipline and its cells in the page's order.
    internal sealed class GradeRow
    {
        public string Course = "";
        public List<string> Values = new List<string>();
    }
    // What the attestation table said at one reading: its headings and rows, as text. Nothing else of the page is kept.
    internal sealed class GradeSheet
    {
        internal const int Version = 1;
        internal const int MaxRows = 60, MaxColumns = 16, MaxText = 200;
        public List<string> Headings = new List<string>();
        public List<GradeRow> Rows = new List<GradeRow>();
        public string Account = "";
        public DateTime ReadAt;
        // The journal's graded cells at this reading (JournalWorks), so a change can name the work; null when not read.
        public List<GradeWork> Works;

        // The table whose first row is only headings (four or more) and names a score column; the course rows are the ones
        // with a cell under every heading (the GPA/credits total row spans columns and is not a course).
        internal static GradeSheet Parse(string html, string account, DateTime at)
        {
            // Without the login's mark nothing is read or kept: a reading could not be told from another account's.
            if (string.IsNullOrEmpty(account)) return null;
            var tables = HtmlTables.Read(html);
            if (tables == null) return null;
            foreach (var table in tables)
            {
                if (table.Count < 1) continue;
                var head = table[0];
                if (head.Count < 4 || head.Count > MaxColumns || head.Any(c => !c.Heading)) continue;
                var headings = head.Select(c => Fold(c.Text)).ToList();
                if (!headings.Any(Score)) continue;
                var sheet = new GradeSheet { Headings = headings, Account = account ?? "", ReadAt = at };
                foreach (var row in table.Skip(1))
                {
                    if (row.Count != head.Count || row.Any(c => c.Heading || c.Span > 1)) continue;
                    var name = Fold(row[0].Text);
                    if (name.Length == 0) continue;
                    if (sheet.Rows.Count >= MaxRows) return null;
                    sheet.Rows.Add(new GradeRow { Course = name, Values = row.Skip(1).Select(c => Fold(c.Text)).ToList() });
                }
                return sheet.Rows.Count > 0 ? sheet : null;
            }
            return null;
        }
        // Scores are the control columns, the exam and the total; credits, GPA, the letter and its word follow from them.
        // The names cover the ones page-common.js (`heads`) knows in the three languages of the site; a total may have a second word
        // («Жалпы балл», «Total score»).
        private static readonly Regex ScoreHeading = new Regex(
            @"^(?:(?:РК|RK|РА|RA|АБ|МБ|БК|MT|RC|Mid(?:term)?)\.?\s*\d?\s*\*?|" +
            @"(?<final>(?:ПА|PA|АА|AA|ГЭК|МЕК|GAK|ИК|IC|FC|Экз(?:амен)?|Емт(?:ихан)?|Exam)\.?\s*\d?\s*\*?|" +
            @"(?:Сумма|Sum|Total|Score|Балл|Жалпы|Жиыны|Барлығы|Қорытынды|Итог)[\p{L} .]*\*?))$",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        private static readonly Regex ZeroScore = new Regex(@"^0+(?:[.,]0+)?\*?$");
        internal static bool Score(string heading) { return ScoreHeading.IsMatch(heading ?? ""); }
        internal static string Fold(string text)
        {
            var folded = Regex.Replace(text ?? "", @"\s+", " ").Trim();
            return folded.Length > MaxText ? folded.Substring(0, MaxText) : folded;
        }

        // The discipline heading and overlap in at least half the previous uniquely named courses establish continuity.
        internal static List<GradeChange> Changes(GradeSheet before, GradeSheet now)
        {
            var changes = new List<GradeChange>();
            if (before == null || now == null || before.Account != now.Account ||
                before.Headings[0] != now.Headings[0]) return changes;
            var beforeRows = before.Rows.ToLookup(r => r.Course);
            var nowRows = now.Rows.ToLookup(r => r.Course);
            var previousCourses = beforeRows.Where(group => group.Count() == 1);
            var sharedCourses = previousCourses.Count(group => nowRows[group.Key].Count() == 1);
            if (sharedCourses == 0 || sharedCourses * 2 < previousCourses.Count()) return changes;
            // Two or more published scores back at zero or empty is a new term that kept some course names, not news.
            if (Resets(before, now, nowRows) >= 2) return changes;
            var nowColumns = now.Headings.Skip(1).ToLookup(heading => heading);
            var beforeIndexes = before.Headings.Skip(1).Select((heading, index) => new { heading, index })
                .ToLookup(column => column.heading, column => column.index);
            foreach (var row in now.Rows)
            {
                var matches = beforeRows[row.Course];
                if (nowRows[row.Course].Count() > 1 || matches.Count() > 1) continue;
                var was = matches.SingleOrDefault();
                var cells = new List<string>();
                for (var c = 0; c < row.Values.Count && c + 1 < now.Headings.Count; c++)
                {
                    var heading = now.Headings[c + 1];
                    var score = ScoreHeading.Match(heading);
                    var indexes = beforeIndexes[heading];
                    if (!score.Success || nowColumns[heading].Count() > 1 || indexes.Count() > 1) continue;
                    var value = row.Values[c];
                    var previous = was != null && indexes.Any() ? was.Values[indexes.Single()] : "";
                    if (value.Length == 0 || value == previous) continue;
                    if (ZeroScore.IsMatch(value) && (was == null ||
                        (score.Groups["final"].Success && (previous.Length == 0 || ZeroScore.IsMatch(previous))))) continue;
                    cells.Add(heading.TrimEnd('*') + " " + value);
                }
                if (cells.Count > 0) changes.Add(new GradeChange { Course = row.Course, Cells = cells, Works = NewWorks(before.Works, now.Works, row.Course) });
            }
            return changes;
        }
        // The graded cells of this course that the earlier journal reading did not have, or had with another score: what
        // the new score was given for. Nothing when either reading of the journal is missing.
        internal static List<string> NewWorks(List<GradeWork> before, List<GradeWork> now, string course)
        {
            var named = new List<string>();
            if (before == null || now == null) return named;
            var key = course.ToLowerInvariant();
            var known = new HashSet<string>(before.Select(w => w.Course.ToLowerInvariant() + "|" + w.Period + "|" + w.Label + "|" + w.Value));
            foreach (var work in now)
            {
                if (work.Course.ToLowerInvariant() != key || known.Contains(key + "|" + work.Period + "|" + work.Label + "|" + work.Value)) continue;
                var text = work.Label + ": " + work.Value;
                if (!named.Contains(text)) named.Add(text);
            }
            return named;
        }
        private static int Resets(GradeSheet before, GradeSheet now, ILookup<string, GradeRow> nowRows)
        {
            var count = 0;
            foreach (var was in before.Rows)
            {
                var row = nowRows[was.Course].FirstOrDefault();
                if (row == null) continue;
                for (var c = 0; c < was.Values.Count && c + 1 < before.Headings.Count; c++)
                {
                    var at = now.Headings.IndexOf(before.Headings[c + 1]) - 1;
                    if (at < 0 || at >= row.Values.Count || !Score(before.Headings[c + 1])) continue;
                    var value = was.Values[c];
                    if (value.Length > 0 && !ZeroScore.IsMatch(value) && (row.Values[at].Length == 0 || ZeroScore.IsMatch(row.Values[at]))) count++;
                }
            }
            return count;
        }
        internal string Serialize()
        {
            var rows = Rows.Select(r => new Dictionary<string, object> { { "course", r.Course }, { "values", r.Values.Cast<object>().ToList() } }).ToList();
            var json = new Dictionary<string, object> { { "version", Version }, { "account", Account },
                { "read", ReadAt.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture) }, { "headings", Headings.Cast<object>().ToList() }, { "rows", rows } };
            if (Works != null) json["works"] = Works.Select(w => (object)new List<object> { w.Course, w.Period, w.Label, w.Value }).ToList();
            return new JavaScriptSerializer { MaxJsonLength = 1000000 }.Serialize(json);
        }
        // The kept reading, checked as strictly as a page: a damaged file, another account's or another version is none.
        internal static GradeSheet Load(string raw, string account)
        {
            if (string.IsNullOrEmpty(raw) || raw.Length > 1000000 || string.IsNullOrEmpty(account)) return null;
            try
            {
                var json = new JavaScriptSerializer { MaxJsonLength = 1000000 }.DeserializeObject(raw) as Dictionary<string, object>;
                object version, owner, read, headings, rows; DateTime at;
                if (json == null || !json.TryGetValue("version", out version) || !(version is int) || (int)version != Version) return null;
                if (!json.TryGetValue("account", out owner) || !(owner is string) || (string)owner != (account ?? "")) return null;
                if (!json.TryGetValue("read", out read) || !(read is string) || !DateTime.TryParseExact((string)read, "yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out at)) return null;
                var heads = json.TryGetValue("headings", out headings) ? Texts(headings as IList) : null;
                if (heads == null || heads.Count < 4 || heads.Count > MaxColumns) return null;
                var list = json.TryGetValue("rows", out rows) ? rows as IList : null;
                if (list == null || list.Count == 0 || list.Count > MaxRows) return null;
                var sheet = new GradeSheet { Headings = heads, Account = (string)owner, ReadAt = at };
                foreach (var item in list)
                {
                    var row = item as Dictionary<string, object>; object course, values;
                    if (row == null || !row.TryGetValue("course", out course) || !(course is string) || ((string)course).Length == 0 || ((string)course).Length > MaxText) return null;
                    var cells = row.TryGetValue("values", out values) ? Texts(values as IList) : null;
                    if (cells == null || cells.Count != heads.Count - 1) return null;
                    sheet.Rows.Add(new GradeRow { Course = (string)course, Values = cells });
                }
                // The journal's cells are optional: a reading kept without them names no work at the next change.
                object works;
                if (json.TryGetValue("works", out works))
                {
                    var items = works as IList;
                    if (items == null || items.Count > JournalWorks.MaxWorks) return null;
                    sheet.Works = new List<GradeWork>();
                    foreach (var item in items)
                    {
                        var parts = Texts(item as IList);
                        if (parts == null || parts.Count != 4 || parts[0].Length == 0 || parts[2].Length == 0) return null;
                        sheet.Works.Add(new GradeWork { Course = parts[0], Period = parts[1], Label = parts[2], Value = parts[3] });
                    }
                }
                return sheet;
            }
            catch (Exception) { return null; }
        }
        private static List<string> Texts(IList items)
        {
            if (items == null || items.Count > MaxColumns) return null;
            var texts = new List<string>();
            foreach (var item in items) { var text = item as string; if (text == null || text.Length > MaxText) return null; texts.Add(text); }
            return texts;
        }
    }
    internal sealed class GradeChange
    {
        public string Course = "";
        public List<string> Cells = new List<string>();
        // The journal's labels of the newly graded work, «семинар 4: 6».
        public List<string> Works = new List<string>();
    }
    // One graded cell of the journal (/student/attendance/full/): its course, control period, the teacher's label
    // (the cell's title, «семинар 4», seen live on 10 Dec 2026) and the score.
    internal sealed class GradeWork
    {
        public string Course = "", Period = "", Label = "", Value = "";
    }
    // A bounded reading of the journal page for the grade notice: course headings («Политология ([РК1 + РК2 + Экз] (100))
    // 01.09.2026 - …» in a td.ct), the control period of each class table (its first heading, «РК1 (100)») and the cells
    // with a title and a number. Same limits as HtmlTables; null when the page is too large or takes too long.
    internal static class JournalWorks
    {
        internal const string Path = "/student/attendance/full/";
        internal const int MaxWorks = 3000;
        private static readonly Regex Tag = new Regex(@"<!--.*?-->|<(script|style|textarea)\b[^>]*>.*?</\1\s*>|<(/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>", RegexOptions.Singleline | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));
        private static readonly Regex Title = new Regex(@"\btitle\s*=\s*(?:""([^""]*)""|'([^']*)')", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        private static readonly Regex Ct = new Regex(@"\bclass\s*=\s*(?:""[^""]*\bct\b[^""]*""|'[^']*\bct\b[^']*'|ct\b)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        private static readonly Regex Heading = new Regex(@"^(.+?)\s*(?:\(\[|\d{2}\.\d{2}\.\d{4})", RegexOptions.CultureInvariant);
        private static readonly Regex Period = new Regex(@"^((?:РК|RK|МБ|АБ)\s*\d)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        private static readonly Regex Number = new Regex(@"^\d{1,3}(?:[.,]\d{1,2})?$", RegexOptions.CultureInvariant);
        internal static List<GradeWork> Parse(string html)
        {
            if (string.IsNullOrEmpty(html) || html.Length > HtmlTables.MaxLength) return null;
            try { return Read(html); }
            catch (RegexMatchTimeoutException) { return null; }
        }
        private static List<GradeWork> Read(string html)
        {
            var works = new List<GradeWork>(); var periods = new Stack<string>();
            string course = null, title = null; var kind = 0; var text = new StringBuilder(); var tags = 0; var at = 0;
            var clock = System.Diagnostics.Stopwatch.StartNew();
            // kind: 0 nothing, 1 a td.ct (a course heading or not), 2 a table's heading cell while its period is unknown, 3 a titled cell.
            Action finish = () =>
            {
                if (kind != 0)
                {
                    var decoded = WebUtility.HtmlDecode(text.ToString());
                    var value = GradeSheet.Fold(decoded);
                    if (kind == 1)
                    {
                        var m = Heading.Match(Regex.Replace(decoded, @"\s+", " ").Trim());
                        if (m.Success) { var name = GradeSheet.Fold(m.Groups[1].Value); course = name.Length > 0 ? name : null; }
                    }
                    else if (kind == 2) { var m = Period.Match(value); if (m.Success && periods.Count > 0) { periods.Pop(); periods.Push(Regex.Replace(m.Groups[1].Value, @"\s+", "")); } }
                    else if (kind == 3 && course != null && Number.IsMatch(value) && works.Count < MaxWorks)
                        works.Add(new GradeWork { Course = course, Period = periods.Count > 0 ? periods.Peek() : "", Label = title, Value = value });
                }
                kind = 0; title = null; text.Clear();
            };
            for (var m = Tag.Match(html); m.Success; m = m.NextMatch())
            {
                if (++tags > HtmlTables.MaxTags || clock.Elapsed > HtmlTables.Budget) return null;
                if (kind != 0 && m.Index > at && text.Length < 4 * GradeSheet.MaxText) text.Append(html, at, Math.Min(m.Index - at, 4 * GradeSheet.MaxText));
                at = m.Index + m.Length;
                if (!m.Groups[3].Success) continue;
                var closing = m.Groups[2].Value == "/"; var name = m.Groups[3].Value.ToLowerInvariant();
                if (name == "br") { if (kind != 0) text.Append(' '); continue; }
                if (name == "table") { finish(); if (!closing) periods.Push(""); else if (periods.Count > 0) periods.Pop(); continue; }
                if (name == "tr") { finish(); continue; }
                if (name != "td" && name != "th") continue;
                finish();
                if (closing) continue;
                var attributes = m.Groups[4].Value;
                if (name == "th") { if (periods.Count > 0 && periods.Peek() == "") kind = 2; continue; }
                var label = Title.Match(attributes);
                if (label.Success)
                {
                    title = GradeSheet.Fold(WebUtility.HtmlDecode(label.Groups[1].Success ? label.Groups[1].Value : label.Groups[2].Value)).TrimEnd('.', ':', ' ');
                    if (title.Length > 0 && title.Length <= 80) kind = 3; else title = null;
                }
                else if (Ct.IsMatch(attributes)) kind = 1;
            }
            finish();
            return works;
        }
    }
    internal sealed class GradeWatch
    {
        private int failures;
        private GradeSheet pending;
        private string loadedAccount;
        internal GradeSheet Baseline { get; private set; }
        internal bool HasPending { get { return pending != null; } }
        internal bool HasUnannouncedReading { get { return HasPending && pending != Baseline; } }

        internal void LoadBaseline(string account, Func<string, GradeSheet> load)
        {
            if (string.IsNullOrEmpty(account) || loadedAccount == account) return;
            Baseline = load(account);
            loadedAccount = account;
            pending = null;
            failures = 0;
        }

        internal long NextDelay(int interval, bool completed)
        {
            if (completed) failures = 0;
            else if (failures < 3) failures++;
            if (failures == 1) return 60000;
            if (failures == 2) return 300000;
            return GradeNotice.Interval(interval) * 60000L;
        }

        internal async Task<bool> RecordAsync(GradeSheet sheet, Func<List<GradeChange>, bool> announce, Func<GradeSheet, Task> save)
        {
            var next = HasUnannouncedReading ? pending : sheet ?? pending;
            if (next == null) return false;
            pending = next;
            if (HasUnannouncedReading)
            {
                var changes = GradeSheet.Changes(Baseline, next);
                if (changes.Count > 0 && !announce(changes)) return false;
            }
            // Keep the sent reading for a save retry without showing the balloon again.
            Baseline = next;
            try { await save(next); }
            catch (Exception) { return false; }
            pending = null;
            return true;
        }
    }
    // The balloon's words: at most three courses, the rest counted; behind a PIN only that something is new.
    internal static class GradeNotice
    {
        internal const int Lines = 3;
        internal static string Title(IList<GradeChange> changes, string lang) { return Strings.Get(changes.Count > 1 ? "gradesNewMany" : "gradesNew", lang); }
        internal static string Body(IList<GradeChange> changes, string lang, bool locked)
        {
            if (locked) return Strings.Get("gradesLocked", lang);
            // The work beside its course total: «Политология: РК1 63 — семинар 4: 6»; the journal runs by date, so the last three are the newest.
            var lines = changes.Take(Lines).Select(c => c.Course + ": " + string.Join(" · ", c.Cells) + (c.Works.Count > 0 ? " — " + string.Join(", ", c.Works.Skip(Math.Max(0, c.Works.Count - 3))) : "")).ToList();
            if (changes.Count > Lines) lines.Add(string.Format(Strings.Get("gradesMore", lang), changes.Count - Lines));
            var body = string.Join(Environment.NewLine, lines);
            // A balloon holds 255 characters.
            return body.Length > 250 ? body.Substring(0, 249) + "…" : body;
        }
        // How often the attestation page is read: a choice of these, in minutes.
        internal static readonly int[] Intervals = { 5, 15, 30, 60, 120 };
        internal const int DefaultInterval = 30;
        internal static int Interval(int minutes) { return Intervals.Contains(minutes) ? minutes : DefaultInterval; }
    }
    internal static class GradeFile
    {
        internal const string Name = "grades.json";
        internal static GradeSheet Read(string root, string account)
        {
            try { var path = Path.Combine(root, Name); return File.Exists(path) ? GradeSheet.Load(File.ReadAllText(path, Encoding.UTF8), account) : null; }
            catch (Exception) { return null; }
        }
        internal static void Write(string root, GradeSheet sheet) { AtomicFile.Write(Path.Combine(root, Name), Encoding.UTF8.GetBytes(sheet.Serialize())); }
        internal static void Remove(string root) { File.Delete(Path.Combine(root, Name)); }
    }

    // A tolerant, bounded reading of HTML tables: rows of cells with their text, whether a cell is a heading and its column
    // span. No scripts, styles or comments are read as text; nested tables are tables of their own. The work stops at the
    // answer's size, the number of tags and a time budget instead of going as far as the page says; a table with more
    // rows or cells than the limits is left out.
    internal sealed class HtmlCell
    {
        public bool Heading; public int Span = 1; public string Text = "";
    }
    internal static class HtmlTables
    {
        internal const int MaxLength = 2000000, MaxTags = 60000, MaxRows = 400, MaxCells = 64;
        // The whole reading of one page: the regex timeout bounds a single match only, and many unclosed «<!--» or «<script»
        // would each scan to the end of the page.
        internal static readonly TimeSpan Budget = TimeSpan.FromSeconds(1);
        private static readonly Regex Tag = new Regex(@"<!--.*?-->|<(script|style|textarea)\b[^>]*>.*?</\1\s*>|<(/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>", RegexOptions.Singleline | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));
        private static readonly Regex ColSpan = new Regex(@"\bcolspan\s*=\s*[""']?(\d{1,3})", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        internal static List<List<List<HtmlCell>>> Read(string html)
        {
            if (string.IsNullOrEmpty(html) || html.Length > MaxLength) return null;
            try { return Tables(html); }
            catch (RegexMatchTimeoutException) { return null; }
        }
        private static List<List<List<HtmlCell>>> Tables(string html)
        {
            var done = new List<List<List<HtmlCell>>>();
            var open = new Stack<List<List<HtmlCell>>>();
            // A table past MaxRows or MaxCells is dropped, not the page, and tables are not counted: the site's layout and
            // menu tables around the grades table must not hide it. The tags limit bounds the whole reading.
            var dropped = new HashSet<List<List<HtmlCell>>>();
            Action<List<List<HtmlCell>>> keep = finished => { if (!dropped.Contains(finished)) done.Add(finished); };
            HtmlCell cell = null; var text = new StringBuilder(); var tags = 0; var at = 0;
            var clock = System.Diagnostics.Stopwatch.StartNew();
            Action closeCell = () => { if (cell != null) { cell.Text = GradeSheet.Fold(WebUtility.HtmlDecode(text.ToString())); cell = null; } text.Clear(); };
            for (var m = Tag.Match(html); m.Success; m = m.NextMatch())
            {
                if (++tags > MaxTags || clock.Elapsed > Budget) return null;
                if (cell != null && m.Index > at && text.Length < 4 * GradeSheet.MaxText) text.Append(html, at, Math.Min(m.Index - at, 4 * GradeSheet.MaxText));
                at = m.Index + m.Length;
                if (!m.Groups[3].Success) continue;
                var closing = m.Groups[2].Value == "/"; var name = m.Groups[3].Value.ToLowerInvariant();
                if (name == "br" && cell != null) { text.Append(' '); continue; }
                if (name == "table")
                {
                    closeCell();
                    if (!closing) open.Push(new List<List<HtmlCell>>());
                    else if (open.Count > 0) keep(open.Pop());
                    continue;
                }
                if (open.Count == 0) continue;
                var table = open.Peek();
                if (dropped.Contains(table)) continue;
                if (name == "tr") { closeCell(); if (!closing) { if (table.Count >= MaxRows) { dropped.Add(table); table.Clear(); continue; } table.Add(new List<HtmlCell>()); } continue; }
                if (name == "td" || name == "th")
                {
                    closeCell();
                    if (closing) continue;
                    if (table.Count == 0) table.Add(new List<HtmlCell>());
                    var row = table[table.Count - 1];
                    if (row.Count >= MaxCells) { dropped.Add(table); table.Clear(); continue; }
                    var span = ColSpan.Match(m.Groups[4].Value); int count;
                    cell = new HtmlCell { Heading = name == "th", Span = span.Success && int.TryParse(span.Groups[1].Value, out count) && count > 1 ? Math.Min(count, MaxCells) : 1 };
                    row.Add(cell);
                }
            }
            closeCell();
            while (open.Count > 0) keep(open.Pop());
            return done;
        }
    }
}
