using System;
using System.Diagnostics;
using System.Threading.Tasks;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class ClosingWritesTests
    {
        // At Windows shutdown the closing write is waited for before the window goes (the process may end right after);
        // a normal close does not wait here, and a write that never ends costs the limit, no more.
        [Fact]
        public void AtShutdownTheClosingWriteIsWaitedFor_OnANormalCloseItIsNot()
        {
            var write = Task.Delay(300);
            var clock = Stopwatch.StartNew();
            Assert.False(ClosingWrites.WaitAtShutdown(write, false, TimeSpan.FromSeconds(5)));
            Assert.True(clock.ElapsedMilliseconds < 200, "a normal close waited " + clock.ElapsedMilliseconds + " ms");
            Assert.True(ClosingWrites.WaitAtShutdown(write, true, TimeSpan.FromSeconds(5)));
            Assert.True(write.IsCompleted);
            var never = new TaskCompletionSource<bool>().Task;
            clock.Restart();
            Assert.False(ClosingWrites.WaitAtShutdown(never, true, TimeSpan.FromMilliseconds(300)));
            Assert.InRange(clock.ElapsedMilliseconds, 250, 3000);
            var failed = new TaskCompletionSource<bool>(); failed.SetException(new System.IO.IOException("disk"));
            Assert.True(ClosingWrites.WaitAtShutdown(failed.Task, true, TimeSpan.FromSeconds(1)));
            Assert.False(ClosingWrites.WaitAtShutdown(null, true, TimeSpan.FromSeconds(1)));
        }
    }
}
