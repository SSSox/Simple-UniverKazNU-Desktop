using System;
using System.Collections.Generic;
using System.Linq;

namespace Univer.Desktop.Core
{
    // The home routes' column and tile grid as the page lays them out (shortcuts.js, back-to-top.js), in CSS pixels, so
    // the loading placeholder drawn without a captured shape stands where the page will. Measured live on 22 Dec 2026:
    // a 859 px page has 46 px sides and three tile columns, 1229 px has 144 and four, 1729 px has 164.5 and six.
    internal static class HomeLayout
    {
        public const float Page = 1400, Column = 768, Room = 144, Tile = 220, Gap = 12, TileHeight = 60, News = 900;
        public const int DefaultTiles = 11, EarlierTiles = 6;

        // Each side of the page column for a page of this client width.
        public static float Side(float client)
        {
            var gutter = Math.Max(16, Math.Min(24, (client - 868) / 2));
            var room = client >= Column ? Math.Min(Room, (client - Column) / 2) : 0;
            return Math.Max(gutter, Math.Max((client - Page) / 2, room));
        }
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
