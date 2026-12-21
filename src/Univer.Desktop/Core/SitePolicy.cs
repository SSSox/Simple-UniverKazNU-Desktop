using System;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;

namespace Univer.Desktop.Core
{
    // Which addresses belong to Univer and what the app does with them: the exact HTTPS origin, its printed documents,
    // file downloads, language switches, the news shortcut, the Moodle hand-off, logout and safe external links.
    internal static class SitePolicy
    {
        public const string Origin = "https://univer.kaznu.kz";
        public const string Home = Origin + "/";
        public const string LoginAddress = Origin + "/user/login";
        private static readonly Regex PrintPath = Path(@"^/student/(?:iup(?:/\d+)*/?|transcript(?:/\d+)?/?|recbook(?:/\d+)?/?|interactive/syllabus/print/\d+/\d+/?|myschedule/print/\d+/\d+/?)$");
        private static readonly Regex ProtectedPath = Path(@"^/student/umkd/get/\d+/\d+/\d+/\d+/?$");
        private static readonly Regex MaterialsPath = Path(@"^/student/umkd/\d+/\d+/\d+/?$");
        private static readonly Regex GradesPath = Path(@"^/student/attendance/(?:full|show)(?:/\d+)*/?$");
        // The schedule page, a semester tab of it or one week's own address (the export buttons' pages, overview.js schedulePage).
        private static readonly Regex SchedulePath = Path(@"^/student/myschedule(?:/\d{4}/[12](?:/\d{1,2}\.\d{1,2}\.\d{4}/\d{1,2}\.\d{1,2}\.\d{4})?)?/?$");
        private static readonly Regex ExamsPath = Path(@"^/student/(?:myexam|mymidterm)/schedule/?$");
        private static readonly Regex DocumentPath =Path(@"\.(?:pdf|docx?|xlsx?|pptx?|odt|ods|rtf|zip|rar)$");
        private static readonly Regex SingleSignOnPath = Path(@"^/user/loginMoodle/?$");
        private static readonly Regex OnlineTestPath = Path(@"^/student/AuthorizationOnOnlineTestForm/?$");
        public const string OnlineTestHost = "online-test.kaznu.kz";
        private static readonly Regex LanguagePath = new Regex(@"^/lang/change/(ru|kz|en)/?$", RegexOptions.CultureInvariant);
        private static readonly Regex LogoutPath = new Regex(@"^/user/logout/?$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        private static readonly Regex LoginPath = Path(@"^/user/login/?$");
        // user or lang as a whole segment name: anything but a letter, digit, _ or - after it ends the name (/user;x, /user%00,
        // /user. all reach the same page on a lenient server), while /userfiles and /language stay ordinary paths.
        private static readonly Regex AccountPath = Path(@"^/(?:(?:user|lang)(?![a-z0-9_-])|student/attention)");
        private static readonly Regex NewsPath = new Regex(@"^/(?:|my/news/?|my/news/(\d{1,4})/?)$", RegexOptions.CultureInvariant);
        private static readonly Regex ControlCharacter = new Regex(@"[\p{Cc}]", RegexOptions.CultureInvariant);
        private static Regex Path(string pattern) { return new Regex(pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant); }
        public static bool Trusted(string url)
        {
            Uri uri;
            return Uri.TryCreate(url, UriKind.Absolute, out uri) && uri.Scheme == "https" &&
                uri.Host.Equals("univer.kaznu.kz", StringComparison.OrdinalIgnoreCase) &&
                uri.Port == 443 && string.IsNullOrEmpty(uri.UserInfo);
        }
        // A trusted address whose path matches.
        private static bool TrustedPath(string url, Regex path) { return Trusted(url) && path.IsMatch(new Uri(url).AbsolutePath); }
        // A child frame may load Univer's own documents and the site's AI assistant window (its «student» page on the
        // university's own host). Neither gets automation or native privileges: Trusted() still names only Univer, so the
        // assistant frame is styled by assistant.js and nothing else (the blank window of 11 Dec 2026 was this refusal).
        // Legacy's outdated Chromium 109 renders only Univer's own documents, never the assistant frame.
        public static bool ChildFrame(string url)
        {
#if LEGACY_ENGINE
            return Trusted(url);
#else
            return Trusted(url) || AssistantFrame(url);
#endif
        }
        public const string AssistantOrigin = "https://aichatbot.kaznu.kz";
        public static bool AssistantFrame(string url)
        {
            Uri uri;
            return Uri.TryCreate(url, UriKind.Absolute, out uri) && uri.Scheme == "https" &&
                uri.Host.Equals("aichatbot.kaznu.kz", StringComparison.OrdinalIgnoreCase) && uri.Port == 443 && string.IsNullOrEmpty(uri.UserInfo) &&
                (uri.AbsolutePath == "/student" || uri.AbsolutePath == "/student/");
        }
        // An empty document has no origin of its own and is not a navigation to decide: it loads untouched, in any frame.
        public static bool EmptyDocument(string url) { return string.Equals(url, "about:blank", StringComparison.Ordinal); }
        public static bool PrintDocument(string url) { return TrustedPath(url, PrintPath); }
        private static readonly Regex RecordBookPath = Path(@"^/student/recbook(?:/\d+)?/?$");
        public static bool RecordBook(string url) { return TrustedPath(url, RecordBookPath); }
        public static bool ProtectedDownload(string url) { return TrustedPath(url, ProtectedPath); }
        public static bool DocumentDownload(string url) { return TrustedPath(url, DocumentPath); }
        public static string Language(string url)
        {
            if (!Trusted(url)) return null;
            var match = LanguagePath.Match(new Uri(url).AbsolutePath);
            return match.Success ? match.Groups[1].Value : null;
        }
        // The site's own flag link for a language; anything unknown falls back to Russian, the app's default.
        public static string LanguageSwitch(string language)
        {
            return Origin + "/lang/change/" + (language == "kz" || language == "en" ? language : "ru") + "/";
        }
        // "/" and the site's news pager (/my/news/{n}) always pass through /student/attention, which re-posts the
        // read notice and lands on page 1. /news/student/{n} is the observed direct news list.
        public static string NewsShortcut(string url)
        {
            if (!Trusted(url)) return null;
            var uri = new Uri(url);
            if (uri.Query.Length > 0 && uri.AbsolutePath == "/") return null;
            var match = NewsPath.Match(uri.AbsolutePath);
            if (!match.Success) return null;
            int page;
            return match.Groups[1].Success && int.TryParse(match.Groups[1].Value, out page) && page > 1 ? Origin + "/news/student/" + page : Origin + "/news/student";
        }
        // Univer's own hand-off to Moodle; the signed redirect is opened in the user's browser.
        public static bool SingleSignOn(string url) { return TrustedPath(url, SingleSignOnPath); }
        // The student's own click on the Moodle sign-in route arms the hand-off window; a scripted GET or a redirect does not.
        public static bool SingleSignOnClick(string url, string method, bool userGesture, bool isRedirect)
        { return userGesture && !isRedirect && string.Equals(method, "GET", StringComparison.OrdinalIgnoreCase) && SingleSignOn(url); }
        // «Онлайн тест»: the site's route that signs the student in to the test portal with a server redirect.
        public static bool OnlineTest(string url) { return TrustedPath(url, OnlineTestPath); }
        // That portal: HTTPS on port 443 at exactly online-test.kaznu.kz, without a user name.
        public static bool OnlineTestPortal(string url)
        {
            Uri uri;
            return Uri.TryCreate(url, UriKind.Absolute, out uri) && !ControlCharacter.IsMatch(url) && uri.Scheme == "https" &&
                uri.Host.Equals(OnlineTestHost, StringComparison.OrdinalIgnoreCase) && uri.Port == 443 && string.IsNullOrEmpty(uri.UserInfo);
        }
        // Only the server's redirect that answers the student's own «Онлайн тест» click leaves for the portal; a script
        // navigation, a form, a late or a repeated redirect, and the printed-document viewer do not.
        public static bool OnlineTestExit(string url, string method, bool isRedirect, bool armed, bool viewer)
        { return armed && !viewer && isRedirect && string.Equals(method, "GET", StringComparison.OrdinalIgnoreCase) && OnlineTestPortal(url); }
        // The click that arms that redirect: a GET of the route with a user gesture, not a redirect, in the site window.
        public static bool OnlineTestClick(string url, string method, bool userGesture, bool isRedirect, bool viewer)
        { return userGesture && !isRedirect && !viewer && string.Equals(method, "GET", StringComparison.OrdinalIgnoreCase) && OnlineTest(url); }
        // How long the student's «Онлайн тест» click waits for the server's redirect to the portal.
        public static readonly TimeSpan OnlineTestWindow = TimeSpan.FromSeconds(30);
        // The page the site window returns to once the portal opens: the student's own page, not the route itself or an
        // account, login or notice address it passed through.
        public static string OnlineTestReturnPage(string lastGet) { return Trusted(lastGet) && !OnlineTest(lastGet) && !AccountPage(lastGet) ? lastGet : null; }
        // Opened from the student's own page, the route returns there. A second click from the route itself (or from an
        // account page) finds no such page and keeps the one found first, within the window. After an automatic sign-in the
        // route reopens from the page the sign-in landed on, so that page is the one the site window returns to.
        public static string OnlineTestReturnPage(string lastGet, string stored, DateTime storedAt, DateTime now)
        { return OnlineTestReturnPage(lastGet) ?? (stored != null && now - storedAt <= OnlineTestWindow ? stored : null); }
        // The same site page regardless of a trailing slash or the case of its path; the query must match.
        public static bool SamePage(string first, string second)
        {
            if (!Trusted(first) || !Trusted(second)) return false;
            Uri a = new Uri(first), b = new Uri(second);
            return string.Equals(a.AbsolutePath.TrimEnd('/'), b.AbsolutePath.TrimEnd('/'), StringComparison.OrdinalIgnoreCase) && a.Query == b.Query;
        }
        // The site's full-page login form, where a request of an ended session is sent.
        public static bool LoginPage(string url) { return SitePage(url, LoginPath); }
        // A trusted address whose server-read path matches.
        private static bool SitePage(string url, Regex path)
        {
            if (!Trusted(url)) return false;
            var read = Collapsed(url);
            return read != null && path.IsMatch(read);
        }
        // A section page worth reopening after an automatic sign-in: not the start or news route (it passes the read notice
        // again), account, language or notice addresses, files or printed documents.
        public static bool Resumable(string url)
        {
            return Trusted(url) && NewsShortcut(url) == null && !DocumentDownload(url) && !ProtectedDownload(url) && !PrintDocument(url) &&
                new Uri(url).AbsolutePath.Length > 1 && Collapsed(url) != null && !AccountPath.IsMatch(Collapsed(url));
        }
        // Account, language, logout and read-notice addresses: GET requests there change the session or the site's settings.
        // Read as a server that decodes the address would read it (ReadPath): //user/logout, /%75ser/logout and
        // /student/%2e%2e/user/logout are all logout; a path too deeply encoded to read counts as one too.
        public static bool AccountPage(string url)
        {
            if (!Trusted(url)) return false;
            var path = Collapsed(url);
            return path == null || AccountPath.IsMatch(path);
        }
        private static string Collapsed(string url) { return ReadPath(new Uri(url).AbsolutePath); }
        // %XX and IIS-style %uXXXX decoded until nothing changes (null when still encoded after 16 rounds), valid UTF-8
        // percent runs as their characters while invalid bytes stay single characters, full-width ASCII as ASCII,
        // backslashes as slashes; in each segment a ;parameter is dropped and trailing dots and spaces are trimmed first,
        // then "." and ".." (or a segment of two or more dots and spaces) resolve; ASP.NET cookieless segments such as
        // (S(x)) are skipped, repeated slashes join and a trailing slash stays. readPath in the extension's downloads.js
        // does the same.
        internal static string ReadPath(string absolutePath)
        {
            var path = absolutePath;
            for (var i = 0; ; i++)
            {
                var next = DecodeEscapes(path);
                if (next == path) break;
                if (i == 16) return null;
                path = next;
            }
            var wide = path.ToCharArray();
            for (var i = 0; i < wide.Length; i++) if (wide[i] >= '\uFF01' && wide[i] <= '\uFF5E') wide[i] = (char)(wide[i] - 0xFEE0);
            path = new string(wide).Replace('\\', '/');
            var parts = new List<string>();
            foreach (var raw in path.Split('/'))
            {
                var semicolon = raw.IndexOf(';');
                var segment = semicolon < 0 ? raw : raw.Substring(0, semicolon);
                var part = segment.TrimEnd('.', ' ');
                if (part.Length == 0 && segment.Length > 0)
                {
                    var dots = 0;
                    var onlyDotsAndSpaces = true;
                    foreach (var c in segment)
                    {
                        if (c == '.') dots++;
                        else if (c != ' ') { onlyDotsAndSpaces = false; break; }
                    }
                    if (onlyDotsAndSpaces) part = dots >= 2 ? ".." : ".";
                }
                if (part == "..") { if (parts.Count > 0) parts.RemoveAt(parts.Count - 1); continue; }
                if (part.Length > 0 && part != "." && !Cookieless.IsMatch(part)) parts.Add(part);
            }
            return "/" + string.Join("/", parts) + (parts.Count > 0 && path.EndsWith("/", StringComparison.Ordinal) ? "/" : "");
        }
        private static string DecodeEscapes(string text)
        {
            var result = new StringBuilder(text.Length);
            for (var i = 0; i < text.Length;)
            {
                if (text[i] == '%' && i + 5 < text.Length && (text[i + 1] == 'u' || text[i + 1] == 'U') && IsHex(text, i + 2, 4))
                {
                    result.Append((char)Convert.ToInt32(text.Substring(i + 2, 4), 16));
                    i += 6;
                    continue;
                }
                if (text[i] == '%' && i + 2 < text.Length && IsHex(text, i + 1, 2))
                {
                    var bytes = new List<byte>();
                    while (i + 2 < text.Length && text[i] == '%' && IsHex(text, i + 1, 2))
                    {
                        bytes.Add((byte)Convert.ToInt32(text.Substring(i + 1, 2), 16));
                        i += 3;
                    }
                    AppendUtf8(result, bytes);
                    continue;
                }
                result.Append(text[i]);
                i++;
            }
            return result.ToString();
        }
        private static void AppendUtf8(StringBuilder result, List<byte> bytes)
        {
            for (var i = 0; i < bytes.Count;)
            {
                var first = bytes[i];
                if (first < 0x80) { result.Append((char)first); i++; continue; }
                int length, codePoint;
                if (first >= 0xC2 && first <= 0xDF) { length = 2; codePoint = first & 0x1F; }
                else if (first >= 0xE0 && first <= 0xEF) { length = 3; codePoint = first & 0x0F; }
                else if (first >= 0xF0 && first <= 0xF4) { length = 4; codePoint = first & 0x07; }
                else { result.Append((char)first); i++; continue; }
                var valid = i + length <= bytes.Count;
                for (var k = 1; valid && k < length; k++)
                {
                    var next = bytes[i + k];
                    if ((next & 0xC0) != 0x80) { valid = false; break; }
                    codePoint = (codePoint << 6) | (next & 0x3F);
                }
                if (valid && length == 3 && (codePoint < 0x800 || (codePoint >= 0xD800 && codePoint <= 0xDFFF))) valid = false;
                if (valid && length == 4 && (codePoint < 0x10000 || codePoint > 0x10FFFF)) valid = false;
                if (!valid) { result.Append((char)first); i++; continue; }
                if (codePoint <= 0xFFFF) result.Append((char)codePoint);
                else
                {
                    codePoint -= 0x10000;
                    result.Append((char)(0xD800 + (codePoint >> 10)));
                    result.Append((char)(0xDC00 + (codePoint & 0x3FF)));
                }
                i += length;
            }
        }
        private static bool IsHex(string text, int start, int count)
        {
            for (var i = start; i < start + count; i++)
            {
                var c = text[i];
                if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) return false;
            }
            return true;
        }
        private static readonly Regex Cookieless = new Regex(@"^\([A-Za-z]\(.*\)\)$", RegexOptions.CultureInvariant);
        public static bool UserLogout(string url, bool userGesture, bool isRedirect) { return userGesture && !isRedirect && Logout(url); }
        public static bool Logout(string url) { return SitePage(url, LogoutPath); }
        public static bool External(string url)
        {
            Uri uri;
            if (!Uri.TryCreate(url, UriKind.Absolute, out uri) || ControlCharacter.IsMatch(url)) return false;
            return (uri.Scheme == "https" || uri.Scheme == "http") ? string.IsNullOrEmpty(uri.UserInfo) :
                uri.Scheme == "mailto" || uri.Scheme == "tel";
        }
        // A course's materials in UMKD (/student/umkd/{course}/{year}/{term}), where a teacher may leave links to other sites.
        public static bool StudyMaterials(string url) { return TrustedPath(url, MaterialsPath); }
        // The attendance and grades journal («Успеваемость»), the only page the grade summary is made from.
        public static bool Grades(string url) { return TrustedPath(url, GradesPath); }
        public static bool SchedulePage(string url) { return TrustedPath(url, SchedulePath); }
        public static bool ExamPage(string url) { return TrustedPath(url, ExamsPath); }
        // A teacher's link from UMKD: a plain web page on a named host. Mail and phone links, addresses with a user name,
        // bare IP addresses and local names are not study sources.
        public static bool StudyLink(string url)
        {
            Uri uri;
            if (!External(url) || !Uri.TryCreate(url, UriKind.Absolute, out uri) || (uri.Scheme != "https" && uri.Scheme != "http")) return false;
            return uri.HostNameType == UriHostNameType.Dns && uri.Host.IndexOf('.') > 0 && !uri.Host.EndsWith(".", StringComparison.Ordinal) &&
                !uri.Host.Equals("univer.kaznu.kz", StringComparison.OrdinalIgnoreCase);
        }
        // A UMKD material the server sends on to a web page on another site: the teacher left a link there, not a file.
        public static bool MaterialLink(string material, string target) { return ProtectedDownload(material) && !Trusted(target) && StudyLink(target); }
        // A material's external redirect may open only on behalf of the user who requested the download.
        public static bool OpenMaterialLink(string material, string target, bool userGesture) { return userGesture && MaterialLink(material, target); }
        // The host of an outside address as the user should read it, or "".
        public static string Host(string url) { Uri uri; return Uri.TryCreate(url, UriKind.Absolute, out uri) ? uri.Host : ""; }
    }
}
