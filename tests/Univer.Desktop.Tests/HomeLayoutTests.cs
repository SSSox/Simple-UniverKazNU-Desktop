using System.Collections.Generic;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class HomeLayoutTests
    {
        // Page width, sides and tile columns as measured on the live news page: the assistant button's room is on the right.
        [Theory]
        [InlineData(805f, 16f, 96f, 3)]
        [InlineData(1229f, 24f, 96f, 4)]
        [InlineData(1729f, 164.5f, 164.5f, 6)]
        [InlineData(600f, 16f, 96f, 2)]
        public void ThePlaceholderColumnIsThePagesOwn(float client, float left, float right, int columns)
        {
            Assert.Equal(left, HomeLayout.Left(client), 1);
            Assert.Equal(right, HomeLayout.Right(client), 1);
            Assert.Equal(columns, HomeLayout.Columns(client - left - right));
        }

        [Theory]
        [InlineData(1104f, 969f, 969f)]
        [InlineData(1200f, 1065f, 900f)]
        [InlineData(820f, 693f, 693f)]
        public void TheNewsKeepTheTilesEdgesUntilTheWindowIsWide(float window, float column, float news) { Assert.Equal(news, HomeLayout.NewsColumn(window, column)); }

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
