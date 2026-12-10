using System;
using System.Threading;
using System.Threading.Tasks;

namespace Univer.Desktop.Core
{
    // A download's stall deadline: its token is cancelled when the user cancels or when no data came for the limit.
    // Every received chunk renews it; once every byte has arrived it is stopped, so reading the file back (naming a
    // large Office file looks through all of it) is never taken for a stalled download, while a cancel still stops it.
    internal sealed class StallClock : IDisposable
    {
        private readonly CancellationTokenSource source;
        private readonly TimeSpan limit;
        private readonly object gate = new object();
        private bool stopped;
        public StallClock(CancellationToken user, TimeSpan limit)
        {
            this.limit = limit;
            source = CancellationTokenSource.CreateLinkedTokenSource(user);
            source.CancelAfter(limit);
        }
        public CancellationToken Token { get { return source.Token; } }
        // One lock: a Renew on another thread can never re-arm the deadline after Stop.
        public void Renew()
        {
            lock (gate)
            {
                if (stopped) return;
                if (BeforeArm != null) BeforeArm();
                source.CancelAfter(limit);
            }
        }
        // Tests stop the clock from another thread here, between Renew's check and its re-arm.
        internal Action BeforeArm;
        public void Stop() { lock (gate) { stopped = true; source.CancelAfter(Timeout.InfiniteTimeSpan); } }
        // Work on the finished file (naming it reads it back) runs off the UI thread with the clock stopped first, so
        // however long it takes it is not a stall.
        public Task<T> AfterLastByteAsync<T>(Func<T> work) { Stop(); return Task.Run(work); }
        public void Dispose() { source.Dispose(); }
    }
}
