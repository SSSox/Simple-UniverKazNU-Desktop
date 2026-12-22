using System;

namespace Univer.Desktop.Core
{
    // The sidebar's rows by the height it has, so that no section ends up below the window: a tall window gives the rows
    // air, a short one brings them together, and a shorter one still leaves out the group names (a line parts the groups).
    // Only then does the sidebar stop following a large zoom, and on a scaled screen it goes further down, as long as the
    // words stay as large as on an unscaled one. Lengths are in 96-dpi pixels at zoom 1; dpi is the screen's scale (1.5 = 150%).
    internal sealed class SidebarRows
    {
        public const int Head = 68, Foot = 40, Caption = 22, Gap = 12, Divider = 10;
        private const int Least = 26, Tight = 28, Most = 40;
        public float Zoom { get; private set; }
        public bool Captions { get; private set; }
        // The distance from one row to the next.
        public float Step { get; private set; }
        public static SidebarRows Of(float height, float wanted, int rows, int groups, float dpi = 1)
        {
            var bare = (float)(groups - 1) * Divider; var named = groups * Caption + (groups - 1) * Gap;
            // Steps of 5% keep the fonts still while the window is being resized.
            var fits = (float)Math.Floor(height / (Head + Foot + bare + rows * Least) * 20) / 20;
            var zoom = Math.Max(.8f / Math.Max(1, dpi), Math.Min(wanted, fits)); var room = height / zoom - Head - Foot;
            var step = (room - named) / rows; var captions = step >= Tight;
            if (!captions) step = (room - bare) / rows;
            return new SidebarRows { Zoom = zoom, Captions = captions, Step = Math.Max(Least, Math.Min(captions ? Most : Tight + 2, step)) };
        }
    }
}
