using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class ProbePaceTests
    {
        [Theory]
        // A press within the last ten seconds: the shown page is asked on every tick.
        [InlineData(true, 0, 1000, true)]
        [InlineData(true, 9999, 1000, true)]
        // Long after the last press a shown page is asked every fifteen seconds.
        [InlineData(true, 10000, 1000, false)]
        [InlineData(true, 60000, 14999, false)]
        [InlineData(true, 60000, 15000, true)]
        // A window in the tray or minimized is asked every thirty seconds, whatever was pressed before it was hidden.
        [InlineData(false, 0, 1000, false)]
        [InlineData(false, 60000, 15000, false)]
        [InlineData(false, 60000, 29999, false)]
        [InlineData(false, 60000, 30000, true)]
        public void A_quiet_page_is_asked_often_only_after_a_press(bool shown, long sinceInput, long sinceProbe, bool due)
        {
            Assert.Equal(due, ProbePace.Due(shown, sinceInput, sinceProbe));
        }

        [Fact]
        public void A_clock_that_went_back_asks_now_and_does_not_count_as_a_press()
        {
            Assert.True(ProbePace.Due(true, 60000, -1));
            Assert.False(ProbePace.Due(true, -1, 1000));
        }

        [Theory]
        // Normal page or viewer settles once presentationBegan is older than SettleDelay, unless loading or reauthenticating.
        [InlineData(false, false, 0, false, false, false)]
        [InlineData(false, false, 10000, false, false, false)]
        [InlineData(false, false, 10001, false, false, true)]
        [InlineData(false, false, 60000, true, false, false)]
        [InlineData(false, false, 60000, false, true, false)]
        // Automated runs stay unsettled unless settledForQa is raised, and even then loading or reauth keeps them unsettled.
        [InlineData(false, true, 60000, false, false, false)]
        [InlineData(true, true, 0, false, false, true)]
        [InlineData(true, true, 60000, true, false, false)]
        [InlineData(true, true, 60000, false, true, false)]
        public void Settled_waits_for_presentation_to_finish_and_keeps_automated_runs_fast(
            bool settledForQa, bool automated, long sincePresentation, bool loading, bool reauthPending, bool expected)
        {
            Assert.Equal(expected, ProbePace.Settled(settledForQa, automated, sincePresentation, loading, reauthPending));
        }

        [Theory]
        // Unsettled visible pages (site or viewer) poll fast; hidden windows always slow to 1 s.
        [InlineData(true, false, false, false, ProbePace.FastInterval)]
        [InlineData(true, false, true, false, ProbePace.FastInterval)]
        [InlineData(false, false, true, true, ProbePace.SlowInterval)]
        [InlineData(false, true, true, true, ProbePace.SlowInterval)]
        // Settled main pages stay at 1 s even after input; settled viewers slow to 1 s while reading and wake to 200 ms on input.
        [InlineData(true, true, false, false, ProbePace.SlowInterval)]
        [InlineData(true, true, false, true, ProbePace.SlowInterval)]
        [InlineData(true, true, true, false, ProbePace.SlowInterval)]
        [InlineData(true, true, true, true, ProbePace.FastInterval)]
        public void Polling_interval_slows_settled_viewer_except_during_recent_input(
            bool shown, bool settled, bool viewer, bool recentInput, int expected)
        {
            Assert.Equal(expected, ProbePace.Interval(shown, settled, viewer, recentInput));
        }
    }
}
