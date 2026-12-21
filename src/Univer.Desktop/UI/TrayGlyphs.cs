using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace Univer.Desktop.UI
{
    // The tray menu's icons: the shell's own line set (Icons), drawn at the screen's scale in the theme's ink, so the menu
    // and the sidebar name a section with one picture. Each call returns a new bitmap; the menu owns and disposes it.
    internal static class TrayGlyphs
    {
        public static int Side { get { return (int)Math.Round(18 * Theme.DpiScale); } }

        public static Bitmap Draw(string name, Color color)
        {
            var side = Side; var bitmap = new Bitmap(side, side);
            using (var g = Graphics.FromImage(bitmap))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.Clear(Color.Transparent);
                var area = new RectangleF(0, 0, side, side);
                switch (name)
                {
                    case "open": Icons.Draw(g, UiIcon.Home, area, color); break;
                    case "schedule": Icons.Draw(g, UiIcon.Calendar, area, color); break;
                    case "notices": Icons.Draw(g, UiIcon.Bell, area, color); break;
                    case "downloads": Icons.Draw(g, UiIcon.Downloads, area, color); break;
                    case "settings": Icons.Draw(g, UiIcon.Settings, area, color); break;
                    case "exit":
                        // The power symbol, in the set's stroke on its 24-unit grid.
                        using (var pen = new Pen(color, Icons.Stroke) { StartCap = LineCap.Round, EndCap = LineCap.Round })
                        {
                            g.ScaleTransform(side / 24f, side / 24f);
                            g.DrawArc(pen, 5, 6, 14, 14, -60, 300);
                            g.DrawLine(pen, 12, 3, 12, 12);
                        }
                        break;
                }
            }
            return bitmap;
        }
    }
    // The menu's first row: the app's mark, its name and, under it, the next class. Not a command: it is never selected.
    // It is a menu item only so that the menu lays it out across its whole width; it paints itself.
    internal sealed class TrayHeader : ToolStripMenuItem
    {
        public Icon Mark; private string title = "", line = "";
        private const TextFormatFlags Flags = TextFormatFlags.NoPrefix | TextFormatFlags.NoPadding | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis;
        public string Title { get { return title; } set { title = value ?? ""; Widest(); } }
        public string Line { get { return line; } set { line = value ?? ""; Widest(); } }
        // The menu measures a row by its text: the longer of the two lines stands for both (the second is drawn smaller).
        private void Widest() { Text = (line.Length > title.Length ? line : title).Replace("&", "&&"); AccessibleName = line.Length == 0 ? title : title + ", " + line; }
        public override bool CanSelect { get { return false; } }
        private static int D(float value) { return (int)Math.Round(value * Theme.DpiScale); }
        public override Size GetPreferredSize(Size constrainingSize) { var size = base.GetPreferredSize(constrainingSize); return new Size(size.Width, D(48)); }
        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics; var side = D(28); var left = D(4); var top = (Height - side) / 2;
            if (Mark != null) using (var sized = new Icon(Mark, new Size(D(32), D(32)))) using (var image = sized.ToBitmap())
            {
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.DrawImage(image, new Rectangle(left, top, side, side));
            }
            using (var small = Theme.Font(9))
            {
                var x = left + side + D(10); var room = Math.Max(0, Width - x - D(8));
                var first = TextRenderer.MeasureText(title, Font, Size.Empty, Flags).Height; var second = line.Length == 0 ? 0 : TextRenderer.MeasureText(line, small, Size.Empty, Flags).Height;
                var y = (Height - first - second) / 2;
                TextRenderer.DrawText(g, title, Font, new Rectangle(x, y, room, first), Theme.Ink, Flags);
                if (second > 0) TextRenderer.DrawText(g, line, small, new Rectangle(x, y + first, room, second), Theme.Muted, Flags);
            }
        }
    }
    // A menu row with a count on its right edge (unread notices); zero shows nothing.
    internal sealed class BadgeMenuItem : ToolStripMenuItem
    {
        public readonly int Count;
        public BadgeMenuItem(string text, Image image, int count) : base(text, image)
        {
            Count = count;
            if (count > 0) { ShortcutKeyDisplayString = count > 99 ? "99+" : count.ToString(System.Globalization.CultureInfo.InvariantCulture); AccessibleName = text + ", " + ShortcutKeyDisplayString; }
        }
    }
}
