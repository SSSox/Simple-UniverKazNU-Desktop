using System;
using System.Threading;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public sealed class StallClockTests
    {
        [Fact]
        public void A_download_that_receives_nothing_for_the_limit_is_stopped()
        {
            using (var user = new CancellationTokenSource())
            using (var clock = new StallClock(user.Token, TimeSpan.FromMilliseconds(100)))
                Assert.True(clock.Token.WaitHandle.WaitOne(5000));
        }
        // A Stop on another thread that comes between Renew's check and its re-arm waits for the Renew, so the deadline
        // stays stopped: without the lock it would finish first and the Renew would start the clock again.
        [Fact]
        public void A_stop_that_races_a_renewal_still_holds()
        {
            using (var user = new CancellationTokenSource())
            using (var clock = new StallClock(user.Token, TimeSpan.FromMilliseconds(1000)))
            {
                Thread stopper = null; var stopFinishedFirst = false;
                clock.BeforeArm = () =>
                {
                    clock.BeforeArm = null;
                    stopper = new Thread(clock.Stop); stopper.Start();
                    stopFinishedFirst = stopper.Join(150);
                };
                clock.Renew(); stopper.Join();
                Assert.False(stopFinishedFirst);
                Assert.False(clock.Token.WaitHandle.WaitOne(2500));
            }
        }
        // Once every byte has arrived the file is read back to be named; however long that takes, it is not a stall,
        // and a chunk-style renewal after it does not start the clock again. A cancel still ends it.
        [Fact]
        public void A_stopped_clock_never_runs_out_but_a_cancel_still_ends_it()
        {
            using (var user = new CancellationTokenSource())
            using (var clock = new StallClock(user.Token, TimeSpan.FromMilliseconds(300)))
            {
                clock.Stop(); clock.Renew();
                Assert.False(clock.Token.WaitHandle.WaitOne(1500));
                user.Cancel();
                Assert.True(clock.Token.IsCancellationRequested);
            }
        }
        // The download's naming step: work far longer than the limit, after the last byte, ends with the token intact.
        [Fact]
        public void Work_after_the_last_byte_is_never_a_stall()
        {
            using (var user = new CancellationTokenSource())
            using (var clock = new StallClock(user.Token, TimeSpan.FromMilliseconds(300)))
            {
                var name = clock.AfterLastByteAsync(() => { Thread.Sleep(1200); return "Лекция.xls"; }).Result;
                Assert.Equal("Лекция.xls", name);
                Assert.False(clock.Token.IsCancellationRequested);
            }
        }
        [Fact]
        public void Each_received_chunk_moves_the_deadline()
        {
            using (var user = new CancellationTokenSource())
            using (var clock = new StallClock(user.Token, TimeSpan.FromMilliseconds(1500)))
            {
                for (var i = 0; i < 10; i++) { Thread.Sleep(300); clock.Renew(); }
                Assert.False(clock.Token.IsCancellationRequested);
            }
        }
    }
}
