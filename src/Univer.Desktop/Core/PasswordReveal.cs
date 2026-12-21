namespace Univer.Desktop.Core
{
    // Settings fills the password field with the saved password. Under a PIN that password is sealed, so showing it as
    // text asks for the PIN first, once per Settings window; hiding it again, or a field with nothing saved, asks nothing.
    internal static class PasswordReveal
    {
        public static bool AsksPin(bool pinOn, bool hidden, bool confirmed, string saved)
        {
            return pinOn && hidden && !confirmed && !string.IsNullOrEmpty(saved);
        }
    }
}
