using System;
using System.Drawing;
using System.Windows.Forms;
using CefSharp;
using CefSharp.WinForms;

namespace Univer.Desktop.UI
{
    // Another site shown inside the app: a bar with its history buttons, the site's host (with a lock for https) and the page
    // title, "Open in browser" and the way back to Univer, over the page itself. It covers the site's toolbar and page; the
    // sidebar stays. A page that did not open leaves a card in its place with what happened and both ways on.
    internal sealed class WebPanel : Panel
    {
        private readonly Panel bar = new SmoothPanel();
        private readonly ModernButton back = new ModernButton(), forward = new ModernButton(), reload = new ModernButton(), outside = new ModernButton(), close = new ModernButton();
        private readonly Label host = new RollLabel(), title = new RollLabel();
        private readonly Panel fault = new SmoothPanel { Visible = false };
        private readonly Label faultTitle = new Label(), faultHint = new Label();
        private readonly ModernButton again = new ModernButton { Look = ButtonLook.Primary, Icon = UiIcon.Reload }, leave = new ModernButton { Look = ButtonLook.Outline };
        private string asked = "";
        private readonly ToolTip tips;
        private readonly Func<int, int> sz;
        // While a page the app opened is on its way, a column of placeholder lines stands in for the page it replaces (or
        // a blank one). It goes a moment after the new page has started to paint, when it has loaded, or when it failed.
        private readonly LoadingView cover = new LoadingView { Dock = DockStyle.None, Visible = false };
        private readonly Timer uncover = new Timer { Interval = 700 };
        private bool covered;
        private string language = "ru", pageTitle = "", state = "";
        public ChromiumWebBrowser Browser { get; private set; }
        public event Action CloseRequested;
        public event Action<string> OutsideRequested;
        public int BarHeight { get { return bar.Height; } }
        public string StateKey { get { return state; } }
        public string Address { get { return Browser != null && !Browser.IsDisposed ? Browser.Address ?? "" : ""; } }
        public WebPanel(Func<int, int> sz, ToolTip tips)
        {
            this.sz = sz; this.tips = tips;
            Dock = DockStyle.Fill; BackColor = Theme.Background; Visible = false;
            bar.Dock = DockStyle.Top; bar.BackColor = Theme.Surface; bar.Paint += (s, e) => PaintBar(e.Graphics); bar.Resize += (s, e) => Arrange();
            foreach (var button in new[] { back, forward, reload }) { button.Compact = true; bar.Controls.Add(button); }
            close.Font = Theme.Font(Theme.Body); bar.Controls.Add(close);
            back.Icon = UiIcon.Back; forward.Icon = UiIcon.Forward; reload.Icon = UiIcon.Reload; close.Icon = UiIcon.Close;
            outside.Look = ButtonLook.Outline; outside.Icon = UiIcon.External; outside.Font = Theme.Font(Theme.Body); bar.Controls.Add(outside);
            host.Font = Theme.Display(Theme.Body); host.AutoEllipsis = true; host.UseMnemonic = false;
            title.Font = Theme.Font(Theme.Meta); title.ForeColor = Theme.Muted; title.AutoEllipsis = true; title.UseMnemonic = false;
            bar.Controls.Add(host); bar.Controls.Add(title);
            foreach (var words in new[] { faultTitle, faultHint }) { words.TextAlign = ContentAlignment.TopCenter; words.UseMnemonic = false; fault.Controls.Add(words); }
            faultTitle.Font = Theme.Display(14f); faultHint.Font = Theme.Font(Theme.Body);
            foreach (var button in new[] { again, leave }) { button.Font = Theme.Font(Theme.Body); fault.Controls.Add(button); }
            fault.Paint += (s, e) => PaintFault(e.Graphics); again.Click += (s, e) => { if (Reload()) { ShowCover(); Browser.Focus(); } }; leave.Click += (s, e) => CloseRequested?.Invoke();
            Controls.Add(bar); Controls.Add(cover); Controls.Add(fault);
            uncover.Tick += (s, e) => Uncover(); Resize += (s, e) => { PlaceCover(); ArrangeFault(); };
            back.Click += (s, e) => GoBack(); forward.Click += (s, e) => { if (Browser?.CanGoForward == true) Browser.Forward(); };
            reload.Click += (s, e) => Reload(); close.Click += (s, e) => CloseRequested?.Invoke();
            outside.Click += (s, e) => OutsideRequested?.Invoke(Address);
        }
        public void Attach(ChromiumWebBrowser browser)
        {
            Browser = browser; Controls.Add(browser); browser.BringToFront();
            pageTitle = ""; state = "webLoading"; Render();
        }
        public void Detach() { Browser = null; pageTitle = ""; state = ""; asked = ""; Uncover(); Render(); }
        public void SetZoom(float zoom) { UiZoom.ApplyFonts(bar, zoom); UiZoom.ApplyFonts(fault, zoom); Render(); }
        // url: the page asked for. A first page that failed can leave the browser without an address to load again.
        public void Cover(float zoom, string url)
        {
            asked = url;
            uncover.Stop();
            cover.SetLanguage(language); cover.Zoom = zoom; cover.SetRoute("web");
            ShowCover();
        }
        private void ShowCover() { covered = true; PlaceCover(); cover.Visible = true; cover.BringToFront(); }
        // The main frame has committed: the new page paints from now on.
        public void Committed() { if (covered) { uncover.Stop(); uncover.Start(); } }
        private void Uncover() { uncover.Stop(); covered = false; cover.Visible = false; }
        private void PlaceCover() { cover.SetBounds(0, bar.Height, ClientSize.Width, Math.Max(0, ClientSize.Height - bar.Height)); }
        protected override void Dispose(bool disposing) { if (disposing) uncover.Dispose(); base.Dispose(disposing); }
        // Back from the first page leaves the window, as on a phone.
        public void GoBack() { if (Browser?.CanGoBack == true) Browser.Back(); else CloseRequested?.Invoke(); }
        public bool Reload()
        {
            if (Browser == null || !Browser.IsBrowserInitialized) return false;
            if (!string.IsNullOrEmpty(Browser.Address) && Browser.Address != "about:blank") Browser.Reload();
            else if (asked.Length > 0) Browser.Load(asked);
            else return false;
            return true;
        }
        private bool Broken { get { return state == "webFailed" || state == "webInsecure"; } }
        public void Loading(bool busy) { if (busy) state = "webLoading"; else { if (state == "webLoading") state = ""; Uncover(); } Render(); }
        public void Failed(bool certificate) { state = certificate ? "webInsecure" : "webFailed"; Uncover(); Render(); }
        public void Titled(string value) { pageTitle = value ?? ""; Render(); }
        public void Moved() { Render(); }
        public void SetLanguage(string value) { language = value; Render(); }
        private string Host { get { Uri uri; return Uri.TryCreate(Address, UriKind.Absolute, out uri) && (uri.Scheme == "https" || uri.Scheme == "http") ? uri.Host : ""; } }
        private bool Secure { get { return Address.StartsWith("https://", StringComparison.OrdinalIgnoreCase); } }
        private void Render()
        {
            host.Text = Host;
            // The page's own title is the site's words; a state of the window says what the app knows. What failed is said by
            // the card under the bar, not twice.
            title.Text = Broken ? "" : state.Length > 0 ? Strings.Get(state, language) : !Secure && Host.Length > 0 ? Strings.Get("webPlain", language) : pageTitle;
            title.ForeColor = !Secure && Host.Length > 0 ? Theme.Danger : Theme.Muted;
            if (Broken)
            {
                fault.BackColor = Theme.Background; faultTitle.ForeColor = Theme.Ink; faultHint.ForeColor = Theme.Muted;
                faultTitle.Text = Strings.Get(state, language); faultHint.Text = Strings.Get(state + "Hint", language);
                again.Text = Strings.Get("retry", language); leave.Text = Strings.Get("webReturn", language); ArrangeFault();
            }
            if (fault.Visible != Broken) { fault.Visible = Broken; if (Broken) { fault.BringToFront(); MotionSurface.Reveal(fault); } }
            forward.Enabled = Browser?.CanGoForward == true;
            Label(back, Browser?.CanGoBack == true ? "back" : "webClose"); Label(forward, "forward"); Label(reload, "refresh"); close.Text = Strings.Get("webReturn", language); Label(close, "webClose");
            outside.Text = Strings.Get("webOutside", language); outside.AccessibleName = outside.Text; tips.SetToolTip(outside, Strings.Get("webOutsideHint", language));
            host.AccessibleName = Strings.Get(Secure ? "webSecure" : "webPlain", language) + " " + Host;
            Arrange(); bar.Invalidate();
        }
        private void Label(ModernButton button, string key) { button.AccessibleName = Strings.Get(key, language); tips.SetToolTip(button, button.AccessibleName); }
        private void Arrange()
        {
            bar.Height = sz(44); var top = sz(8); var x = sz(12);
            back.SetBounds(x, top, sz(28), sz(28)); x += sz(32);
            forward.SetBounds(x, top, sz(28), sz(28)); x += sz(32);
            reload.SetBounds(x, top, sz(28), sz(28)); x += sz(28) + sz(16);
            Func<ModernButton, int> wide = button => Math.Max(sz(96), TextRenderer.MeasureText(button.Text ?? "", button.Font).Width + sz(44));
            var outsideWidth = wide(outside); var closeWidth = wide(close);
            // The way back is named while there is room for its words; narrow windows keep the actions and let the host and title shorten.
            close.Compact = bar.Width - sz(12) - closeWidth - sz(8) - outsideWidth - x <= sz(240); if (close.Compact) closeWidth = sz(28);
            close.SetBounds(bar.Width - sz(12) - closeWidth, top, closeWidth, sz(28));
            outside.SetBounds(close.Left - sz(8) - outsideWidth, top, outsideWidth, sz(28));
            outside.Visible = outside.Left - x > sz(140);
            var words = (outside.Visible ? outside.Left : close.Left) - sz(16) - (x + sz(24));
            title.Visible = title.Text.Length > 0;
            host.SetBounds(x + sz(24), title.Visible ? sz(4) : sz(12), Math.Max(sz(40), words), sz(20));
            title.SetBounds(x + sz(24), sz(23), host.Width, sz(17));
            PlaceCover();
        }
        private void ArrangeFault()
        {
            fault.SetBounds(0, bar.Height, ClientSize.Width, Math.Max(0, ClientSize.Height - bar.Height));
            if (!Broken) return;
            var width = Math.Min(sz(420), Math.Max(sz(160), fault.Width - sz(48))); var left = (fault.Width - width) / 2;
            Func<Label, int> tall = words => TextRenderer.MeasureText(words.Text, words.Font, new Size(width, int.MaxValue), TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix).Height + sz(2);
            int titleHeight = tall(faultTitle), hintHeight = tall(faultHint);
            var y = Math.Max(sz(16), (fault.Height - sz(56 + 16 + 8 + 20 + 36) - titleHeight - hintHeight) * 2 / 5) + sz(56 + 16);
            faultTitle.SetBounds(left, y, width, titleHeight); y += titleHeight + sz(8);
            faultHint.SetBounds(left, y, width, hintHeight); y += hintHeight + sz(20);
            int retryWidth = TextRenderer.MeasureText(again.Text, again.Font).Width + sz(56), leaveWidth = TextRenderer.MeasureText(leave.Text, leave.Font).Width + sz(36);
            var x = (fault.Width - retryWidth - sz(8) - leaveWidth) / 2;
            again.SetBounds(x, y, retryWidth, sz(36)); leave.SetBounds(x + retryWidth + sz(8), y, leaveWidth, sz(36));
            fault.Invalidate();
        }
        private void PaintFault(Graphics g)
        {
            g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            var disc = new RectangleF((fault.Width - sz(56)) / 2f, faultTitle.Top - sz(56 + 16), sz(56), sz(56));
            using (var fill = new SolidBrush(Theme.Current.DangerSoft)) g.FillEllipse(fill, disc);
            Icons.Draw(g, UiIcon.Warning, new RectangleF(disc.X + sz(16), disc.Y + sz(16), sz(24), sz(24)), Theme.Danger);
        }
        private void PaintBar(Graphics g)
        {
            using (var pen = new Pen(Theme.Current.Line)) g.DrawLine(pen, 0, bar.Height - 1, bar.Width, bar.Height - 1);
            if (Host.Length == 0) return;
            g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            var icon = new RectangleF(host.Left - sz(22), (bar.Height - sz(16)) / 2f, sz(16), sz(16));
            var safe = Secure && !Broken; Icons.Draw(g, safe ? UiIcon.Lock : UiIcon.Warning, icon, safe ? Theme.Success : Theme.Danger);
        }
    }
}
