using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace Univer.Desktop.Core
{
    // Loading placeholders for the site's simpler pages, drawn from parts: each part is a block the site repeats from page to
    // page (a heading, an accordion list, a form card, a facts grid, a table, an empty state), in the order and number the
    // page shows them. LoadingView draws them; pages with a layout of their own (home, schedule, journal, УМКД) have none.
    internal enum RecipePart { Title, Subtitle, Back, Notice, Accordion, Search, Pills, Tabs, Form, Facts, Table, Empty, Pager, DocRows, Stats, News, Action, Inputs, Footer, Photo, YearBar, Segment, Fields, Cards, Questions, Boxed, Rows, Column, Line, Folded, ExamDays }
    internal struct RecipeStep { public RecipePart Part; public int A, B, C; }
    internal static class PageRecipes
    {
        private static RecipeStep S(RecipePart part, int a = 0, int b = 0, int c = 0) { return new RecipeStep { Part = part, A = a, B = b, C = c }; }
        private static KeyValuePair<Regex, RecipeStep[]> R(string path, params RecipeStep[] steps) { return new KeyValuePair<Regex, RecipeStep[]>(new Regex(path, RegexOptions.CultureInvariant), steps); }
        // Taken from the site's pages in the reading layout (22 December 2026); the first match wins. A: count or width,
        // B: kind (Accordion 1 tall, 2 with counts; Notice 1 warning, 2 card with a button, 3 plain card; Facts pairs per row;
        // Pager 1 the current period between the two steps; Table rows), C: Table 1 the last column is a button, 2 low rows.
        // Action 1 stands on the line of the part after it.
        private static readonly KeyValuePair<Regex, RecipeStep[]>[] Recipes =
        {
            R(@"^/student/monrknews(/\d+)?/?$", S(RecipePart.Title, 150), S(RecipePart.News, 4)),
            R(@"^/my/faq/\d+/?$", S(RecipePart.Title, 260), S(RecipePart.Search), S(RecipePart.Accordion, 8, 1)),
            R(@"^/my/faq/?$", S(RecipePart.Title, 260), S(RecipePart.Search), S(RecipePart.Accordion, 12)),
            R(@"^/my/docs/?$", S(RecipePart.Back), S(RecipePart.Title, 120), S(RecipePart.Search), S(RecipePart.Accordion, 10, 2)),
            R(@"^/my/messages(/.*)?$", S(RecipePart.Title, 120), S(RecipePart.Action, 1), S(RecipePart.Pills, 2), S(RecipePart.Empty), S(RecipePart.Footer)),
            R(@"^/my/calculatorgpa/?$", S(RecipePart.Title, 180), S(RecipePart.Inputs, 8)),
            R(@"^/my/appeals/new/?$", S(RecipePart.Form)),
            R(@"^/my/appeals(/.*)?$", S(RecipePart.Action, 1), S(RecipePart.Title, 230), S(RecipePart.Empty), S(RecipePart.Footer)),
            R(@"^/student/rating/?$", S(RecipePart.Title, 90), S(RecipePart.Notice, 2), S(RecipePart.Empty), S(RecipePart.Footer)),
            R(@"^/student/rating/\d+/go/?$", S(RecipePart.Title, 360), S(RecipePart.Questions, 4)),
            R(@"^/student/rating/\d+/?$", S(RecipePart.Title, 480), S(RecipePart.Cards, 4)),
            R(@"^/student/mydata(/.*)?$", S(RecipePart.Title, 220), S(RecipePart.Notice, 0), S(RecipePart.Photo)),
            R(@"^/student/practik(/.*)?$", S(RecipePart.Title, 120), S(RecipePart.DocRows, 1, 1), S(RecipePart.Title, 100), S(RecipePart.Pager, 0, 1), S(RecipePart.Empty), S(RecipePart.Footer)),
            R(@"^/student/advicer/?$", S(RecipePart.Title, 140), S(RecipePart.Notice, 1), S(RecipePart.Facts, 1, 1), S(RecipePart.Line, 200), S(RecipePart.Footer)),
            R(@"^/student/advfiles/?$", S(RecipePart.Title, 170), S(RecipePart.Empty), S(RecipePart.Footer)),
            R(@"^/student/contract(/.*)?$", S(RecipePart.Tabs, 3), S(RecipePart.Title, 100), S(RecipePart.Pager, 0, 1), S(RecipePart.Empty), S(RecipePart.Footer)),
            R(@"^/student/academcalendar(/.*)?$", S(RecipePart.Notice, 2, 3), S(RecipePart.Title, 240), S(RecipePart.Tabs, 2), S(RecipePart.Facts, 3, 2), S(RecipePart.Title, 100), S(RecipePart.Table, 4, 8)),
            R(@"^/student/myexam(/.*)?$", S(RecipePart.Tabs, 3), S(RecipePart.Folded, 90), S(RecipePart.Title, 200), S(RecipePart.Pager, 0, 1), S(RecipePart.ExamDays, 6)),
            R(@"^/student/mymidterm(/.*)?$", S(RecipePart.Tabs, 3), S(RecipePart.Title, 180), S(RecipePart.Empty), S(RecipePart.Footer)),
            R(@"^/student/educplan(/.*)?$", S(RecipePart.Title, 140), S(RecipePart.Facts, 3, 2), S(RecipePart.Tabs, 8), S(RecipePart.Title, 90), S(RecipePart.Table, 7, 10)),
            R(@"^/student/profile/?$", S(RecipePart.Back), S(RecipePart.Title, 200), S(RecipePart.Pills, 11), S(RecipePart.Subtitle, 90), S(RecipePart.Rows, 14)),
            R(@"^/student/stud/rating/anket/?$", S(RecipePart.YearBar), S(RecipePart.Pills, 3), S(RecipePart.Segment), S(RecipePart.Stats, 4), S(RecipePart.Footer)),
            R(@"^/student/stud/rating/anket/.+$", S(RecipePart.YearBar), S(RecipePart.Pills, 3), S(RecipePart.Subtitle, 200), S(RecipePart.Fields, 4)),
            R(@"^/student/testlist/?$", S(RecipePart.Tabs, 3), S(RecipePart.Folded, 100), S(RecipePart.Title, 80), S(RecipePart.Pager, 0, 1), S(RecipePart.Table, 7, 6, 1)),
            R(@"^/student/fail/?$", S(RecipePart.Tabs, 3), S(RecipePart.Line, 480), S(RecipePart.Title, 120), S(RecipePart.Notice, 4, 2), S(RecipePart.Notice, 1, 1), S(RecipePart.Title, 200), S(RecipePart.Table, 9, 1), S(RecipePart.Boxed), S(RecipePart.Footer)),
            R(@"^/student/failfx/?$", S(RecipePart.Tabs, 3), S(RecipePart.Line, 460), S(RecipePart.Title, 150), S(RecipePart.Table, 9, 1), S(RecipePart.Boxed), S(RecipePart.Footer)),
            R(@"^/student/gpaincrease/?$", S(RecipePart.Title, 150), S(RecipePart.Table, 9, 3), S(RecipePart.Boxed), S(RecipePart.Footer)),
            R(@"^/student/attestation(/.*)?$", S(RecipePart.Column, 960), S(RecipePart.Title, 480), S(RecipePart.Pager), S(RecipePart.Notice, 1), S(RecipePart.Table, 9, 9, 2)),
            R(@"^/ssc/userservicelist/?$", S(RecipePart.Tabs, 2), S(RecipePart.Title, 90), S(RecipePart.Search), S(RecipePart.Pills, 6), S(RecipePart.Table, 2, 10, 1)),
            R(@"^/ssc/statementlist/?$", S(RecipePart.Tabs, 2), S(RecipePart.Title, 140), S(RecipePart.Table, 3, 4), S(RecipePart.Footer)),
        };
        // The recipe for a page path (case does not matter), or null for a page without one.
        public static RecipeStep[] Find(string path)
        {
            path = (path ?? "").ToLowerInvariant();
            foreach (var entry in Recipes) if (entry.Key.IsMatch(path)) return entry.Value;
            return null;
        }
    }
}
