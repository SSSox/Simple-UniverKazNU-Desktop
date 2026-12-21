namespace Univer.Desktop.Core
{
    // Ctrl+wheel (a touchpad pinch) zooms the whole app, except while the shown page says the pointer is over a table it
    // zooms itself (tables.js: "univer-table-wheel:1", and ":0" when the pointer leaves). Set on the UI thread, read by
    // the mouse hook on CEF's thread, so the owner is one volatile reference. A navigation or another shown browser ends it.
    internal sealed class PageWheel
    {
        public const string Prefix = "univer-table-wheel:";
        private volatile object owner;
        // Returns whether the message was this one; anything after the prefix but "1" or "0" is ignored.
        public bool Receive(object browser, string message)
        {
            if (message == null || !message.StartsWith(Prefix, System.StringComparison.Ordinal)) return false;
            var value = message.Substring(Prefix.Length);
            if (value == "1" && browser != null) owner = browser;
            else if (value == "0" && ReferenceEquals(owner, browser)) owner = null;
            return true;
        }
        // The page is being replaced (or the app shows something else): whatever it said no longer holds.
        public void Forget(object browser) { if (browser == null || ReferenceEquals(owner, browser)) owner = null; }
        // Whether Ctrl+wheel goes to the page: only to the browser that asked, and only while it is the one shown.
        public bool Passes(object active) { var current = owner; return current != null && ReferenceEquals(current, active); }
    }
}
