using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class SessionTicketTests
    {
        [Fact]
        public void AStepStaysValidOnlyWhileItsPageAndSessionDo()
        {
            var page = new object();
            var ticket = SessionTicket.Take(page, 3);
            Assert.False(ticket.Moved(page, 3, false, false, false));
            Assert.True(ticket.Moved(page, 4, false, false, false));
            Assert.True(ticket.Moved(new object(), 3, false, false, false));
            Assert.True(ticket.Moved(null, 3, false, false, false));
            Assert.True(ticket.Moved(page, 3, true, false, false));
            Assert.True(ticket.Moved(page, 3, false, true, false));
            // A logout or a replaced account begins before its write returns, while the page, epoch and rotation
            // flag are all still the ones the step began with.
            Assert.True(ticket.Moved(page, 3, false, false, true));
        }

        [Fact]
        public void ATicketTakenWithoutAPageIsAlreadyStale()
        {
            Assert.True(SessionTicket.Take(null, 1).Moved(null, 1, false, false, false));
        }
    }
}
