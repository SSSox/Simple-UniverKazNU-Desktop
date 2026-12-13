using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public sealed class FlowRowsTests
    {
        [Theory]
        [InlineData(new int[0], 500, 0)]
        [InlineData(new[] { 154, 136, 146 }, 500, 1)]
        [InlineData(new[] { 154, 136, 146 }, 436, 1)]
        // The banner in a narrow window: «Открыть офлайн» no longer fits beside the other two.
        [InlineData(new[] { 154, 136, 146 }, 435, 2)]
        [InlineData(new[] { 154, 136, 146 }, 200, 3)]
        // A button wider than the banner still gets a row of its own, never none.
        [InlineData(new[] { 300 }, 120, 1)]
        [InlineData(new[] { 300, 100 }, 120, 2)]
        public void ButtonsThatDoNotFitGoOnToTheNextRow(int[] widths, int available, int rows)
        { Assert.Equal(rows, FlowRows.Count(widths, available)); }
    }
}
