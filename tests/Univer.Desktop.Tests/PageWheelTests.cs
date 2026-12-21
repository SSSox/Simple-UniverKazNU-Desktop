using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class PageWheelTests
    {
        private readonly object main = new object(), viewer = new object();

        [Fact]
        public void CtrlWheelGoesToThePageOnlyWhileItsTableHasThePointer()
        {
            var wheel = new PageWheel();
            Assert.False(wheel.Passes(main));
            Assert.True(wheel.Receive(main, "univer-table-wheel:1"));
            Assert.True(wheel.Passes(main));
            // Another browser shown over the page (a document viewer) zooms the app again.
            Assert.False(wheel.Passes(viewer));
            Assert.True(wheel.Receive(main, "univer-table-wheel:0"));
            Assert.False(wheel.Passes(main));
        }

        [Fact]
        public void ANavigationEndsWhatThePageSaid()
        {
            var wheel = new PageWheel();
            wheel.Receive(main, "univer-table-wheel:1");
            wheel.Forget(viewer);
            Assert.True(wheel.Passes(main));
            wheel.Forget(main);
            Assert.False(wheel.Passes(main));
        }

        [Fact]
        public void OnlyTheBrowserThatAskedCanLetGo()
        {
            var wheel = new PageWheel();
            wheel.Receive(main, "univer-table-wheel:1");
            wheel.Receive(viewer, "univer-table-wheel:0");
            Assert.True(wheel.Passes(main));
        }

        [Theory]
        [InlineData("univer-table-wheel:2")]
        [InlineData("univer-table-wheel:")]
        [InlineData("univer-table-wheel:1 ")]
        public void OtherValuesChangeNothing(string message)
        {
            var wheel = new PageWheel();
            Assert.True(wheel.Receive(main, message));
            Assert.False(wheel.Passes(main));
        }

        [Fact]
        public void OtherMessagesAreNotThisOne()
        {
            var wheel = new PageWheel();
            Assert.False(wheel.Receive(main, "univer-wake"));
            Assert.False(wheel.Receive(main, null));
        }
    }
}
