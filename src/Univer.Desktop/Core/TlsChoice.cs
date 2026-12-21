using System;
using System.Net;

namespace Univer.Desktop.Core
{
    // TLS for the app's own HTTPS (sign-in session reads, downloads, updates); Chromium chooses its own. TLS 1.2 always,
    // TLS 1.3 only where the Windows TLS client supports it (Windows 11, build 22000 and later): asking an older Schannel
    // for TLS 1.3 fails the handshake instead of falling back.
    internal static class TlsChoice
    {
        // SecurityProtocolType.Tls13 is not named in .NET Framework 4.6.2; its value is fixed by Windows (SP_PROT_TLS1_3).
        internal const SecurityProtocolType Tls13 = (SecurityProtocolType)12288;
        public static SecurityProtocolType For(Version windows)
        {
            if (windows != null && windows.Major >= 10 && windows.Build >= 22000) return SecurityProtocolType.Tls12 | Tls13;
            return SecurityProtocolType.Tls12;
        }
        // The runtime refuses a protocol it does not know (an older .NET Framework); TLS 1.2 then stays.
        public static void Apply(Version windows)
        {
            try { ServicePointManager.SecurityProtocol = For(windows); }
            catch (NotSupportedException) { ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12; }
            catch (ArgumentException) { ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12; }
        }
    }
}
