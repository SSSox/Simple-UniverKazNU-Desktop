using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    // Every section of the sidebar stays inside the window, whatever its height and the zoom.
    public class SidebarRowsTests
    {
        private const int Rows = 17, Groups = 4;
        private static float Bottom(SidebarRows plan)
        {
            var parts = plan.Captions ? Groups * SidebarRows.Caption + (Groups - 1) * SidebarRows.Gap : (Groups - 1) * SidebarRows.Divider;
            return (SidebarRows.Head + parts + Rows * plan.Step) * plan.Zoom;
        }
        [Fact]
        public void TheLastRowEndsAboveTheAccountLine()
        {
            for (var height = 581; height <= 1400; height += 7)
                foreach (var zoom in new[] { .8f, 1f, 1.1f, 1.3f, 1.6f })
                {
                    var plan = SidebarRows.Of(height, zoom, Rows, Groups);
                    Assert.True(Bottom(plan) <= height - SidebarRows.Foot * plan.Zoom + .5f, height + " at " + zoom + " ends at " + Bottom(plan));
                    Assert.True(plan.Step >= 26 && plan.Zoom >= .8f && plan.Zoom <= zoom);
                }
        }
        [Fact]
        public void AShortWindowGivesUpTheGroupNamesBeforeTheZoom()
        {
            var tall = SidebarRows.Of(1000, 1, Rows, Groups); Assert.True(tall.Captions); Assert.Equal(40, tall.Step);
            var usual = SidebarRows.Of(821, 1, Rows, Groups); Assert.True(usual.Captions); Assert.InRange(usual.Step, 32, 36);
            var least = SidebarRows.Of(581, 1, Rows, Groups); Assert.False(least.Captions); Assert.Equal(1, least.Zoom);
            Assert.True(SidebarRows.Of(821, 1.6f, Rows, Groups).Zoom < 1.6f);
        }
    }
}
