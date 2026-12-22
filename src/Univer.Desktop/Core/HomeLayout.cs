using System;
using System.Collections.Generic;
using System.Linq;

namespace Univer.Desktop.Core
{
    // The home routes' column and tile grid as the page lays them out (shortcuts.js, back-to-top.js), in CSS pixels, so
    // the loading placeholder drawn without a captured shape stands where the page will. Measured live on 22 Dec 2026:
    // a 805 px page has 16 px on the left and three tile columns, 1229 px has 24 and four, 1729 px has 164.5 and six. The
    // right side keeps 96 px for the site's assistant button.
    internal static class HomeLayout
    {
        public const float Page = 1400, Narrowest = 360, Room = 96, Tile = 220, Gap = 12, TileHeight = 60, News = 900;
        public const int DefaultTiles = 11, EarlierTiles = 6;

        // The sides of the page column for a page of this client width.
        public static float Left(float client) { return Math.Max(Math.Max(16, Math.Min(24, (client - 868) / 2)), (client - Page) / 2); }
        public static float Right(float client) { return Math.Max(Left(client), client - Room >= Narrowest ? Room : 0); }
        // The news: a reading column in a wide window, the whole page column below 1200 px (desktop.js; the
        // window's width, scrollbar included, as a media query counts it).
        public static float NewsColumn(float window, float column) { return window < 1200 ? column : Math.Min(column, News); }
        public static int Columns(float column) { return Math.Max(1, (int)((column + Gap) / (Tile + Gap))); }
        // Tiles on the home screen, the dashed new-section slot not counted: the set in use, less the hidden ones, plus the pins.
        public static int Tiles(IEnumerable<string> order, IEnumerable<string> hidden, IEnumerable<PinnedLink> pins)
        {
            var pinned = (pins ?? Enumerable.Empty<PinnedLink>()).Where(p => p != null).Select(p => PathOf(p.Url)).ToList();
            Func<string, bool> earlierOnly = url => { var path = PathOf(url); return (path == "/student/transcript" || path == "/ssc") && !pinned.Contains(path); };
            var hiddenList = (hidden ?? Enumerable.Empty<string>()).Where(h => !string.IsNullOrEmpty(h)).Distinct().ToList();
            var earlier = (order ?? Enumerable.Empty<string>()).Any(earlierOnly) || hiddenList.Any(earlierOnly);
            return Math.Max(0, Math.Min(60, (earlier ? EarlierTiles : DefaultTiles) - hiddenList.Count + pinned.Count));
        }
        private static string PathOf(string url)
        {
            Uri parsed; if (!Uri.TryCreate(url ?? "", UriKind.Absolute, out parsed)) return "";
            var path = parsed.AbsolutePath.TrimEnd('/').ToLowerInvariant();
            return path.StartsWith("/ssc", StringComparison.Ordinal) ? "/ssc" : path;
        }
    }
}
