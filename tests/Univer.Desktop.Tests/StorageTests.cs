using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class StorageTests : IDisposable
    {
        private readonly string root = Path.Combine(Path.GetTempPath(), "Univer.Desktop.UnitTests", Guid.NewGuid().ToString("N"));
        [Fact]
        public void Credentials_RoundTrip_AreNotStoredAsPlainText()
        {
            var storage = new Storage(root); var password = Guid.NewGuid().ToString();
            storage.SaveCredentials(new Credentials { Login = "synthetic-local-only", Password = password });
            Assert.DoesNotContain(password, File.ReadAllText(Path.Combine(root, "credentials.dpapi")));
            Assert.Equal(password, storage.LoadCredentials().Password);
            storage.RemoveCredentials(); Assert.Null(storage.LoadCredentials());
        }
        [Fact]
        public void Credentials_TamperedRecord_FailsClosed()
        {
            var storage = new Storage(root); storage.SaveCredentials(new Credentials { Login = "test", Password = Guid.NewGuid().ToString() });
            var path = Path.Combine(root, "credentials.dpapi"); var bytes = File.ReadAllBytes(path); bytes[bytes.Length / 2] ^= 1; File.WriteAllBytes(path, bytes);
            Assert.Throws<CryptographicException>(() => storage.LoadCredentials());
        }
        [Fact]
        public void Credentials_RemovalAlsoClearsThePinSealedAccount()
        {
            var storage = new Storage(root);
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            const string pin = "482613";
            new PinGuard(storage.LockStore, iterations: 5).Enable(pin, account);
            storage.SaveCredentials(account.LoginOnly());

            storage.RemoveCredentials();

            Assert.Null(new Storage(root).LoadCredentials());
            var unlocked = new PinGuard(new Storage(root).LockStore, iterations: 5).Guess(pin);
            Assert.Equal(PinOutcome.Success, unlocked.Outcome);
            Assert.Null(unlocked.Account);
        }
        [Theory]
        [InlineData("credentials.dpapi")]
        [InlineData("account.dpapi")]
        [InlineData("lock.dpapi")]
        public void Credentials_FailedRemovalStaysPendingAndBlocksPinRestoration(string lockedName)
        {
            var storage = new Storage(root);
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            const string pin = "482613";
            new PinGuard(storage.LockStore, iterations: 5).Enable(pin, account);
            // Simulate a previous interrupted sealing with both standalone records still on disk.
            storage.SaveCredentials(account.LoginOnly());
            File.WriteAllBytes(Path.Combine(root, "credentials.dpapi"), new byte[] { 1 });
            storage.SavePreferences(new Preferences { SessionClearPending = true, AutoLoginPaused = true });
            var marker = Path.Combine(root, "credentials.remove");
            using (File.Open(Path.Combine(root, lockedName), FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                Assert.ThrowsAny<IOException>(() => storage.RemoveCredentials());
                Assert.True(File.Exists(marker));
                var next = new Storage(root);
                Assert.Null(next.Load().Credentials);
                var before = next.LoadPreferences(); var oldProfile = before.Profile; var oldWebProfile = before.WebProfile;
                Assert.ThrowsAny<IOException>(() => next.FinishSessionClear(before));
                Assert.NotEqual(oldProfile, next.LoadPreferences().Profile);
                Assert.NotEqual(oldWebProfile, next.LoadPreferences().WebProfile);
                Assert.False(next.LoadPreferences().SessionClearPending);
                var unlocked = new PinGuard(next.LockStore, iterations: 5).Guess(pin);
                Assert.NotEqual(PinOutcome.Success, unlocked.Outcome);
                Assert.Null(unlocked.Account);
                Assert.True(File.Exists(marker));
            }

            var restarted = new Storage(root);
            Assert.True(restarted.FinishSessionClear(restarted.LoadPreferences()));
            Assert.Null(restarted.LoadCredentials());
            Assert.False(File.Exists(marker));
            Assert.False(File.Exists(Path.Combine(root, "credentials.dpapi")));
            Assert.False(File.Exists(Path.Combine(root, "account.dpapi")));
            var result = new PinGuard(restarted.LockStore, iterations: 5).Guess(pin);
            Assert.Equal(PinOutcome.Success, result.Outcome);
            Assert.Null(result.Account);
        }
        [Theory]
        [InlineData(false)]
        [InlineData(true)]
        public void Credentials_StartupFinishesRemovalBeforeOrAfterStandaloneFilesWent(bool standaloneRemoved)
        {
            var storage = new Storage(root);
            const string pin = "482613";
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            new PinGuard(storage.LockStore, iterations: 5).Enable(pin, account);
            storage.SaveCredentials(account.LoginOnly());
            storage.SavePreferences(new Preferences { SessionClearPending = true, AutoLoginPaused = true });
            // The durable marker survived an exit at either boundary of account removal.
            File.WriteAllBytes(Path.Combine(root, "credentials.remove"), new byte[0]);
            if (standaloneRemoved) File.Delete(Path.Combine(root, "account.dpapi"));

            var next = new Storage(root);
            Assert.Null(next.Load().Credentials);
            Assert.True(next.FinishSessionClear(next.LoadPreferences()));
            var result = new PinGuard(next.LockStore, iterations: 5).Guess(pin);
            Assert.Equal(PinOutcome.Success, result.Outcome);
            Assert.Null(result.Account);
            Assert.False(File.Exists(Path.Combine(root, "credentials.remove")));
        }
        [Fact]
        public void Credentials_RemovalMarkerMustBeDurableBeforeEitherRecordChanges()
        {
            var storage = new Storage(root);
            const string pin = "482613";
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            new PinGuard(storage.LockStore, iterations: 5).Enable(pin, account);
            storage.SaveCredentials(account.LoginOnly());
            var sealedAccount = storage.LoadLock().Account;
            using (File.Open(Path.Combine(root, "credentials.remove.new"), FileMode.Create, FileAccess.ReadWrite, FileShare.None))
                Assert.ThrowsAny<IOException>(() => storage.RemoveCredentials());

            Assert.False(File.Exists(Path.Combine(root, "credentials.remove")));
            Assert.Equal(account.Login, storage.LoadCredentials().Login);
            Assert.Equal(sealedAccount, storage.LoadLock().Account);
        }
        [Fact]
        public void Credentials_ForgottenPinRemovalRetriesAnUnreadableLockAfterRestart()
        {
            var storage = new Storage(root);
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            storage.SaveCredentials(account);
            var lockPath = Path.Combine(root, "lock.dpapi");
            File.WriteAllBytes(lockPath, new byte[] { 1 });
            File.WriteAllBytes(Path.Combine(root, "lock.pin"), new byte[0]);
            storage.SavePreferences(new Preferences { SessionClearPending = true, AutoLoginPaused = true });
            using (File.Open(lockPath, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                Assert.ThrowsAny<IOException>(() => storage.RemoveCredentials(true));
                Assert.True(storage.CredentialsRemovalPending);
                Assert.Null(new Storage(root).LoadCredentials());
            }

            var next = new Storage(root);
            Assert.True(next.FinishSessionClear(next.LoadPreferences()));
            Assert.False(next.CredentialsRemovalPending);
            Assert.False(next.LockExists);
            Assert.False(next.PinMarked);
        }
        [Theory]
        [InlineData("..")]
        [InlineData("../../outside")]
        [InlineData("C:\\Windows")]
        public void ProfilePath_Traversal_RejectsBeforeAccess(string profile)
        { var storage = new Storage(root); Assert.Throws<ArgumentException>(() => storage.ProfilePath(profile)); }
        [Fact]
        public void Preferences_LogoutPause_PersistsAcrossLaunches()
        {
            var storage = new Storage(root); var prefs = new Preferences { AutoLoginPaused = true, Language = "kz" };
            storage.SavePreferences(prefs); Assert.True(new Storage(root).LoadPreferences().AutoLoginPaused); Assert.Equal("kz", storage.LoadPreferences().Language);
        }
        // Closing the window where it already was costs no durable write; a moved window is written.
        [Fact]
        public async Task ClosingSave_WritesOnlyWhenTheFileWouldChange()
        {
            var storage = new Storage(root); var prefs = new Preferences { Window = "10,20,1200,800,0", Zoom = 110 };
            storage.SavePreferences(prefs);
            var path = Path.Combine(root, "preferences.json"); var old = new DateTime(2020, 1, 1, 0, 0, 0, DateTimeKind.Utc);
            File.SetLastWriteTimeUtc(path, old);
            await storage.SavePreferencesIfChangedAsync(prefs.Clone());
            Assert.Equal(old, File.GetLastWriteTimeUtc(path));
            var moved = prefs.Clone(); moved.Window = "40,20,1200,800,1";
            await storage.SavePreferencesIfChangedAsync(moved);
            Assert.NotEqual(old, File.GetLastWriteTimeUtc(path));
            Assert.Equal("40,20,1200,800,1", storage.LoadPreferences().Window);
        }
        [Fact]
        public void LegacyWarning_NewAndOldPreferences_DoNotSuppressNotice()
        {
            var storage = new Storage(root);
            Assert.False(storage.LoadPreferences().LegacyWarningDismissed);
            // An installed 0.7.0 preferences file has no warning choice yet.
            File.WriteAllText(Path.Combine(root, "preferences.json"), "{\"Profile\":\"0123456789abcdef0123456789abcdef\",\"Language\":\"kz\",\"AutoLoginPaused\":true}");
            var old = storage.LoadPreferences();
            Assert.False(old.LegacyWarningDismissed); Assert.Equal("kz", old.Language); Assert.True(old.AutoLoginPaused);
        }
        [Fact]
        public async Task LegacyWarning_ChoiceSurvivesSettingsLogoutAndBuildSwitch()
        {
            var legacy = new Storage(root); var prefs = legacy.LoadPreferences(); prefs.LegacyWarningDismissed = true;
            await legacy.SavePreferencesAsync(prefs);
            var modern = new Storage(root, BrowserProfileFlavor.Modern);
            var updated = modern.LoadPreferences().Clone(); updated.Language = "en"; updated.AutoLoginPaused = true;
            updated.Profile = Guid.NewGuid().ToString("N"); updated.Readable = false;
            await modern.SavePreferencesAsync(updated);
            // Removing a saved account must not reset a Windows user's notice preference.
            await modern.SaveCredentialsAsync(new Credentials { Login = "synthetic", Password = "local fixture" });
            await modern.RemoveCredentialsAsync();
            var reopened = new Storage(root).LoadPreferences();
            Assert.True(reopened.LegacyWarningDismissed); Assert.Equal("en", reopened.Language);
            Assert.True(reopened.AutoLoginPaused); Assert.False(reopened.Readable); Assert.Null(legacy.LoadCredentials());
        }
        [Fact]
        public async Task LegacyWarning_QueuedWriteCapturesChoiceAndDoesNotLeakToNewProfile()
        {
            var storage = new Storage(root); var prefs = storage.LoadPreferences(); prefs.LegacyWarningDismissed = true;
            var saved = storage.SavePreferencesAsync(prefs); prefs.LegacyWarningDismissed = false; await saved;
            Assert.True(storage.LoadPreferences().LegacyWarningDismissed);
            Assert.False(new Storage(Path.Combine(root, "another-user")).LoadPreferences().LegacyWarningDismissed);
        }
        // A logout saves its mark with the pause before the browser profiles are replaced. A run that ends in between
        // (a crash, a kill, a power cut) leaves the old profile, with the session's cookies, as the current one.
        [Fact]
        public void InterruptedLogout_IsFinishedByTheNextStart()
        {
            var storage = new Storage(root);
            var stopped = new Preferences { AutoLoginPaused = true, SessionClearPending = true };
            storage.SavePreferences(stopped);
            Directory.CreateDirectory(storage.ProfilePath(stopped.Profile)); Directory.CreateDirectory(storage.WebProfilePath(stopped.WebProfile));
            File.WriteAllText(Path.Combine(root, "notices.json"), "[]"); File.WriteAllText(Path.Combine(root, "exams.json"), "{}"); File.WriteAllText(Path.Combine(root, "last-grades.json"), "{}");

            var next = new Storage(root); var prefs = next.Load().Preferences;
            Assert.True(prefs.SessionClearPending);
            Assert.True(next.FinishSessionClear(prefs));
            Assert.NotEqual(stopped.Profile, prefs.Profile); Assert.NotEqual(stopped.WebProfile, prefs.WebProfile);
            Assert.True(prefs.AutoLoginPaused); Assert.False(prefs.SessionClearPending);
            var saved = next.LoadPreferences();
            Assert.Equal(prefs.Profile, saved.Profile); Assert.Equal(prefs.WebProfile, saved.WebProfile);
            Assert.True(saved.AutoLoginPaused); Assert.False(saved.SessionClearPending);
            Assert.False(File.Exists(Path.Combine(root, "notices.json")));
            Assert.False(File.Exists(Path.Combine(root, "exams.json")));
            Assert.False(File.Exists(Path.Combine(root, "last-grades.json")));
            // The profiles of the session that was ending are obsolete now, and the usual start-up cleanup takes them.
            next.CleanOldProfiles(prefs.Profile);
            Assert.True(next.WebProfileSaved(prefs.WebProfile)); next.CleanOldWebProfiles(prefs.WebProfile);
            Assert.False(Directory.Exists(next.ProfilePath(stopped.Profile))); Assert.False(Directory.Exists(next.WebProfilePath(stopped.WebProfile)));
            Assert.False(next.FinishSessionClear(prefs));
        }
        [Fact]
        public void FinishedSessionAndOlderSettingsFiles_KeepTheirProfile()
        {
            var storage = new Storage(root); var profile = new string('a', 32);
            File.WriteAllText(Path.Combine(root, "preferences.json"), "{\"Language\":\"kz\",\"AutoLoginPaused\":false,\"Profile\":\"" + profile + "\"}");
            var prefs = storage.Load().Preferences;
            Assert.False(prefs.SessionClearPending);
            Assert.False(prefs.KeptCopiesClearPending);
            Assert.False(storage.FinishSessionClear(prefs));
            Assert.Equal(profile, prefs.Profile); Assert.False(prefs.AutoLoginPaused);
        }
        [Fact]
        public void ReviewRun_StartsCleanButLeavesTheInterruptedLogoutOnDisk()
        {
            var storage = new Storage(root);
            var stopped = new Preferences { AutoLoginPaused = true, SessionClearPending = true };
            storage.SavePreferences(stopped);
            var prefs = storage.Load().Preferences;
            Assert.True(storage.FinishSessionClear(prefs, false));
            Assert.NotEqual(stopped.Profile, prefs.Profile);
            var saved = storage.LoadPreferences();
            Assert.True(saved.SessionClearPending); Assert.Equal(stopped.Profile, saved.Profile);
        }
        // Settings are copied before every queued save; a field the copy forgets would be dropped by the next one.
        [Fact]
        public void PreferencesCopy_KeepsThePendingSessionClear()
        { Assert.True(new Preferences { SessionClearPending = true }.Clone().SessionClearPending); }
        [Fact]
        public void PreferencesClone_CopiesEveryPublicSettablePropertyAndCreatesFreshLists()
        {
            var properties = typeof(Preferences).GetProperties(BindingFlags.Public | BindingFlags.Instance)
                .Where(p => p.CanRead && p.GetSetMethod(false) != null && p.GetIndexParameters().Length == 0)
                .OrderBy(p => p.Name, StringComparer.Ordinal)
                .ToArray();
            Assert.NotEmpty(properties);

            var source = new Preferences();
            var assigned = new Dictionary<string, object>(StringComparer.Ordinal);
            for (var i = 0; i < properties.Length; i++)
            {
                var property = properties[i];
                var type = property.PropertyType;
                object value;
                if (type == typeof(bool))
                    value = !(bool)property.GetValue(source);
                else if (type == typeof(int))
                    value = (int)property.GetValue(source) + 1000 + i;
                else if (type == typeof(long))
                    value = (long)property.GetValue(source) + 100000L + i;
                else if (type == typeof(string))
                    value = "non-default-" + property.Name;
                else if (type == typeof(List<string>))
                    value = new List<string> { "first-" + property.Name, "second-" + property.Name };
                else if (type == typeof(List<PinnedLink>))
                    value = new List<PinnedLink> { new PinnedLink { Title = "title-" + property.Name, Url = "https://univer.kaznu.kz/student/" + property.Name } };
                else
                {
                    Assert.Fail("PreferencesClone test does not handle property type " + type.FullName + " on " + property.Name);
                    return;
                }
                property.SetValue(source, value);
                assigned[property.Name] = value;
            }

            var clone = source.Clone();
            Assert.NotSame(source, clone);

            foreach (var property in properties)
            {
                var expected = assigned[property.Name];
                var actual = property.GetValue(clone);
                var type = property.PropertyType;
                if (type == typeof(List<string>))
                {
                    var expectedList = (List<string>)expected;
                    var actualList = Assert.IsType<List<string>>(actual);
                    Assert.NotSame(expectedList, actualList);
                    Assert.Equal(expectedList, actualList);
                }
                else if (type == typeof(List<PinnedLink>))
                {
                    var expectedList = (List<PinnedLink>)expected;
                    var actualList = Assert.IsType<List<PinnedLink>>(actual);
                    Assert.NotSame(expectedList, actualList);
                    Assert.Equal(expectedList.Count, actualList.Count);
                    for (var i = 0; i < expectedList.Count; i++)
                    {
                        Assert.NotSame(expectedList[i], actualList[i]);
                        Assert.Equal(expectedList[i].Title, actualList[i].Title);
                        Assert.Equal(expectedList[i].Url, actualList[i].Url);
                    }
                }
                else
                {
                    Assert.True(Equals(expected, actual), "Preferences.Clone missed or altered " + property.Name + ": expected " + expected + ", got " + actual);
                }
            }
        }
        [Fact]
        public async Task PendingKeptCopiesClear_RoundTripsThroughAQueuedSave()
        {
            var storage = new Storage(root);
            Assert.False(storage.LoadPreferences().KeptCopiesClearPending);
            await storage.SavePreferencesAsync(new Preferences { KeptCopiesClearPending = true });
            Assert.True(new Storage(root).LoadPreferences().KeptCopiesClearPending);
        }

        [Fact]
        public void PendingKeptCopiesClear_StartupDeletesCopiesAndSavesClearedMarker()
        {
            var storage = new Storage(root);
            var saved = new Preferences { KeptCopiesClearPending = true };
            storage.SavePreferences(saved);
            WriteKeptCopies();
            var gradePath = Path.Combine(root, GradeFile.Name);
            File.WriteAllText(gradePath, "{}");

            var next = new Storage(root);
            var prefs = next.LoadPreferences();
            Assert.True(next.FinishSessionClear(prefs));

            Assert.False(prefs.KeptCopiesClearPending);
            Assert.False(next.LoadPreferences().KeptCopiesClearPending);
            Assert.Equal(saved.Profile, prefs.Profile);
            Assert.Equal(saved.WebProfile, prefs.WebProfile);
            Assert.False(prefs.AutoLoginPaused);
            Assert.All(KeptCopyNames, name => Assert.False(File.Exists(Path.Combine(root, name))));
            Assert.False(File.Exists(gradePath));
            Assert.False(next.LoadPreferences().GradesClearPending);
        }

        [Fact]
        public void PendingGradesClear_StartupDeletesGradesAndClearsMarker()
        {
            var storage = new Storage(root);
            storage.SavePreferences(new Preferences { GradesClearPending = true });
            var gradePath = Path.Combine(root, GradeFile.Name);
            File.WriteAllText(gradePath, "{}");

            var next = new Storage(root);
            var prefs = next.LoadPreferences();
            Assert.True(next.FinishSessionClear(prefs));

            Assert.False(prefs.GradesClearPending);
            Assert.False(next.LoadPreferences().GradesClearPending);
            Assert.False(File.Exists(gradePath));
        }

        [Fact]
        public void LockedGradesClear_StartupKeepsMarkerUntilTheNextSuccessfulCleanup()
        {
            var storage = new Storage(root);
            storage.SavePreferences(new Preferences { GradesClearPending = true });
            var gradePath = Path.Combine(root, GradeFile.Name);
            File.WriteAllText(gradePath, "{}");

            using (File.Open(gradePath, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                var prefs = storage.LoadPreferences();
                Assert.True(storage.FinishSessionClear(prefs));
                Assert.True(prefs.GradesClearPending);
                Assert.True(storage.LoadPreferences().GradesClearPending);
                Assert.True(File.Exists(gradePath));
            }

            var next = new Storage(root);
            Assert.True(next.FinishSessionClear(next.LoadPreferences()));
            Assert.False(File.Exists(gradePath));
            Assert.False(next.LoadPreferences().GradesClearPending);
        }

        [Theory]
        [InlineData("SessionClearPending")]
        [InlineData("KeptCopiesClearPending")]
        public void SessionOrKeptCopiesClear_AlsoDeletesTheGradesCopy(string marker)
        {
            var storage = new Storage(root);
            var prefs = new Preferences();
            if (marker == "SessionClearPending") prefs.SessionClearPending = true; else prefs.KeptCopiesClearPending = true;
            storage.SavePreferences(prefs);
            WriteKeptCopies();
            var gradePath = Path.Combine(root, GradeFile.Name);
            File.WriteAllText(gradePath, "{}");

            var next = new Storage(root);
            var loaded = next.LoadPreferences();
            Assert.True(next.FinishSessionClear(loaded));
            Assert.False(File.Exists(gradePath));
        }

        [Fact]
        public void StalePreferencesSave_KeepsEveryPendingClearFlagUntilItsFileIsGone()
        {
            var storage = new Storage(root);
            new PinGuard(storage.LockStore, iterations: 5).Enable("482613");
            var lockId = storage.LockIdentity();
            storage.SavePreferences(new Preferences { KeptCopiesClearPending = true, GradesClearPending = true, DownloadsClearPending = true, LockClearPending = true, LockClearPendingId = lockId, NoticesClearPending = true });
            File.WriteAllText(Path.Combine(root, ScheduleFile.Name), "{}");
            File.WriteAllText(Path.Combine(root, GradeFile.Name), "{}");
            File.WriteAllText(Path.Combine(root, "downloads.json"), "[]");
            File.WriteAllText(Path.Combine(root, "notices.json"), "[]");

            var stale = new Preferences();
            storage.SavePreferences(stale);
            var saved = new Storage(root).LoadPreferences();
            Assert.True(saved.KeptCopiesClearPending);
            Assert.True(saved.GradesClearPending);
            Assert.True(saved.DownloadsClearPending);
            Assert.True(saved.LockClearPending);
            Assert.Equal(lockId, saved.LockClearPendingId);
            Assert.True(saved.NoticesClearPending);

            // Once the files are gone, an explicit save may turn the marks off.
            File.Delete(Path.Combine(root, ScheduleFile.Name));
            File.Delete(Path.Combine(root, GradeFile.Name));
            File.Delete(Path.Combine(root, "downloads.json"));
            storage.RemoveLock();
            File.Delete(Path.Combine(root, "notices.json"));
            storage.SavePreferences(new Preferences());
            var cleared = new Storage(root).LoadPreferences();
            Assert.False(cleared.KeptCopiesClearPending);
            Assert.False(cleared.GradesClearPending);
            Assert.False(cleared.DownloadsClearPending);
            Assert.False(cleared.LockClearPending);
            Assert.False(cleared.NoticesClearPending);
        }

        [Fact]
        public void ObsoleteLockRemovalMarker_CannotDeleteAReplacementPin()
        {
            var storage = new Storage(root);
            var oldAccount = new Credentials { Login = "synthetic student", Password = "local fixture" };
            var guard = new PinGuard(storage.LockStore, iterations: 5);
            guard.Enable("482613", oldAccount);
            var oldId = storage.LockIdentity();
            var pending = new Preferences { LockClearPending = true, LockClearPendingId = oldId };
            storage.SavePreferences(pending);

            // A new PIN is written before the old marker can be cleared (for example after unlocking and changing it).
            var freshAccount = new Credentials { Login = "synthetic student", Password = "replacement fixture" };
            guard.Enable("135792", freshAccount);
            var freshId = storage.LockIdentity();
            Assert.NotEqual(oldId, freshId);
            Assert.Equal(LockClearDecision.Drop, storage.PendingLockClearDecision(pending));
            Assert.False(storage.PendingLockClearApplies(pending));

            // A stale save from before the change must not bring the old marker back for the new record.
            storage.SavePreferences(new Preferences());
            Assert.False(storage.LoadPreferences().LockClearPending);

            // Even a marker left on disk for the old record cannot delete the replacement PIN.
            storage.SavePreferences(pending);
            var loaded = storage.LoadPreferences();
            Assert.True(loaded.LockClearPending);
            if (storage.PendingLockClearApplies(loaded)) guard.Forget();
            Assert.True(storage.LockExists);
            var opened = new PinGuard(storage.LockStore, iterations: 5).Guess("135792");
            Assert.Equal(PinOutcome.Success, opened.Outcome);
            Assert.NotNull(opened.Account);
            Assert.Equal("replacement fixture", opened.Account.Password);
        }

        [Fact]
        public void PendingLockClear_WaitsWhileTheRecordIsHeldAndRemovesItOnceItIsFree()
        {
            var storage = new Storage(root);
            var guard = new PinGuard(storage.LockStore, iterations: 5);
            guard.Enable("482613");
            var pending = new Preferences { LockClearPending = true, LockClearPendingId = storage.LockIdentity() };
            var lockPath = Path.Combine(root, "lock.dpapi");

            // Another program holds lock.dpapi: its identity is unavailable now, not a different PIN record.
            using (File.Open(lockPath, FileMode.Open, FileAccess.Read, FileShare.None))
            {
                Assert.Equal(LockClearDecision.Wait, storage.PendingLockClearDecision(pending));
                Assert.False(storage.PendingLockClearApplies(pending));
            }

            Assert.Equal(LockClearDecision.Remove, storage.PendingLockClearDecision(pending));
            guard.Forget();
            Assert.Equal(LockClearDecision.Drop, storage.PendingLockClearDecision(pending));
            Assert.False(storage.LockExists);
        }

        [Fact]
        public void PendingLockClear_MarkerTakenWhileRecordIsHeld_RemovesTheOriginalOnceReadable()
        {
            var storage = new Storage(root);
            var guard = new PinGuard(storage.LockStore, iterations: 5);
            guard.Enable("482613");
            var lockPath = Path.Combine(root, "lock.dpapi");
            string marker;
            using (File.Open(lockPath, FileMode.Open, FileAccess.Read, FileShare.None))
            {
                marker = storage.LockIdentity();
                Assert.StartsWith("file:", marker);
                Assert.Equal(LockClearDecision.Wait, storage.PendingLockClearDecision(new Preferences { LockClearPending = true, LockClearPendingId = marker }));
            }

            // Once another program lets the record go, the same file is still the marked record.
            var pending = new Preferences { LockClearPending = true, LockClearPendingId = marker };
            Assert.Equal(LockClearDecision.Remove, storage.PendingLockClearDecision(pending));

            // A wrong guess rewrites the record's counter and write time but keeps its PIN: still the marked record.
            Thread.Sleep(20);
            Assert.NotEqual(PinOutcome.Success, guard.Guess("000000").Outcome);
            Assert.Equal(LockClearDecision.Remove, storage.PendingLockClearDecision(pending));
            guard.Forget();
            Assert.Equal(LockClearDecision.Drop, storage.PendingLockClearDecision(pending));
            Assert.False(storage.LockExists);
        }

        [Fact]
        public void PendingLockClear_DroppedBeforeANewPin_IsNotRevivedBySavingPreferences()
        {
            var storage = new Storage(root);
            var guard = new PinGuard(storage.LockStore, iterations: 5);
            guard.Enable("482613");
            var lockPath = Path.Combine(root, "lock.dpapi");
            string marker;
            using (File.Open(lockPath, FileMode.Open, FileAccess.Read, FileShare.None)) marker = storage.LockIdentity();
            storage.SavePreferences(new Preferences { LockClearPending = true, LockClearPendingId = marker });

            // Setting a new PIN takes the marker off first; the save must not bring it back from the file.
            storage.DropLockClearMarker(marker);
            storage.SavePreferences(new Preferences());
            Assert.False(storage.LoadPreferences().LockClearPending);
            guard.Enable("135792");
            Assert.False(new Storage(root).LoadPreferences().LockClearPending);

            // Without the drop, a stale snapshot still keeps a marker that applies to the record on disk.
            storage.SavePreferences(new Preferences { LockClearPending = true, LockClearPendingId = marker });
            storage.KeepLockClearMarker();
            storage.SavePreferences(new Preferences());
            Assert.True(storage.LoadPreferences().LockClearPending);
        }

        [Fact]
        public async Task PinRetry_RemovesTheMarkedRecordUnderTheGuardGateSoAReplacementSurvives()
        {
            var storage = new Storage(root);
            var guard = new PinGuard(storage.LockStore, iterations: 5);
            guard.Enable("482613", new Credentials { Login = "old", Password = "old fixture" });
            var pending = new Preferences { LockClearPending = true, LockClearPendingId = storage.LockIdentity() };
            var fresh = new Credentials { Login = "new", Password = "new fixture" };
            var replacementStarted = new ManualResetEventSlim(false);
            Task enable = null;
            var retry = Task.Run(() => guard.RetryForget(() =>
            {
                var decision = storage.PendingLockClearDecision(pending);
                // A replacement PIN is saved on another thread while the retry is deciding. It must wait for the gate;
                // a retry that checked the identity outside the gate would let it in and then delete the new record.
                enable = Task.Run(() => { replacementStarted.Set(); guard.Enable("135792", fresh); });
                Assert.True(replacementStarted.Wait(TimeSpan.FromSeconds(5)));
                Thread.Sleep(150);
                return decision;
            }));

            Assert.Equal(LockClearDecision.Remove, await retry);
            Assert.NotNull(enable);
            await enable;
            Assert.True(storage.LockExists);
            var opened = new PinGuard(storage.LockStore, iterations: 5).Guess("135792");
            Assert.Equal(PinOutcome.Success, opened.Outcome);
            Assert.NotNull(opened.Account);
            Assert.Equal("new fixture", opened.Account.Password);
        }

        [Fact]
        public void PendingDownloadsClear_KeepsNewGenerationRecordsAndRemovesOnlyTheOldOnes()
        {
            var storage = new Storage(root);
            storage.SavePreferences(new Preferences { DownloadsClearPending = true, DownloadsGeneration = 2 });
            var path = Path.Combine(root, "downloads.json");
            File.WriteAllText(path, "[{\"Id\":\"old\",\"FileName\":\"old.pdf\",\"State\":1,\"Generation\":0},{\"Id\":\"new\",\"FileName\":\"new.pdf\",\"State\":1,\"Generation\":2}]");

            var next = new Storage(root);
            var prefs = next.LoadPreferences();
            Assert.True(next.FinishSessionClear(prefs));
            Assert.False(prefs.DownloadsClearPending);
            Assert.False(next.LoadPreferences().DownloadsClearPending);
            var loaded = new DownloadHistory(root, 2); loaded.Load();
            Assert.Equal(new[] { "new" }, loaded.Items.Select(x => x.Id));
        }

        [Fact]
        public async Task PendingDownloadsClear_AfterRestart_KeepsThisGenerationsRecordsThatWereNeverLoaded()
        {
            new Storage(root);
            var path = Path.Combine(root, "downloads.json");
            // The file holds the ended account's record and one saved by the new session before the app was restarted.
            var before = new DownloadHistory(root, 0);
            before.Upsert(new DownloadRecord { Id = "old", FileName = "old.pdf", State = DownloadState.Completed });
            var current = new DownloadRecord { Id = "kept", FileName = "kept.pdf", State = DownloadState.Completed, Generation = 1 };
            before.Items.Insert(0, current);
            await before.SaveAsync();

            // After the restart the pending clear keeps the list unloaded; another program holds the file at first.
            var history = new DownloadHistory(root, 1);
            using (File.Open(path, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
                Assert.False(await history.ClearPreviousAsync(1));
            Assert.True(File.Exists(path));

            Assert.True(await history.ClearPreviousAsync(1));
            Assert.Equal(new[] { "kept" }, history.Items.Select(x => x.Id));
            var loaded = new DownloadHistory(root, 1); loaded.Load();
            Assert.Equal(new[] { "kept" }, loaded.Items.Select(x => x.Id));
        }

        [Fact]
        public async Task SuccessfulDownloadsRetry_WithNewRecords_IsNotDeletedAgainOnRestart()
        {
            var storage = new Storage(root);
            var path = Path.Combine(root, "downloads.json");
            var old = new DownloadHistory(root, 0);
            old.Upsert(new DownloadRecord { Id = "old", FileName = "old.pdf", State = DownloadState.Completed });
            await old.SaveAsync();
            storage.SavePreferences(new Preferences { DownloadsClearPending = true, DownloadsGeneration = 1 });

            var history = new DownloadHistory(root, 1);
            history.Upsert(new DownloadRecord { Id = "new", FileName = "new.pdf", State = DownloadState.Completed });
            using (File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read))
                Assert.False(await history.ClearPreviousAsync(1));

            // The old file is free again: the retry keeps the new account's record and saves it.
            Assert.True(await history.ClearPreviousAsync(1));
            var prefs = storage.LoadPreferences();
            Assert.True(prefs.DownloadsClearPending);
            prefs.DownloadsClearPending = false;
            storage.SavePreferences(prefs);
            Assert.False(new Storage(root).LoadPreferences().DownloadsClearPending);

            var next = new Storage(root);
            var restart = next.LoadPreferences();
            Assert.False(restart.DownloadsClearPending);
            Assert.False(next.FinishSessionClear(restart));
            Assert.True(File.Exists(path));
            var loaded = new DownloadHistory(root, restart.DownloadsGeneration); loaded.Load();
            Assert.Equal(new[] { "new" }, loaded.Items.Select(x => x.Id));
        }

        [Fact]
        public void PendingDownloadsClear_StartupDeletesHistoryAndClearsMarker()
        {
            var storage = new Storage(root);
            storage.SavePreferences(new Preferences { DownloadsClearPending = true });
            var path = Path.Combine(root, "downloads.json");
            File.WriteAllText(path, "[{\"Id\":\"a\",\"FileName\":\"old.pdf\"}]");

            var next = new Storage(root);
            var prefs = next.LoadPreferences();
            Assert.True(next.FinishSessionClear(prefs));
            Assert.False(File.Exists(path));
            Assert.False(prefs.DownloadsClearPending);
            Assert.False(next.LoadPreferences().DownloadsClearPending);
        }

        [Fact]
        public void LockedDownloadsClear_StartupKeepsMarkerUntilTheNextSuccessfulCleanup()
        {
            var storage = new Storage(root);
            storage.SavePreferences(new Preferences { DownloadsClearPending = true });
            var path = Path.Combine(root, "downloads.json");
            File.WriteAllText(path, "[{\"Id\":\"a\",\"FileName\":\"old.pdf\"}]");

            using (File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                var prefs = storage.LoadPreferences();
                Assert.True(storage.FinishSessionClear(prefs));
                Assert.True(prefs.DownloadsClearPending);
                Assert.True(storage.LoadPreferences().DownloadsClearPending);
                Assert.True(File.Exists(path));
            }

            var next = new Storage(root);
            Assert.True(next.FinishSessionClear(next.LoadPreferences()));
            Assert.False(File.Exists(path));
            Assert.False(next.LoadPreferences().DownloadsClearPending);
        }

        [Theory]
        [InlineData("schedule.json", false)]
        [InlineData("exams.json", false)]
        [InlineData("last-grades.json", false)]
        [InlineData("exams.json", true)]
        public void LockedKeptCopy_StartupKeepsMarkerUntilTheNextSuccessfulCleanup(string lockedName, bool interruptedLogout)
        {
            var storage = new Storage(root);
            storage.SavePreferences(new Preferences { SessionClearPending = interruptedLogout, KeptCopiesClearPending = !interruptedLogout });
            WriteKeptCopies();
            var lockedPath = Path.Combine(root, lockedName);

            using (File.Open(lockedPath, FileMode.Open, FileAccess.Read, FileShare.None))
            {
                var prefs = storage.LoadPreferences();
                Assert.True(storage.FinishSessionClear(prefs));
                Assert.True(prefs.KeptCopiesClearPending);
                var saved = storage.LoadPreferences();
                Assert.True(saved.KeptCopiesClearPending);
                Assert.False(saved.SessionClearPending);
                Assert.All(KeptCopyNames, name => Assert.Equal(name == lockedName, File.Exists(Path.Combine(root, name))));
            }

            var next = new Storage(root);
            Assert.True(next.FinishSessionClear(next.LoadPreferences()));
            Assert.False(File.Exists(lockedPath));
            Assert.False(next.LoadPreferences().KeptCopiesClearPending);
        }

        [Fact]
        public void PendingKeptCopiesClear_ReviewLeavesFilesAndMarkerOnDisk()
        {
            var storage = new Storage(root);
            storage.SavePreferences(new Preferences { KeptCopiesClearPending = true });
            WriteKeptCopies();

            var prefs = storage.LoadPreferences();
            Assert.True(storage.FinishSessionClear(prefs, false));
            Assert.True(prefs.KeptCopiesClearPending);
            Assert.True(storage.LoadPreferences().KeptCopiesClearPending);
            Assert.All(KeptCopyNames, name => Assert.True(File.Exists(Path.Combine(root, name))));
        }

        [Fact]
        public void Load_WithPreloadedPreferences_ReusesThemWithoutReparsingDisk()
        {
            var storage = new Storage(root);
            var saved = new Preferences { Language = "en", Theme = ThemeChoice.Dark, Zoom = 120 };
            storage.SavePreferences(saved);
            var preloaded = storage.LoadPreferences();
            // Overwrite preferences.json with invalid JSON: Load(preloaded) must use the passed copy rather than re-reading disk.
            File.WriteAllText(Path.Combine(root, "preferences.json"), "{invalid");

            var state = storage.Load(preloaded);
            Assert.False(state.Failed);
            Assert.Equal("en", state.Preferences.Language);
            Assert.Equal(ThemeChoice.Dark, state.Preferences.Theme);
            Assert.Equal(120, state.Preferences.Zoom);
            Assert.NotSame(preloaded, state.Preferences);
        }

        [Fact]
        public void Load_WithPreloadedPreferencesAndMissingFile_StillPausesAutoLoginForSavedCredentials()
        {
            var storage = new Storage(root);
            storage.SaveCredentials(new Credentials { Login = "synthetic", Password = "local fixture" });
            var preloaded = storage.LoadPreferences();
            Assert.False(preloaded.AutoLoginPaused);

            var state = storage.Load(preloaded);
            Assert.False(state.Failed);
            Assert.NotNull(state.Credentials);
            Assert.True(state.Preferences.AutoLoginPaused);
            Assert.False(preloaded.AutoLoginPaused);
        }

        [Fact]
        public void PendingRemoval_IsRetriedByLoadLockOnceTheFileIsFree()
        {
            var storage = new Storage(root);
            const string pin = "482613";
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            new PinGuard(storage.LockStore, iterations: 5).Enable(pin, account);
            storage.SaveCredentials(account.LoginOnly());
            var lockPath = Path.Combine(root, "lock.dpapi");
            using (File.Open(lockPath, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                Assert.ThrowsAny<IOException>(() => storage.RemoveCredentials());
                Assert.True(storage.CredentialsRemovalPending);
                // Still locked: reading the PIN must not pretend the removal finished.
                var pending = Assert.ThrowsAny<IOException>(() => storage.LoadLock());
                Assert.Equal("Credential removal is pending", pending.Message);
                Assert.True(storage.CredentialsRemovalPending);
            }

            var record = storage.LoadLock();
            Assert.False(storage.CredentialsRemovalPending);
            Assert.NotNull(record);
            Assert.Null(record.Account);
            var opened = new PinGuard(new Storage(root).LockStore, iterations: 5).Guess(pin);
            Assert.Equal(PinOutcome.Success, opened.Outcome);
            Assert.Null(opened.Account);
        }

        [Fact]
        public void PendingRemoval_DropsALockThatCanNeverBeDecrypted()
        {
            var storage = new Storage(root);
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            new PinGuard(storage.LockStore, iterations: 5).Enable("482613", account);
            storage.SaveCredentials(account.LoginOnly());
            var lockPath = Path.Combine(root, "lock.dpapi");
            var bytes = File.ReadAllBytes(lockPath);
            bytes[bytes.Length / 2] ^= 0x5A;
            File.WriteAllBytes(lockPath, bytes);
            var marker = Path.Combine(root, "credentials.remove");
            File.WriteAllBytes(marker, new byte[] { 0 });
            // The tamper rewrites the lock; the marker has to stay the later of the two or the lock would look new.
            File.SetLastWriteTimeUtc(marker, File.GetLastWriteTimeUtc(lockPath).AddMinutes(1));

            Assert.Null(storage.LoadLock());
            Assert.False(storage.CredentialsRemovalPending);
            Assert.False(storage.LockExists);
            Assert.False(storage.PinMarked);
            Assert.Null(storage.LoadLock());
        }

        [Fact]
        public void SaveLock_FinishesPendingRemovalBeforeTheNewPinIsWritten()
        {
            var storage = new Storage(root);
            var oldAccount = new Credentials { Login = "synthetic student", Password = "local fixture" };
            new PinGuard(storage.LockStore, iterations: 5).Enable("482613", oldAccount);
            storage.SaveCredentials(oldAccount.LoginOnly());
            var marker = Path.Combine(root, "credentials.remove");
            File.WriteAllBytes(marker, new byte[] { 0 });

            var fresh = new Credentials { Login = "synthetic student", Password = "replacement fixture" };
            var guard = new PinGuard(storage.LockStore, iterations: 5);
            guard.Enable("135792", fresh);
            storage.SaveCredentials(fresh.LoginOnly());

            Assert.False(storage.CredentialsRemovalPending);
            var opened = guard.Guess("135792");
            Assert.Equal(PinOutcome.Success, opened.Outcome);
            Assert.NotNull(opened.Account);
            Assert.Equal(fresh.Password, opened.Account.Password);
            Assert.Equal(fresh.Login, storage.LoadCredentials().Login);
        }

        [Fact]
        public void SaveCredentials_DoesNotWipeALockWrittenAfterTheRemovalMarker()
        {
            var storage = new Storage(root);
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            var guard = new PinGuard(storage.LockStore, iterations: 5);
            guard.Enable("482613", account);
            var marker = Path.Combine(root, "credentials.remove");
            File.WriteAllBytes(marker, new byte[] { 0 });
            File.SetLastWriteTimeUtc(marker, DateTime.UtcNow.AddMinutes(-5));

            storage.SaveCredentials(account.LoginOnly());

            Assert.False(File.Exists(marker));
            var opened = guard.Guess("482613");
            Assert.Equal(PinOutcome.Success, opened.Outcome);
            Assert.NotNull(opened.Account);
            Assert.Equal(account.Password, opened.Account.Password);
        }

        [Fact]
        public void SaveCredentials_DoesNotRemoveALockWrittenAfterAForgottenPinMarker()
        {
            var storage = new Storage(root);
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            var guard = new PinGuard(storage.LockStore, iterations: 5);
            guard.Enable("482613", account);
            var marker = Path.Combine(root, "credentials.remove");
            File.WriteAllBytes(marker, new byte[] { 1 });
            File.SetLastWriteTimeUtc(marker, DateTime.UtcNow.AddMinutes(-5));

            storage.SaveCredentials(account.LoginOnly());

            Assert.False(storage.CredentialsRemovalPending);
            Assert.True(storage.LockExists);
            var opened = guard.Guess("482613");
            Assert.Equal(PinOutcome.Success, opened.Outcome);
            Assert.NotNull(opened.Account);
            Assert.Equal(account.Password, opened.Account.Password);
        }

        [Fact]
        public void PendingRemoval_FinishesWhenPreferencesCannotBeRead()
        {
            var storage = new Storage(root);
            const string pin = "482613";
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            new PinGuard(storage.LockStore, iterations: 5).Enable(pin, account);
            storage.SaveCredentials(account.LoginOnly());
            File.WriteAllBytes(Path.Combine(root, "credentials.remove"), new byte[] { 0 });
            var preferences = Path.Combine(root, "preferences.json");
            File.WriteAllText(preferences, "{broken");
            var broken = File.ReadAllBytes(preferences);

            var opened = new Storage(root);
            Assert.True(opened.Load().Failed);
            opened.FinishPendingCredentialRemoval();

            Assert.False(opened.CredentialsRemovalPending);
            Assert.Null(opened.LoadLock().Account);
            Assert.Equal(broken, File.ReadAllBytes(preferences));
            var result = new PinGuard(opened.LockStore, iterations: 5).Guess(pin);
            Assert.Equal(PinOutcome.Success, result.Outcome);
            Assert.Null(result.Account);
        }

        [Fact]
        public void PendingRemoval_TransientFailureDoesNotTouchPreferences()
        {
            var storage = new Storage(root);
            var account = new Credentials { Login = "synthetic student", Password = "local fixture" };
            new PinGuard(storage.LockStore, iterations: 5).Enable("482613", account);
            storage.SaveCredentials(account.LoginOnly());
            File.WriteAllBytes(Path.Combine(root, "credentials.remove"), new byte[] { 0 });
            var preferences = Path.Combine(root, "preferences.json");
            File.WriteAllText(preferences, "{broken");
            var broken = File.ReadAllText(preferences);
            var lockPath = Path.Combine(root, "lock.dpapi");
            using (File.Open(lockPath, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                Assert.ThrowsAny<IOException>(() => storage.FinishPendingCredentialRemoval());
            }

            Assert.True(storage.CredentialsRemovalPending);
            Assert.True(storage.LockExists);
            Assert.Equal(broken, File.ReadAllText(preferences));
        }

        private static readonly string[] KeptCopyNames = { ScheduleFile.Name, ExamFile.Name, LastGradesFile.Name };

        private void WriteKeptCopies()
        {
            foreach (var name in KeptCopyNames) File.WriteAllText(Path.Combine(root, name), "{}");
        }

        public void Dispose()
        {
            if (Directory.Exists(root) && Path.GetFullPath(root).StartsWith(Path.GetFullPath(Path.Combine(Path.GetTempPath(), "Univer.Desktop.UnitTests")) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) Directory.Delete(root, true);
        }
    }
}
