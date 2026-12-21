using System;

namespace Univer.Desktop.Core
{
    internal enum SettingsChange { AppearanceOnly, ResumeSignIn, NewCredentials }
    internal static class SettingsDecision
    {
        public static SettingsChange Classify(Credentials current, Credentials next, bool paused)
        {
            if (next == null) return SettingsChange.AppearanceOnly;
            if (current == null || !string.Equals(current.Login, next.Login, StringComparison.Ordinal) ||
                !string.Equals(current.Password, next.Password, StringComparison.Ordinal)) return SettingsChange.NewCredentials;
            return paused ? SettingsChange.ResumeSignIn : SettingsChange.AppearanceOnly;
        }
        // Legacy always opens outside links in the system browser and shows that switch checked and disabled; saving must
        // keep the stored Modern choice instead of writing the fixed on value into the shared preferences file.
        public static bool SavedExternalLinks(bool legacy, bool saved, bool chosen)
        {
            return legacy ? saved : chosen;
        }
    }
}
