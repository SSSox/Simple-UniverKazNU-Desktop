namespace Univer.Desktop.Core
{
    // How often a quiet page is asked for its state. A page that is shown, signed in (or left to the user) and waits for
    // nothing tells the app itself when that changes: the paint gate reports a known form, the document script reports the
    // user's presses. So it is asked every second only for a while after a press, and rarely otherwise; a window in the
    // tray or minimized is asked least. Times in milliseconds.
    internal static class ProbePace
    {
        public const int Active = 10000, Shown = 15000, Hidden = 30000;
        public const int FastInterval = 200, SlowInterval = 1000, SettleDelay = 10000;
        // sinceInput: since the user's last press on the page or the window's activation; sinceProbe: since the last tick.
        public static bool Due(bool shown, long sinceInput, long sinceProbe)
        {
            if (shown && sinceInput >= 0 && sinceInput < Active) return true;
            return sinceProbe < 0 || sinceProbe >= (shown ? Shown : Hidden);
        }
        // Whether the shown page (main or document viewer) has finished its initial presentation and waits for no reauth challenge.
        public static bool Settled(bool settledForQa, bool automated, long sincePresentation, bool loading, bool reauthPending)
        {
            return (settledForQa || !automated && sincePresentation > SettleDelay) && !loading && !reauthPending;
        }
        // Keep 200 ms while a shown page is still settling, or while a settled document viewer has recent input so legacy
        // history.back()/go() closes it without delay; otherwise slow the timer to 1 s.
        public static int Interval(bool shown, bool settled, bool viewer, bool recentInput)
        {
            return shown && (!settled || viewer && recentInput) ? FastInterval : SlowInterval;
        }
    }
}
