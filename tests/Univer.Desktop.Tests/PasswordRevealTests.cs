using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class PasswordRevealTests
    {
        [Fact]
        public void SavedPasswordUnderAPin_AsksForThePinBeforeItIsShown()
        {
            Assert.True(PasswordReveal.AsksPin(pinOn: true, hidden: true, confirmed: false, saved: "secret"));
        }

        [Theory]
        [InlineData(false, true, false, "secret")] // no PIN: the password is only DPAPI-protected, nothing to ask
        [InlineData(true, false, false, "secret")] // hiding it again
        [InlineData(true, true, true, "secret")]   // the PIN was already given in this window
        [InlineData(true, true, false, "")]        // nothing saved: the field holds only what the student typed
        [InlineData(true, true, false, null)]
        public void OtherCases_AskNothing(bool pinOn, bool hidden, bool confirmed, string saved)
        {
            Assert.False(PasswordReveal.AsksPin(pinOn, hidden, confirmed, saved));
        }
    }
}
