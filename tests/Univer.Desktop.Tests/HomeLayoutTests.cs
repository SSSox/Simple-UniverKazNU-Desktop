using System.Collections.Generic;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class HomeLayoutTests
    {
        // Page width, side and tile columns as measured on the live news page.
        [Theory]
        [InlineData(859f, 45.5f, 3)]
        [InlineData(1229f, 144f, 4)]
        [InlineData(1729f, 164.5f, 6)]
        [InlineData(600f, 16f, 2)]
        public void ThePlaceholderColumnIsThePagesOwn(float client, float side, int columns)
        {
            Assert.Equal(side, HomeLayout.Side(client), 1);
            Assert.Equal(columns, HomeLayout.Columns(client - 2 * HomeLayout.Side(client)));
        }

        [Fact]
        public void TilesFollowTheSetTheHiddenOnesAndThePins()
        {
            Assert.Equal(11, HomeLayout.Tiles(null, null, null));
            Assert.Equal(10, HomeLayout.Tiles(null, new[] { "https://univer.kaznu.kz/student/umkd/" }, null));
            Assert.Equal(12, HomeLayout.Tiles(null, null, new[] { new PinnedLink { Title = "План", Url = "https://univer.kaznu.kz/student/transcript/" } }));
            // An order naming a tile only the earlier set had keeps that set of six.
            Assert.Equal(6, HomeLayout.Tiles(new List<string> { "https://univer.kaznu.kz/ssc/" }, null, null));
        }
    }
}
