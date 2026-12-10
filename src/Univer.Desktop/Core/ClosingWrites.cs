using System;
using System.Threading.Tasks;

namespace Univer.Desktop.Core
{
    // The preferences write started by closing the window. A normal close leaves it to Program's wait after the message
    // loop; at Windows shutdown the process may end as soon as WM_ENDSESSION returns, so it is waited for while closing.
    internal static class ClosingWrites
    {
        public static readonly TimeSpan ShutdownLimit = TimeSpan.FromSeconds(2);
        // True when the write finished within the limit (a failed write has finished too); false when not waited for.
        public static bool WaitAtShutdown(Task save, bool shutdown, TimeSpan limit)
        {
            if (!shutdown || save == null) return false;
            try { return save.Wait(limit); }
            catch (AggregateException) { return true; }
        }
    }
}
