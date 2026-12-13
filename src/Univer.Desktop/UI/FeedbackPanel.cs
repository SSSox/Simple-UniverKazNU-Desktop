using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;
using Univer.Desktop.Core;

namespace Univer.Desktop.UI
{
    internal sealed class FeedbackPanel : Panel
    {
        private readonly Label title = new Label(), body = new Label();
        private readonly FlowLayoutPanel actions = new FlowLayoutPanel();
        public ModernButton Primary { get; } = new ModernButton { Look = ButtonLook.Primary, Width = 148, Height = 28 };
        public ModernButton Secondary { get; } = new ModernButton { Look = ButtonLook.Outline, Width = 130, Height = 28 };
        // «Открыть офлайн» beside a problem's own buttons while the site fails or waits and a copy is kept.
        public ModernButton Offline { get; } = new ModernButton { Look = ButtonLook.Outline, Width = 140, Height = 28, Visible = false };
        public ModernButton Dismiss { get; } = new ModernButton { Icon = UiIcon.Close, Compact = true, Width = 28, Height = 28 };
        private MessageTone tone;
        private string renderedKey;
        private MotionPopup exitVisual;
        private float zoom = 1;
        private float Unit { get { return Theme.DpiScale * zoom; } }
        public void SetZoom(float value) { zoom = value; UiZoom.ApplyFonts(this, value); Arrange(); Invalidate(); }
        public FeedbackPanel()
        {
            DoubleBuffered = true; Dock = DockStyle.Top; Padding = new Padding(16, 12, 16, 12); AccessibleRole = AccessibleRole.Alert;
            title.Font = Theme.Strong(Theme.Body); title.ForeColor = Theme.Ink; body.Font = Theme.Font(Theme.Meta); body.ForeColor = Theme.Ink;
            title.AutoSize = false; body.AutoSize = false; actions.WrapContents = true; actions.BackColor = Color.Transparent;
            actions.Controls.Add(Primary); actions.Controls.Add(Secondary); actions.Controls.Add(Offline); Controls.Add(title); Controls.Add(body); Controls.Add(actions); Controls.Add(Dismiss);
            Resize += (s, e) => Arrange();
        }
        public void Render(UiMessage message, string heading, string text, string action, string secondary, string dismiss, string offline = "")
        {
            var changed = message != null && (!Visible || renderedKey != message.Key);
            if (changed) exitVisual?.Dispose();
            if (message == null)
            {
                MotionSurface.Stop(this);
                if (Visible && Motion.Enabled && !Motion.KeyboardInput)
                { exitVisual?.Dispose(); exitVisual = MotionPopup.Play(MotionPopup.Capture(this), RectangleToScreen(ClientRectangle), 260); }
            }
            Visible = message != null;
            renderedKey = message?.Key;
            if (message == null) return;
            tone = message.Tone; title.Text = heading; body.Text = text;
            BackColor = tone == MessageTone.Error ? Theme.Current.ErrorFill : tone == MessageTone.Warning ? Theme.Current.WarningFill : tone == MessageTone.Success ? Theme.Current.SuccessFill : Theme.Current.InfoFill;
            title.BackColor = body.BackColor = actions.BackColor = BackColor; Primary.Text = action; Primary.AccessibleName = action; Primary.Visible = message.Action != MessageAction.None;
            Secondary.Text = secondary; Secondary.AccessibleName = secondary; Secondary.Visible = secondary.Length > 0;
            Offline.Text = offline; Offline.AccessibleName = offline; Offline.Visible = offline.Length > 0;
            Dismiss.Visible = message.CanDismiss; Dismiss.AccessibleName = dismiss; Dismiss.BackColor = BackColor; SizeButtons(); Arrange(); Invalidate();
            if (changed) MotionSurface.Reveal(this);
            // The banner does not take focus, so a new problem or result is announced to screen readers as an alert.
            if (changed) { AccessibleName = heading + ". " + text; AccessibilityNotifyClients(AccessibleEvents.SystemAlert, -1); }
        }
        // Each button as wide as its words at the current DPI and zoom; set on every render, also while the window is hidden.
        private void SizeButtons()
        {
            Func<int, int> px = value => (int)Math.Round(value * Unit);
            foreach (var button in new[] { Primary, Secondary, Offline })
                button.Width = Math.Max(px(button == Primary ? 148 : button == Secondary ? 130 : 140), TextRenderer.MeasureText(button.Text, button.Font).Width + px(28));
        }
        private void Arrange()
        {
            if (!Visible || Width < 100) return;
            Func<int, int> px = value => (int)Math.Round(value * Unit);
            var available = Math.Max(px(100), Width - px(90));
            title.Bounds = new Rectangle(px(44), px(12), available, px(24));
            var bodyHeight = TextRenderer.MeasureText(body.Text, body.Font, new Size(available, int.MaxValue), TextFormatFlags.WordBreak).Height + 4;
            body.Bounds = new Rectangle(px(44), px(36), available, bodyHeight);
            Primary.Height = Secondary.Height = Offline.Height = px(28);
            // Three buttons do not fit a narrow window, a larger zoom or the longer Kazakh and English words: the last
            // goes on to a second row instead of being cut off.
            SizeButtons();
            var widths = new List<int>();
            foreach (var button in new[] { Primary, Secondary, Offline }) if (button.Visible) widths.Add(button.Width + button.Margin.Horizontal);
            var rows = FlowRows.Count(widths, available);
            var actionsHeight = rows == 0 ? 0 : px(40) + (rows - 1) * (px(28) + Primary.Margin.Vertical);
            actions.Bounds = new Rectangle(px(44), px(44) + bodyHeight, available, actionsHeight);
            Dismiss.Bounds = new Rectangle(Width - px(40), px(8), px(32), px(32));
            Height = px(52) + bodyHeight + actionsHeight;
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e); e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            var scale = Unit;
            var accent = tone == MessageTone.Error ? Theme.Danger : tone == MessageTone.Warning ? Theme.Current.Warning : tone == MessageTone.Success ? Theme.Success : Theme.AccentInk;
            using (var line = new Pen(Theme.Border)) e.Graphics.DrawLine(line, 0, Height - 1, Width, Height - 1);
            Icons.Draw(e.Graphics, tone == MessageTone.Error || tone == MessageTone.Warning ? UiIcon.Warning : tone == MessageTone.Success ? UiIcon.Check : UiIcon.Info,
                new RectangleF(16 * scale, 15 * scale, 18 * scale, 18 * scale), accent);
        }
        protected override void Dispose(bool disposing)
        { if (disposing) exitVisual?.Dispose(); base.Dispose(disposing); }
    }
}
