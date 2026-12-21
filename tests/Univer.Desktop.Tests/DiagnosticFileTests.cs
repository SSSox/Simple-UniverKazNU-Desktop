using System;
using System.Collections.Generic;
using System.Linq;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class DiagnosticFileTests
    {
        private static readonly string[] Secrets = { "student.login", "User", "DESKTOP-QA7", @"C:\Users\User" };
        private static string Clean(string text) { return DiagnosticFile.Clean(text, Secrets); }

        [Theory]
        [InlineData("signed in as student.login", "signed in as <hidden>")]
        [InlineData("STUDENT.LOGIN failed", "<hidden> failed")]
        [InlineData(@"saved to C:\Users\User\Downloads\a.pdf", @"saved to <hidden>\Downloads\a.pdf")]
        [InlineData(@"saved to D:\Users\Aigerim\Desktop", @"saved to D:\Users\<user>\Desktop")]
        [InlineData("computer DESKTOP-QA7 is slow", "computer <hidden> is slow")]
        [InlineData("write to aigerim.n@live.kaznu.kz please", "write to <e-mail> please")]
        [InlineData("IIN 870112345678", "IIN <number>")]
        [InlineData("call +7 (701) 123-45-67", "call <number>")]
        [InlineData("cookie eyJhbGciOiJIUzI1NiJ9abcdefghijkl", "cookie <token>")]
        public void PersonalDetailsAreRemoved(string text, string expected) { Assert.Equal(expected, Clean(text)); }

        [Theory]
        [InlineData("session AbCdEfGhIjKlMnOpQrStUvWxYzAbCd", "session <token>")]
        [InlineData("session abcdefghijklmnopqrstuvwxyz", "session <token>")]
        [InlineData("cookie abcdefghijklmnopqrstuvwxyz+=", "cookie <token>")]
        public void LettersOnlyTokensAreRemoved(string text, string expected) { Assert.Equal(expected, Clean(text)); }

        [Theory]
        [InlineData("Users folder and the UserProfile", "Users folder and the UserProfile")]
        [InlineData("load failed AuthorizationOnOnlineTestForm", "load failed AuthorizationOnOnlineTestForm")]
        [InlineData("App: 0.17.0 Modern x64, installed", "App: 0.17.0 Modern x64, installed")]
        [InlineData("Windows: Microsoft Windows NT 10.0.26200.0, 64-bit", "Windows: Microsoft Windows NT 10.0.26200.0, 64-bit")]
        [InlineData("Display: 2 screen(s), primary 1920x1080, scale 125%", "Display: 2 screen(s), primary 1920x1080, scale 125%")]
        [InlineData("status ProxyConnectionFailed", "status ProxyConnectionFailed")]
        public void TheAppsOwnFactsStay(string text, string expected) { Assert.Equal(expected, Clean(text)); }

        [Theory]
        [InlineData("https://univer.kaznu.kz/student/abcdefghijklmnopqrstuvwx/", "https://univer.kaznu.kz/student/{id}/")]
        [InlineData("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm/", "https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm/")]
        public void ALettersOnlySegmentKeepsOnlyItsIdOrItsKnownWord(string url, string expected)
        {
            Assert.Equal(expected, DiagnosticFile.Address(url));
            Assert.Equal("page " + expected, Clean("page " + url));
        }

        [Fact]
        public void AnAddressCleanedTwiceKeepsItsMarkers()
        {
            var once = Clean("page https://univer.kaznu.kz/abcdefghijklmnopqrstuvwx/12345/");
            Assert.Equal("page https://univer.kaznu.kz/{id}/{n}/", once);
            Assert.Equal(once, Clean(once));
        }

        [Fact]
        public void ALongSegmentCutByThePathLimitLeavesNoTokenPrefix()
        {
            var url = "https://univer.kaznu.kz/" + new string('a', 116) + "bcdefghijklmnopqrstuvwxyz/";
            Assert.Equal("https://univer.kaznu.kz/{id}/", DiagnosticFile.Address(url));
            Assert.Equal("page https://univer.kaznu.kz/{id}/", Clean("page " + url));
        }

        [Fact]
        public void AWordCutByTheRawInputLimitLeavesNoPrefixInTheFile()
        {
            var limit = 4 * DiagnosticFile.MaxLine;
            var head = "load failed https://univer.kaznu.kz/";
            var token = string.Concat(Enumerable.Repeat("Zqa", 10));
            var first = new string('b', limit - head.Length - 1 - 9);
            var start = new DateTime(2026, 11, 20, 9, 0, 0);
            var log = new DiagnosticLog(() => Secrets);
            // The first segment is one long word replaced by {id}; the last segment begins 9 characters before the cut.
            log.Add(start, head + first + "/" + token);
            var text = DiagnosticFile.Build(null, log.Items, Secrets, start);
            Assert.DoesNotContain("Zq", text);
            Assert.DoesNotContain("bbbb", text);
            Assert.Contains("load failed https://univer.kaznu.kz/", text);
        }

        // A line cut inside a long word used to cost the tail rule ~18 ms (it retried every start of the word), so under
        // load the 250 ms limit removed the line; the address and e-mail rules did the same. These 150 lines took 5.3 s, now 0.1 s.
        [Fact]
        public void ALongCutWordIsDroppedInOnePass()
        {
            // A long word, then the cut 9 characters into the next one: every start inside the long word failed at «/».
            var head = "load failed https://univer.kaznu.kz/";
            var line = head + new string('b', 4 * DiagnosticFile.MaxLine - head.Length - 1 - 9) + "/" + string.Concat(Enumerable.Repeat("Zqa", 10));
            Clean(line);
            var clock = System.Diagnostics.Stopwatch.StartNew();
            // A long word with no «@» after it, and an address with one long digit-free segment.
            var word = new string('b', 1150) + " ab";
            var address = "https://univer.kaznu.kz/" + new string('c', 1150) + "/";
            for (var i = 0; i < 50; i++)
            {
                Assert.NotEqual("<line removed>", Clean(line));
                Assert.Equal("<token> ab", Clean(word));
                Assert.Equal("https://univer.kaznu.kz/{id}/", Clean(address));
            }
            // An address glued after another is still hidden, as before the change.
            Assert.Equal("<e-mail><e-mail>", Clean("a@b.co.x@y.org"));
            Assert.True(clock.ElapsedMilliseconds < 1000, clock.ElapsedMilliseconds + " ms");
        }

        // Old profiles the start-up cleanup had to leave reach the file as a count; a clean start adds no line.
        [Fact]
        public void TheProfilesACleanupLeftReachTheFile()
        {
            var start = new DateTime(2026, 12, 10, 9, 0, 0);
            var log = new DiagnosticLog(() => Secrets);
            Assert.Null(DiagnosticFile.CleanupLeft(0));
            log.Add(start, DiagnosticFile.CleanupLeft(2));
            var text = DiagnosticFile.Build(null, log.Items, Secrets, start);
            Assert.Contains("profile cleanup left 2", text);
        }
        // The start's wiring: a count is noted once the cleanup ends; none, a fault or a stop notes nothing and throws nothing.
        [Fact]
        public void TheStartNotesTheCleanupsCountOnlyWhenItLeftSome()
        {
            var noted = new System.Collections.Generic.List<string>();
            var scheduler = System.Threading.Tasks.TaskScheduler.Default;
            DiagnosticFile.NoteCleanup(System.Threading.Tasks.Task.FromResult(3), noted.Add, scheduler).Wait();
            Assert.Equal(new[] { "profile cleanup left 3" }, noted);
            noted.Clear();
            DiagnosticFile.NoteCleanup(System.Threading.Tasks.Task.FromResult(0), noted.Add, scheduler).Wait();
            var failed = new System.Threading.Tasks.TaskCompletionSource<int>(); failed.SetException(new System.IO.IOException("disk"));
            var stopped = new System.Threading.Tasks.TaskCompletionSource<int>(); stopped.SetCanceled();
            foreach (var cleanup in new[] { failed.Task, stopped.Task })
            {
                // The note is skipped and nothing is raised.
                var skipped = DiagnosticFile.NoteCleanup(cleanup, noted.Add, scheduler);
                skipped.Wait(); Assert.Equal(System.Threading.Tasks.TaskStatus.RanToCompletion, skipped.Status);
            }
            Assert.Empty(noted);
        }
        // A failed cleanup's exception is observed, so the finalizer never reports it as unobserved.
        [Fact]
        public void AFailedCleanupLeavesNoUnobservedException()
        {
            var unobserved = 0;
            EventHandler<System.Threading.Tasks.UnobservedTaskExceptionEventArgs> seen = (s, e) =>
            {
                if (e.Exception.InnerExceptions.Any(x => x.Message == "cleanup-observer-probe")) System.Threading.Interlocked.Increment(ref unobserved);
            };
            System.Threading.Tasks.TaskScheduler.UnobservedTaskException += seen;
            try
            {
                FailCleanup();
                for (var i = 0; i < 3; i++) { GC.Collect(); GC.WaitForPendingFinalizers(); }
                Assert.Equal(0, unobserved);
            }
            finally { System.Threading.Tasks.TaskScheduler.UnobservedTaskException -= seen; }
        }
        [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
        private static void FailCleanup()
        {
            var failed = new System.Threading.Tasks.TaskCompletionSource<int>(); failed.SetException(new System.IO.IOException("cleanup-observer-probe"));
            DiagnosticFile.NoteCleanup(failed.Task, _ => { }, System.Threading.Tasks.TaskScheduler.Default).Wait();
        }

        [Theory]
        [InlineData("https://univer.kaznu.kz/student/attentionStudents/12345/?token=abc#top", "https://univer.kaznu.kz/student/attentionStudents/{n}/")]
        [InlineData("https://user:secret@univer.kaznu.kz/student/myschedule/", "https://univer.kaznu.kz/student/myschedule/")]
        [InlineData("https://univer.kaznu.kz/student/umkd/get/88123/4412/2026/1", "https://univer.kaznu.kz/student/umkd/get/{n}/{n}/{n}/{n}")]
        [InlineData("about:blank", "about:blank")]
        public void AnAddressKeepsOnlyItsShape(string url, string expected)
        {
            Assert.Equal(expected, DiagnosticFile.Address(url));
            Assert.Equal("page " + expected, Clean("page " + url));
        }

        [Fact]
        public void AFileAddressLosesItsUserFolder()
        {
            Assert.Equal("open file:///<file>", Clean("open file:///C:/Users/Aigerim/report.pdf"));
            Assert.Equal("at D:/Users/<user>/x", Clean("at D:/Users/Aigerim/x"));
        }

        [Fact]
        public void ShortSecretsAreIgnoredAndLongLinesCut()
        {
            Assert.Equal("a b c", DiagnosticFile.Clean("a b c", new[] { "a", "b" }));
            var line = DiagnosticFile.Clean(new string('x', 2000) + " end", null);
            Assert.True(line.Length <= DiagnosticFile.MaxLine);
            Assert.Equal("one two", DiagnosticFile.Clean("one\r\n\u2028two", null));
        }

        [Fact]
        public void TheFileHasTheFactsAndTheLastEventsOnlyCleaned()
        {
            var log = new DiagnosticLog(() => Secrets);
            var start = new DateTime(2026, 11, 20, 9, 0, 0);
            for (var i = 0; i < 50; i++) log.Add(start.AddMinutes(i), "status networkError " + i + " student.login");
            log.Add(start.AddMinutes(49).AddSeconds(1), "status networkError 49 student.login");
            Assert.Equal(DiagnosticFile.MaxEvents, log.Items.Count);
            Assert.All(log.Items, e => Assert.DoesNotContain("student.login", e.Text));
            var facts = new[] { new KeyValuePair<string, string>("App", "0.17.0 Modern x64"), new KeyValuePair<string, string>("Shown page", "https://univer.kaznu.kz/student/attestation/?x=student.login") };
            var text = DiagnosticFile.Build(facts, log.Items, Secrets, start);
            Assert.StartsWith("Univer diagnostics 2026-11-20 09:00:00", text);
            Assert.Contains("App: 0.17.0 Modern x64", text);
            Assert.Contains("Shown page: https://univer.kaznu.kz/student/attestation/", text);
            Assert.DoesNotContain("student.login", text);
            Assert.DoesNotContain("status networkError 9 ", text);
            Assert.Contains("2026-11-20 09:49:00 status networkError 49 <hidden>", text);
            Assert.Equal(1, text.Split('\n').Count(l => l.Contains("networkError 49")));
            Assert.Equal("Univer-diagnostics-2026-11-20-0900.txt", DiagnosticFile.FileName(start));
        }

        [Fact]
        public void RecordedFailureKeepsOnlyExceptionTypeNamesAndDropsMessages()
        {
            var log = new DiagnosticLog(() => Secrets);
            var start = new DateTime(2026, 11, 20, 9, 0, 0);
            var secretMessage = "student.login https://univer.kaznu.kz/student/page?token=secret123 870112345678 personal text";
            var inner = new System.IO.IOException("inner " + secretMessage);
            var outer = new InvalidOperationException(secretMessage, inner);
            var aggregate = new AggregateException(secretMessage, new UnauthorizedAccessException("nested " + secretMessage));

            log.Add(start, DiagnosticFile.Failure("queued", outer));
            log.Add(start.AddSeconds(10), DiagnosticFile.Failure("queued", aggregate));
            log.Add(start.AddSeconds(20), DiagnosticFile.Failure("queued", new PendingCredentialRemovalException(inner)));
            log.Add(start.AddSeconds(30), DiagnosticFile.Failure("queued", null));

            var text = DiagnosticFile.Build(null, log.Items, Secrets, start);
            Assert.Contains("queued failed InvalidOperationException/IOException", text);
            Assert.Contains("queued failed AggregateException/UnauthorizedAccessException", text);
            Assert.Contains("queued failed PendingCredentialRemovalException/IOException", text);
            Assert.Contains("queued failed Exception", text);
            Assert.DoesNotContain("<token>", text);
            Assert.DoesNotContain("student.login", text);
            Assert.DoesNotContain("personal text", text);
            Assert.DoesNotContain("secret123", text);
            Assert.DoesNotContain("870112345678", text);
        }

        [Fact]
        public void SavedPasswordAndUnhandledTaskExceptionMessagesAreCleaned()
        {
            var password = "Synthetic-Pass-42";
            var secrets = new[] { "student.login", "DESKTOP-QA7" };
            var log = new DiagnosticLog(() => secrets, () => new[] { password });
            var start = new DateTime(2026, 11, 20, 9, 0, 0);
            log.Add(start, "sign-in failed for student.login with " + password + " on DESKTOP-QA7");
            log.AddFailure(start.AddSeconds(1), "unhandled",
                new InvalidOperationException("password " + password + " wrote C:\\Users\\User\\a.pdf for qa.student@example.kz 870112345678"));
            log.AddFailure(start.AddSeconds(2), "task", new System.IO.IOException("student.login " + password));

            var text = DiagnosticFile.Build(null, log.Items, secrets, start, new[] { password });
            Assert.Contains("<hidden>", text);
            Assert.Contains("unhandled InvalidOperationException", text);
            Assert.Contains("task IOException", text);
            Assert.DoesNotContain(password, text);
            Assert.DoesNotContain("student.login", text);
            Assert.DoesNotContain("DESKTOP-QA7", text);
            Assert.DoesNotContain("qa.student@example.kz", text);
            Assert.DoesNotContain("870112345678", text);
        }

        [Fact]
        public void EmbeddedShortAndPunctuatedPasswordsAreRemovedBeforeNormalization()
        {
            // Six digits between letters would be turned into <number> before a late filter; a short password and one
            // with punctuation have no whole-word boundary. All must go from the raw message and the exported file.
            var passwords = new[] { "Zz123456Qq", "q7", "P@ss.w0rd!#" };
            var secrets = new[] { "student.login", "DESKTOP-QA7" };
            var start = new DateTime(2026, 11, 20, 9, 0, 0);
            var log = new DiagnosticLog(() => secrets, () => passwords);
            log.Add(start, "failed prefixZz123456Qqsuffix xq7y token=P@ss.w0rd!#;");
            log.AddFailure(start.AddSeconds(1), "unhandled",
                new InvalidOperationException("call prefixZz123456Qqsuffix xq7y token=P@ss.w0rd!# for 870112345678 qa.student@example.kz"));
            log.AddFailure(start.AddSeconds(2), "task", new System.IO.IOException("password P@ss.w0rd!# embedded"));

            Assert.All(log.Items, item =>
            {
                Assert.DoesNotContain("Zz", item.Text);
                Assert.DoesNotContain("Qq", item.Text);
                Assert.DoesNotContain("q7", item.Text);
                Assert.DoesNotContain("P@ss", item.Text);
                Assert.DoesNotContain("w0rd", item.Text);
            });
            var line = DiagnosticFile.ProcessFailure("unhandled", new InvalidOperationException("call prefixZz123456Qqsuffix"), passwords);
            Assert.Equal("unhandled InvalidOperationException: call prefix<hidden>suffix", line);
            var facts = new[]
            {
                new KeyValuePair<string, string>("Banner", "prefixZz123456Qqsuffix xq7y P@ss.w0rd!#"),
                new KeyValuePair<string, string>("Shown page", "https://univer.kaznu.kz/student/attestation/?p=P@ss.w0rd!#&x=q7")
            };
            var text = DiagnosticFile.Build(facts, log.Items, secrets, start, passwords);
            Assert.Contains("<hidden>", text);
            Assert.Contains("unhandled InvalidOperationException", text);
            Assert.Contains("task IOException", text);
            Assert.DoesNotContain("Zz", text);
            Assert.DoesNotContain("Qq", text);
            Assert.DoesNotContain("q7", text);
            Assert.DoesNotContain("P@ss", text);
            Assert.DoesNotContain("w0rd", text);
            Assert.DoesNotContain("qa.student@example.kz", text);
            Assert.DoesNotContain("870112345678", text);
        }
    }
}
