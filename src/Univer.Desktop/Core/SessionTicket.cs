namespace Univer.Desktop.Core
{
    // Ties an awaited step to the page it began on. A rotation, a close, a new session, the end of the session (a logout
    // or a replaced account, before its first write returns) or another browser makes the ticket stale, and the step's
    // result must not reach the UI or the session after that.
    internal struct SessionTicket
    {
        private readonly object page;
        private readonly int epoch;
        private SessionTicket(object page, int epoch) { this.page = page; this.epoch = epoch; }

        internal static SessionTicket Take(object page, int epoch) { return new SessionTicket(page, epoch); }

        internal bool Moved(object current, int currentEpoch, bool closing, bool rotating, bool ending)
        {
            return closing || rotating || ending || page == null || epoch != currentEpoch || !ReferenceEquals(page, current);
        }
    }
}
