using System.Collections.Generic;

namespace Univer.Desktop.Core
{
    // How many rows a line of buttons takes when the ones that do not fit go on to the next row.
    internal static class FlowRows
    {
        public static int Count(IEnumerable<int> widths, int available)
        {
            var rows = 0; var used = 0;
            foreach (var width in widths)
            {
                if (rows == 0 || used + width > available) { rows++; used = 0; }
                used += width;
            }
            return rows;
        }
    }
}
