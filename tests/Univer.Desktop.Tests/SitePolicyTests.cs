using System;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class SitePolicyTests
    {
        [Theory]
        [InlineData("https://univer.kaznu.kz/", true)]
        [InlineData("https://univer.kaznu.kz:443/student/transcript", true)]
        [InlineData("http://univer.kaznu.kz/", false)]
        [InlineData("https://univer.kaznu.kz.evil.test/", false)]
        [InlineData("https://user@univer.kaznu.kz/", false)]
        [InlineData("https://univer.kaznu.kz:444/", false)]
        [InlineData("https://evil.test/?site=univer.kaznu.kz", false)]
        [InlineData("javascript:alert(1)", false)]
        [InlineData("file:///c:/test", false)]
        [InlineData(null, false)]
        public void Trusted_ExactOrigin_RejectsLookalikes(string url, bool expected) { Assert.Equal(expected, SitePolicy.Trusted(url)); }

        // Downloads and the background grade check refuse these steps before asking, even when a redirect leads there.
        [Theory]
        [InlineData("https://univer.kaznu.kz/user/logout", true)]
        [InlineData("https://univer.kaznu.kz/user/login?return=/x", true)]
        [InlineData("https://univer.kaznu.kz/user/setagree", true)]
        [InlineData("https://univer.kaznu.kz/lang/change/en/", true)]
        [InlineData("https://univer.kaznu.kz/student/attentionStudents/12/", true)]
        [InlineData("https://univer.kaznu.kz/student/attestation/", false)]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", false)]
        [InlineData("https://univer.kaznu.kz/user", true)]
        [InlineData("https://univer.kaznu.kz/user%2Flogout", true)]
        [InlineData("https://univer.kaznu.kz/user;x/logout", true)]
        [InlineData("https://univer.kaznu.kz/userfiles/lecture.pdf", false)]
        [InlineData("https://univer.kaznu.kz/language/guide.pdf", false)]
        [InlineData("https://univer.kaznu.kz//user/logout", true)]
        [InlineData("https://univer.kaznu.kz/student//attentionStudents/12/", true)]
        [InlineData("https://univer.kaznu.kz//lang//change/en/", true)]
        [InlineData("https://univer.kaznu.kz//userfiles/lecture.pdf", false)]
        [InlineData("https://univer.kaznu.kz/%75ser/logout", true)]
        [InlineData("https://univer.kaznu.kz/%2Fuser/logout", true)]
        [InlineData("https://univer.kaznu.kz/%5cuser/logout", true)]
        [InlineData("https://univer.kaznu.kz/student/%2e%2e/user/logout", true)]
        [InlineData("https://univer.kaznu.kz/student/..;/user/logout", true)]
        [InlineData("https://univer.kaznu.kz/student/..%20/user/logout", true)]
        [InlineData("https://univer.kaznu.kz/student/..../user/logout", true)]
        [InlineData("https://univer.kaznu.kz/student/.%2e/user/logout", true)]
        [InlineData("https://univer.kaznu.kz/student/%EF%BC%8E%EF%BC%8E/user/logout", true)]
        [InlineData("https://univer.kaznu.kz/%2e/lang/change/en/", true)]
        [InlineData("https://univer.kaznu.kz/%2575ser/logout", true)]
        [InlineData("https://univer.kaznu.kz/student/%61ttentionStudents/12/", true)]
        [InlineData("https://univer.kaznu.kz/userfiles/a%20b.pdf", false)]
        [InlineData("https://univer.kaznu.kz/%u0075ser/logout", true)]
        [InlineData("https://univer.kaznu.kz/user%00/logout", true)]
        [InlineData("https://univer.kaznu.kz/user%20", true)]
        [InlineData("https://univer.kaznu.kz/user./logout", true)]
        [InlineData("https://univer.kaznu.kz/%25252575ser/logout", true)]
        [InlineData("https://univer.kaznu.kz/lang-guide.pdf", false)]
        [InlineData("https://univer.kaznu.kz/user_guide/a.pdf", false)]
        [InlineData("https://univer.kaznu.kz/(S(abc123))/user/logout", true)]
        [InlineData("https://univer.kaznu.kz/(X(1))/lang/change/en/", true)]
        [InlineData("https://univer.kaznu.kz/student./attentionStudents/1", true)]
        [InlineData("https://univer.kaznu.kz/student;x/attentionStudents/1", true)]
        [InlineData("https://univer.kaznu.kz/student%20/attentionStudents/1", true)]
        [InlineData("https://univer.kaznu.kz/lang;x/change/en/", true)]
        [InlineData("https://univer.kaznu.kz/%uff55ser/logout", true)]
        [InlineData("https://univer.kaznu.kz/%252525252525252525252525252525252575ser/logout", true)]
        [InlineData("https://univer.kaznu.kz/userfiles/%D0%9B%D0%B5%D0%BA%D1%86%D0%B8%D1%8F.pdf", false)]
        [InlineData("https://univer.kaznu.kz/userfiles/report%20v2..pdf", false)]
        [InlineData("https://univer.kaznu.kz/student/umkd/%2e%2e/attestation/", false)]
        public void AccountPage_SessionChangingSteps(string url, bool expected) { Assert.Equal(expected, SitePolicy.AccountPage(url)); }
        [Theory]
        [InlineData("https://univer.kaznu.kz/student/myschedule/", true)]
        [InlineData("https://univer.kaznu.kz/student/attendance/full/", true)]
        [InlineData("https://univer.kaznu.kz/news/student/2", true)]
        [InlineData("https://univer.kaznu.kz/", false)]
        [InlineData("https://univer.kaznu.kz/my/news/3", false)]
        [InlineData("https://univer.kaznu.kz/user/login", false)]
        [InlineData("https://univer.kaznu.kz/user/logout", false)]
        [InlineData("https://univer.kaznu.kz/lang/change/kz/", false)]
        [InlineData("https://univer.kaznu.kz/student/attentionStudents/1", false)]
        [InlineData("https://univer.kaznu.kz/student/attention/", false)]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", false)]
        [InlineData("https://univer.kaznu.kz/files/plan.pdf", false)]
        [InlineData("https://univer.kaznu.kz/student/transcript/", false)]
        [InlineData("https://evil.test/student/myschedule/", false)]
        [InlineData(null, false)]
        public void Resumable_OnlySectionPagesReopenAfterAutomaticSignIn(string url, bool expected) { Assert.Equal(expected, SitePolicy.Resumable(url)); }
        [Theory]
        [InlineData("https://univer.kaznu.kz/user/login", true)]
        [InlineData("https://univer.kaznu.kz/user/login/", true)]
        [InlineData("https://univer.kaznu.kz/user/loginMoodle", false)]
        [InlineData("https://univer.kaznu.kz.evil.test/user/login", false)]
        [InlineData("https://univer.kaznu.kz//user/login", true)]
        [InlineData("https://univer.kaznu.kz/%75ser/login", true)]
        [InlineData("https://univer.kaznu.kz/user/login;x", true)]
        [InlineData("https://univer.kaznu.kz/user/LOGIN", true)]
        [InlineData("https://univer.kaznu.kz/student/..;/user/login", true)]
        public void LoginPage_OnlyTheSitesOwnForm(string url, bool expected) { Assert.Equal(expected, SitePolicy.LoginPage(url)); }
        [Theory]
        [InlineData("https://univer.kaznu.kz/user/logout", true, false, true)]
        [InlineData("https://univer.kaznu.kz/user/logout/", true, false, true)]
        [InlineData("https://univer.kaznu.kz/user/logout", true, true, false)]
        [InlineData("https://univer.kaznu.kz/user/logout", false, false, false)]
        [InlineData("https://univer.kaznu.kz/user/login", true, false, false)]
        [InlineData("https://evil.test/user/logout", true, false, false)]
        [InlineData("https://univer.kaznu.kz//user/logout", true, false, true)]
        [InlineData("https://univer.kaznu.kz/%75ser/logout", true, false, true)]
        [InlineData("https://univer.kaznu.kz/user/logout;x", true, false, true)]
        [InlineData("https://univer.kaznu.kz/user/LOGOUT", true, false, true)]
        [InlineData("https://univer.kaznu.kz/student/..;/user/logout", true, false, true)]
        public void UserLogout_OnlyUsersOwnClickPausesSignIn(string url, bool gesture, bool redirect, bool expected)
        { Assert.Equal(expected, SitePolicy.UserLogout(url, gesture, redirect)); }
        [Theory]
        [InlineData("https://univer.kaznu.kz/user/logout", true)]
        [InlineData("https://univer.kaznu.kz/user/logout/", true)]
        [InlineData("https://univer.kaznu.kz//user/logout", true)]
        [InlineData("https://univer.kaznu.kz/%75ser/logout", true)]
        [InlineData("https://univer.kaznu.kz/user/logout;x", true)]
        [InlineData("https://univer.kaznu.kz/user/LOGOUT", true)]
        [InlineData("https://univer.kaznu.kz/student/..;/user/logout", true)]
        [InlineData("https://univer.kaznu.kz/user/logoutx", false)]
        [InlineData("https://univer.kaznu.kz/user/login", false)]
        [InlineData("https://evil.test/user/logout", false)]
        public void Logout_ReadsThePathAsTheServerDoes(string url, bool expected)
        { Assert.Equal(expected, SitePolicy.Logout(url)); }
        [Fact]
        public void ReadPath_DecodesValidUtf8AndKeepsInvalidBytesSingle()
        {
            Assert.Equal("/Лекция.pdf", SitePolicy.ReadPath("/%D0%9B%D0%B5%D0%BA%D1%86%D0%B8%D1%8F.pdf"));
            Assert.Equal("/\u00FF\u00FE", SitePolicy.ReadPath("/%FF%FE"));
            Assert.Equal("/\u00FFЛ", SitePolicy.ReadPath("/%FF%D0%9B"));
            Assert.Equal("/student", SitePolicy.ReadPath("/student/x/%EF%BC%8E%EF%BC%8E"));
            Assert.Equal("/", SitePolicy.ReadPath("/student/%EF%BC%8E%EF%BC%8E"));
            Assert.Equal("/user/logout", SitePolicy.ReadPath("/student/..../user/logout"));
            Assert.Equal("/user/logout", SitePolicy.ReadPath("/student/..;/user/logout"));
            Assert.Equal("/user/logout", SitePolicy.ReadPath("/student/..%20/user/logout"));
        }
        // Random mixes of dots, encodings, trailing spaces and ;parameters still name the parent segment.
        [Fact]
        public void ReadPath_RandomParentSegmentSpellingsStillResolve()
        {
            var random = new Random(20261221);
            var dotSpellings = new[] { ".", "%2e", "%2E", "%EF%BC%8E" };
            var tails = new[] { "", ";x", "%20", ";", "..", "%20;y", ";\u0041", "....", "%EF%BC%8E" };
            for (var round = 0; round < 300; round++)
            {
                var parents = 1 + random.Next(3);
                var path = "/student";
                for (var i = 0; i < parents; i++)
                {
                    var dots = 2 + random.Next(3);
                    var segment = new System.Text.StringBuilder();
                    for (var d = 0; d < dots; d++) segment.Append(dotSpellings[random.Next(dotSpellings.Length)]);
                    segment.Append(tails[random.Next(tails.Length)]);
                    if (segment.ToString() == "..") segment.Append("%20");
                    path += "/" + segment;
                }
                path += "/user/" + (random.Next(2) == 0 ? "logout" : "LOGOUT");
                var url = SitePolicy.Origin + path;
                Assert.True(SitePolicy.AccountPage(url), url);
                Assert.True(SitePolicy.Logout(url), url);
            }
            for (var round = 0; round < 100; round++)
            {
                var name = "userfiles" + random.Next(100);
                var url = SitePolicy.Origin + "/student/" + name + "/user/logout";
                Assert.False(SitePolicy.AccountPage(url), url);
            }
        }
        [Theory]
        [InlineData("/lang/change/ru/", "ru")]
        [InlineData("/lang/change/kz/", "kz")]
        [InlineData("/lang/change/en/", "en")]
        [InlineData("/lang/change/3/", null)]
        [InlineData("/student/transcript/lang/ru", null)]
        public void Language_OnlyFlagPaths_UpdatePreference(string path, string expected) { Assert.Equal(expected, SitePolicy.Language(SitePolicy.Origin + path)); }
        [Theory]
        [InlineData("ru", "ru")]
        [InlineData("kz", "kz")]
        [InlineData("en", "en")]
        [InlineData("", "ru")]
        [InlineData(null, "ru")]
        [InlineData("../x", "ru")]
        public void LanguageSwitch_IsTheSiteFlagLinkForThatLanguage(string language, string expected)
        {
            var url = SitePolicy.LanguageSwitch(language);
            Assert.Equal(expected, SitePolicy.Language(url));
            Assert.False(SitePolicy.DocumentDownload(url) || SitePolicy.Logout(url));
        }
        [Theory]
        [InlineData("/student/iup/1/2", true)]
        [InlineData("/student/transcript", true)]
        [InlineData("/student/recbook/1", true)]
        [InlineData("/student/interactive/syllabus/print/1/2", true)]
        [InlineData("/student/myschedule/print/2026/1", true)]
        [InlineData("/student/myschedule/print/2026/1/extra", false)]
        [InlineData("/student/umkd/get/1/2/2026/1", false)]
        [InlineData("/student/transcript/download/malware.exe", false)]
        public void PrintDocument_ObservedRoutes_OnlyMatchesHtmlDocuments(string path, bool expected) { Assert.Equal(expected, SitePolicy.PrintDocument(SitePolicy.Origin + path)); }
        // The record book gets its own placeholder in the viewer and lights its sidebar entry.
        [Theory]
        [InlineData("https://univer.kaznu.kz/student/recbook/", true)]
        [InlineData("https://univer.kaznu.kz/student/recbook/2", true)]
        [InlineData("https://univer.kaznu.kz/student/recbook/2/3", false)]
        [InlineData("https://univer.kaznu.kz/student/transcript/", false)]
        [InlineData("http://univer.kaznu.kz/student/recbook/", false)]
        [InlineData("https://univer.kaznu.kz.evil/student/recbook/", false)]
        public void RecordBook_OnlyTheRecordBookOnUniver(string url, bool expected) { Assert.Equal(expected, SitePolicy.RecordBook(url)); }
        // The grade summary is made only from the grades journal itself.
        [Theory]
        [InlineData("https://univer.kaznu.kz/student/attendance/full/", true)]
        [InlineData("https://univer.kaznu.kz/student/attendance/full/2026/1", true)]
        [InlineData("https://univer.kaznu.kz/student/attendance/show/123/2026/1", true)]
        [InlineData("https://univer.kaznu.kz/student/attendance/", false)]
        [InlineData("https://univer.kaznu.kz/student/attendance/fullx/", false)]
        [InlineData("https://univer.kaznu.kz/student/attestation/", false)]
        [InlineData("http://univer.kaznu.kz/student/attendance/full/", false)]
        [InlineData("https://univer.kaznu.kz.example.com/student/attendance/full/", false)]
        public void Grades_OnlyTheJournal(string url, bool expected) { Assert.Equal(expected, SitePolicy.Grades(url)); }
        [Theory]
        [InlineData("https://example.com/", true)]
        [InlineData("mailto:test@example.com", true)]
        [InlineData("javascript:alert(1)", false)]
        [InlineData("file:///c:/Windows", false)]
        [InlineData("shell:Downloads", false)]
        [InlineData("https://user:password@example.com", false)]
        public void External_AllowedSchemes_DoesNotLaunchArbitraryProtocols(string url, bool expected) { Assert.Equal(expected, SitePolicy.External(url)); }
        [Theory]
        [InlineData("about:blank", true)]
        [InlineData("about:srcdoc", false)]
        [InlineData("https://univer.kaznu.kz/student/news", false)]
        [InlineData(null, false)]
        public void EmptyDocument_IsOnlyTheBlankPageOfAnEmptyFrame(string url, bool expected)
        { Assert.Equal(expected, SitePolicy.EmptyDocument(url)); }
        [Theory]
        [InlineData("https://univer.kaznu.kz/student/news", true)]
        [InlineData("https://univer.kaznu.kz:443/", true)]
        [InlineData("https://www.youtube.com/embed/x", false)]
        [InlineData("about:blank", false)]
        [InlineData("javascript:alert(1)", false)]
        [InlineData("https://aichatbot.kaznu.kz/student?embed=1", true)]
        [InlineData("https://aichatbot.kaznu.kz/student/?embed=1", true)]
        [InlineData("https://aichatbot.kaznu.kz/admin", false)]
        [InlineData("http://aichatbot.kaznu.kz/student?embed=1", false)]
        [InlineData("https://aichatbot.kaznu.kz:8443/student", false)]
        [InlineData("https://user@aichatbot.kaznu.kz/student", false)]
        [InlineData("https://aichatbot.kaznu.kz.evil.example/student", false)]
        public void ChildFrame_AllowsOnlyUniverDocumentsAndTheAssistant(string url, bool expected)
        { Assert.Equal(expected, SitePolicy.ChildFrame(url)); Assert.False(SitePolicy.AssistantFrame(url) && SitePolicy.Trusted(url)); }

        // A UMKD material that is a teacher's link: the real shape is a 0,00 б row without an extension whose address answers
        // 302 to Google Drive. Only a material address sent on to a named web host is such a link.
        [Theory]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", "https://drive.google.com/drive/folders/abc?usp=sharing", true)]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", "http://example.org/page", true)]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", "https://univer.kaznu.kz/user/login", false)]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", "https://user:pw@drive.google.com/x", false)]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", "https://10.0.0.1/x", false)]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", "file:///C:/Windows/notepad.exe", false)]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", "mailto:a@b.kz", false)]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/1/2/2026/1", "https://localhost/x", false)]
        [InlineData("https://univer.kaznu.kz/student/myschedule/", "https://drive.google.com/x", false)]
        [InlineData("https://example.com/student/umkd/get/1/2/2026/1", "https://drive.google.com/x", false)]
        public void MaterialLink_IsAMaterialSentOnToAWebPage(string material, string target, bool expected)
        { Assert.Equal(expected, SitePolicy.MaterialLink(material, target)); }
        [Theory]
        [InlineData("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm", true)]
        [InlineData("https://univer.kaznu.kz/student/authorizationononlinetestform/", true)]
        [InlineData("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm/1", false)]
        [InlineData("https://univer.kaznu.kz/student/TestList", false)]
        [InlineData("http://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm", false)]
        [InlineData("https://univer.kaznu.kz.evil.test/student/AuthorizationOnOnlineTestForm", false)]
        public void OnlineTest_OnlyTheSitesOwnRoute(string url, bool expected) { Assert.Equal(expected, SitePolicy.OnlineTest(url)); }
        [Theory]
        [InlineData("https://online-test.kaznu.kz/Account/LoginFromUniver?token=abc", true)]
        [InlineData("https://ONLINE-TEST.kaznu.kz/", true)]
        [InlineData("https://online-test.kaznu.kz:443/x", true)]
        [InlineData("http://online-test.kaznu.kz/x", false)]
        [InlineData("https://online-test.kaznu.kz:8443/x", false)]
        [InlineData("https://online-test.kaznu.kz.evil.test/x", false)]
        [InlineData("https://evil-online-test.kaznu.kz/x", false)]
        [InlineData("https://user@online-test.kaznu.kz/x", false)]
        [InlineData("https://online-test.kaznu.kz@evil.test/x", false)]
        [InlineData("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm", false)]
        [InlineData("javascript:alert(1)", false)]
        [InlineData(null, false)]
        public void OnlineTestPortal_ExactHostOverHttps(string url, bool expected) { Assert.Equal(expected, SitePolicy.OnlineTestPortal(url)); }
        [Fact]
        public void OnlineTestPortal_RejectsControlCharacters() { Assert.False(SitePolicy.OnlineTestPortal("https://online-test.kaznu.kz/x\nSet-Cookie:a")); }
        [Theory]
        [InlineData("GET", true, true, false, true)]
        [InlineData("get", true, true, false, true)]
        [InlineData("GET", false, true, false, false)]
        [InlineData("POST", true, true, false, false)]
        [InlineData("GET", true, false, false, false)]
        [InlineData("GET", true, true, true, false)]
        public void OnlineTestExit_OnlyTheArmedServerRedirectInTheSiteWindow(string method, bool isRedirect, bool armed, bool viewer, bool expected)
        { Assert.Equal(expected, SitePolicy.OnlineTestExit("https://online-test.kaznu.kz/Account/LoginFromUniver?token=abc", method, isRedirect, armed, viewer)); }
        [Fact]
        public void OnlineTestExit_RejectsAnotherHostEvenWhenArmed()
        {
            Assert.False(SitePolicy.OnlineTestExit("https://moodle.kaznu.kz/login", "GET", true, true, false));
            Assert.False(SitePolicy.OnlineTestExit("https://online-test.kaznu.kz.evil.test/", "GET", true, true, false));
        }
        [Theory]
        [InlineData("GET", true, false, false, true)]
        [InlineData("GET", false, false, false, false)]
        [InlineData("GET", true, true, false, false)]
        [InlineData("GET", true, false, true, false)]
        [InlineData("POST", true, false, false, false)]
        public void OnlineTestClick_OnlyTheStudentsOwnClickArms(string method, bool userGesture, bool isRedirect, bool viewer, bool expected)
        { Assert.Equal(expected, SitePolicy.OnlineTestClick("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm", method, userGesture, isRedirect, viewer)); }
        [Theory]
        [InlineData("https://univer.kaznu.kz/student/TestList", "https://univer.kaznu.kz/student/TestList")]
        [InlineData("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm", null)]
        [InlineData("https://univer.kaznu.kz/user/login", null)]
        [InlineData("https://univer.kaznu.kz/student/attentionStudents/1", null)]
        [InlineData("https://evil.test/student/TestList", null)]
        [InlineData(null, null)]
        public void OnlineTestReturnPage_IsTheStudentsOwnPage(string lastGet, string expected) { Assert.Equal(expected, SitePolicy.OnlineTestReturnPage(lastGet)); }
        // A second click from the route itself or from an account page keeps the page found by the first click; a click from
        // another of the student's pages returns there instead, even within the window.
        [Theory]
        [InlineData("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm", 29, "https://univer.kaznu.kz/student/TestList")]
        [InlineData("https://univer.kaznu.kz/user/login", 29, "https://univer.kaznu.kz/student/TestList")]
        [InlineData("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm", 31, null)]
        [InlineData("https://univer.kaznu.kz/student/myschedule/", 5, "https://univer.kaznu.kz/student/myschedule/")]
        public void OnlineTestReturnPage_KeepsTheFirstPageOnlyWithoutANewOne(string lastGet, int seconds, string expected)
        {
            var first = new DateTime(2026, 11, 16, 12, 0, 0, DateTimeKind.Utc);
            Assert.Equal(expected, SitePolicy.OnlineTestReturnPage(lastGet, "https://univer.kaznu.kz/student/TestList", first, first.AddSeconds(seconds)));
            Assert.Null(SitePolicy.OnlineTestReturnPage("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm", null, first, first.AddSeconds(1)));
        }
    }
}
