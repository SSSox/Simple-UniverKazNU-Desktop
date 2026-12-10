using System;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using Microsoft.Win32.SafeHandles;
using Univer.Desktop.Core;
using Xunit;

namespace Univer.Desktop.Tests
{
    public class ProfileCleanupTests : IDisposable
    {
        private readonly string root = Path.Combine(Path.GetTempPath(), "Univer.Desktop.UnitTests", Guid.NewGuid().ToString("N"));
        private string junction;
        private const string Old = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", Active = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
        [Fact]
        public void BrowserRootJunctionDoesNotDeleteItsTarget()
        {
            var app = Path.Combine(root, "app"); var target = Path.Combine(root, "target");
            var sentinel = MakeSentinel(Path.Combine(target, Old));
            var storage = new Storage(app); junction = storage.BrowserRoot; CreateJunction(junction, target);
            storage.CleanOldProfiles(Active); Assert.True(File.Exists(sentinel));
        }
        [Fact]
        public void JunctionAncestorDoesNotDeleteItsTarget()
        {
            var target = Path.Combine(root, "target"); var sentinel = MakeSentinel(Path.Combine(target, "app", "Browser", Old));
            junction = Path.Combine(root, "ancestor"); CreateJunction(junction, target);
            new Storage(Path.Combine(junction, "app")).CleanOldProfiles(Active); Assert.True(File.Exists(sentinel));
        }
        // DeleteTree guards itself, not only behind IsPlainTree: a junction in the tree leaves its target alone.
        [Fact]
        public void DeleteTree_NeverFollowsAJunction()
        {
            var storage = new Storage(Path.Combine(root, "app")); var profile = storage.ProfilePath(Old);
            var target = Path.Combine(root, "target"); var foreign = MakeSentinel(target);
            junction = Path.Combine(profile, "Default", "nested"); Directory.CreateDirectory(Path.GetDirectoryName(junction)); CreateJunction(junction, target);
            ProfileCleanup.DeleteTree(profile, System.Threading.CancellationToken.None);
            Assert.True(File.Exists(foreign)); Assert.True(Directory.Exists(junction));
            // Not a call that deletes nothing at all: with the junction gone the same profile is removed.
            Directory.Delete(junction, false); junction = null;
            ProfileCleanup.DeleteTree(profile, System.Threading.CancellationToken.None);
            Assert.False(Directory.Exists(profile)); Assert.True(File.Exists(foreign));
        }
        // A directory listed as plain and swapped for a junction before its files go: nothing behind the junction goes.
        [Fact]
        public void DeleteTree_NeverFollowsAJunctionSwappedInAfterTheListing()
        {
            var storage = new Storage(Path.Combine(root, "app")); var profile = storage.ProfilePath(Old);
            var swapped = Path.Combine(profile, "Default", "Cache"); MakeSentinel(swapped);
            var target = Path.Combine(root, "target"); var foreign = MakeSentinel(target);
            var swappedIn = false;
            ProfileCleanup.DeleteTree(profile, System.Threading.CancellationToken.None, () =>
            {
                Directory.Delete(swapped, true); junction = swapped; CreateJunction(junction, target); swappedIn = true;
            });
            Assert.True(swappedIn); Assert.True(File.Exists(foreign));
        }
        // The same with a directory above the one being emptied: Default becomes a junction to a tree with its own Cache.
        [Fact]
        public void DeleteTree_NeverFollowsAJunctionSwappedInAboveADirectory()
        {
            var storage = new Storage(Path.Combine(root, "app")); var profile = storage.ProfilePath(Old);
            var parent = Path.Combine(profile, "Default"); MakeSentinel(Path.Combine(parent, "Cache"));
            var target = Path.Combine(root, "target"); var foreign = MakeSentinel(Path.Combine(target, "Cache"));
            var swappedIn = false;
            ProfileCleanup.DeleteTree(profile, System.Threading.CancellationToken.None, () =>
            {
                Directory.Delete(parent, true); junction = parent; CreateJunction(junction, target); swappedIn = true;
            });
            Assert.True(swappedIn); Assert.True(File.Exists(foreign));
        }
        [Fact]
        public void JunctionInsideProfilePreservesBothProfileAndTarget()
        {
            var storage = new Storage(Path.Combine(root, "app")); var profile = storage.ProfilePath(Old);
            var own = MakeSentinel(profile); var target = Path.Combine(root, "target"); var foreign = MakeSentinel(target);
            junction = Path.Combine(profile, "nested"); CreateJunction(junction, target);
            storage.CleanOldProfiles(Active); Assert.True(File.Exists(own)); Assert.True(File.Exists(foreign));
        }
        [Fact]
        public void PlainObsoleteProfilesAreRemovedAndActiveProfileSurvives()
        {
            var storage = new Storage(root); var old = MakeSentinel(storage.ProfilePath(Old)); var active = MakeSentinel(storage.ProfilePath(Active));
            storage.CleanOldProfiles(Active); Assert.False(File.Exists(old)); Assert.True(File.Exists(active));
        }
        [Fact]
        public void BrowserVersionsShareSettingsButNeverBrowserDatabases()
        {
            var legacy = new Storage(root); var modern = new Storage(root, BrowserProfileFlavor.Modern);
            Assert.NotEqual(legacy.ProfilePath(Active), modern.ProfilePath(Active));
            legacy.SavePreferences(new Preferences { Language = "kz", Profile = Active });
            Assert.Equal("kz", modern.LoadPreferences().Language); Assert.Equal(Active, modern.LoadPreferences().Profile);
        }
        [Fact]
        public async Task StartCleanup_RemovesOldProfiles_OnlyWhileTheSavedSettingsNameTheActiveOnes()
        {
            var storage = new Storage(root);
            var old = MakeSentinel(storage.ProfilePath(Old)); var active = MakeSentinel(storage.ProfilePath(Active));
            var oldWeb = MakeSentinel(storage.WebProfilePath(Old));
            // A logout saved new names after this cleanup was queued: nothing it was given may go.
            storage.SavePreferences(new Preferences { Profile = Old, WebProfile = Old });
            await storage.CleanAtStartAsync(Active, Active);
            Assert.True(File.Exists(old)); Assert.True(File.Exists(active)); Assert.True(File.Exists(oldWeb));
            storage.SavePreferences(new Preferences { Profile = Active, WebProfile = Active });
            await storage.CleanAtStartAsync(Active, Active);
            Assert.False(File.Exists(old)); Assert.True(File.Exists(active));
        }
        // Without preferences.json (deleted outside the app) no rotation has saved other names, so the profiles this run
        // was given are the ones in use: the old browser profile with its cookies goes like the old Univer one.
        [Fact]
        public async Task StartCleanup_WithoutSavedSettings_RemovesOldWebProfilesToo()
        {
            var storage = new Storage(root);
            var old = MakeSentinel(storage.ProfilePath(Old)); var oldWeb = MakeSentinel(storage.WebProfilePath(Old));
            var active = MakeSentinel(storage.ProfilePath(Active)); var activeWeb = MakeSentinel(storage.WebProfilePath(Active));
            await storage.CleanAtStartAsync(Active, Active);
            Assert.False(File.Exists(old)); Assert.False(File.Exists(oldWeb));
            Assert.True(File.Exists(active)); Assert.True(File.Exists(activeWeb));
        }
        // One large profile is deleted in steps a stop can end; what is left is still an old profile, taken next time.
        // While a directory's files go, neither it nor any directory above it can be moved away, so none can be swapped
        // for a junction between the check and the deletion: the swap's first step, a rename, is refused.
        [Fact]
        public void DeleteTree_HoldsTheDirectoriesAboveWhileTheirFilesGo()
        {
            var storage = new Storage(root); var old = storage.ProfilePath(Old); var parent = Path.Combine(old, "Default"); var cache = Path.Combine(parent, "Cache");
            Directory.CreateDirectory(cache);
            for (var i = 0; i < 3; i++) File.WriteAllText(Path.Combine(cache, "f" + i), "Isolated regression fixture");
            var tried = 0; var refused = 0; var moved = "";
            ProfileCleanup.DeleteTree(old, System.Threading.CancellationToken.None, null, () =>
            {
                if (tried++ > 0) return;
                foreach (var held in new[] { cache, parent, old, storage.BrowserRoot, root })
                    try { Directory.Move(held, held + "-moved"); moved += Path.GetFileName(held) + " "; Directory.Move(held + "-moved", held); }
                    catch (IOException) { refused++; }
                    catch (UnauthorizedAccessException) { refused++; }
            });
            Assert.True(refused == 5, "moved: " + moved); Assert.False(Directory.Exists(old));
        }
        // An old profile the start had to leave (a junction inside, a file another program holds) is counted for the
        // diagnostics file; one a stop left is not, and a clean run reports none.
        [Fact]
        public async Task StartCleanup_CountsTheProfilesItHadToLeave()
        {
            var storage = new Storage(root);
            MakeSentinel(storage.ProfilePath(Active)); var plain = MakeSentinel(storage.WebProfilePath(Old));
            var held = MakeSentinel(storage.ProfilePath(Old));
            using (new FileStream(held, FileMode.Open, FileAccess.Read, FileShare.None))
                Assert.Equal(1, await storage.CleanAtStartAsync(Active, Active));
            Assert.False(File.Exists(plain));
            var target = Path.Combine(root, "target"); var foreign = MakeSentinel(target);
            junction = Path.Combine(storage.WebProfilePath(Old), "nested"); CreateJunction(junction, target);
            Assert.Equal(1, await storage.CleanAtStartAsync(Active, Active)); Assert.True(File.Exists(foreign));
            Directory.Delete(junction, false); junction = null;
            using (var closed = new System.Threading.CancellationTokenSource())
            {
                closed.Cancel(); Assert.Equal(0, await storage.CleanAtStartAsync(Active, Active, closed.Token));
            }
            Assert.Equal(0, await storage.CleanAtStartAsync(Active, Active));
            Assert.False(Directory.Exists(storage.ProfilePath(Old))); Assert.False(Directory.Exists(storage.WebProfilePath(Old)));
        }
        // A stop that comes while a profile's files are going ends the run after that file: the rest stays for next time.
        [Fact]
        public void DeleteTree_StopsBetweenFiles_WhenTheWindowClosesMeanwhile()
        {
            var storage = new Storage(root); var old = storage.ProfilePath(Old); var cache = Path.Combine(old, "Default", "Cache");
            Directory.CreateDirectory(cache);
            for (var i = 0; i < 5; i++) File.WriteAllText(Path.Combine(cache, "f" + i), "Isolated regression fixture");
            using (var closed = new System.Threading.CancellationTokenSource())
            {
                var gone = 0;
                ProfileCleanup.DeleteTree(old, closed.Token, null, () => { gone++; closed.Cancel(); });
                Assert.Equal(1, gone);
            }
            Assert.Equal(4, Directory.GetFiles(cache).Length);
        }
        [Fact]
        public void DeleteTree_StopsBeforeAProfile_AndTheNextRunEndsIt()
        {
            var storage = new Storage(root); var old = storage.ProfilePath(Old);
            var deep = MakeSentinel(Path.Combine(old, "Default", "Cache", "Cache_Data"));
            using (var closed = new System.Threading.CancellationTokenSource())
            {
                closed.Cancel();
                ProfileCleanup.DeleteTree(old, closed.Token);
            }
            Assert.True(File.Exists(deep));
            ProfileCleanup.DeleteTree(old, System.Threading.CancellationToken.None);
            Assert.False(Directory.Exists(old));
        }
        // A stop that comes once the tree is listed, before its files go, leaves the whole profile for the next start.
        [Fact]
        public void DeleteTree_StopsAfterTheListing_WhenTheWindowClosesMeanwhile()
        {
            var storage = new Storage(root); var old = storage.ProfilePath(Old);
            var deep = MakeSentinel(Path.Combine(old, "Default", "Cache")); var top = MakeSentinel(old);
            using (var closed = new System.Threading.CancellationTokenSource())
            {
                var listed = false;
                ProfileCleanup.DeleteTree(old, closed.Token, () => { listed = true; closed.Cancel(); });
                Assert.True(listed);
            }
            Assert.True(File.Exists(deep)); Assert.True(File.Exists(top));
        }
        // Closing the window stops the start's cleanup, so the window position written on close is not queued behind
        // deleting whole profile trees; the profiles left go at the next start.
        [Fact]
        public async Task StartCleanup_StopsWhenTheWindowCloses_AndFinishesNextTime()
        {
            var storage = new Storage(root);
            var old = MakeSentinel(storage.ProfilePath(Old)); var oldWeb = MakeSentinel(storage.WebProfilePath(Old));
            storage.SavePreferences(new Preferences { Profile = Active, WebProfile = Active });
            using (var closed = new System.Threading.CancellationTokenSource())
            {
                closed.Cancel();
                await storage.CleanAtStartAsync(Active, Active, closed.Token);
            }
            Assert.True(File.Exists(old)); Assert.True(File.Exists(oldWeb));
            await storage.CleanAtStartAsync(Active, Active);
            Assert.False(File.Exists(old)); Assert.False(File.Exists(oldWeb));
        }
        [Fact]
        public void WebCleanupTakesOnlyOldWebProfiles()
        {
            var storage = new Storage(root);
            var oldWeb = MakeSentinel(storage.WebProfilePath(Old)); var activeWeb = MakeSentinel(storage.WebProfilePath(Active));
            var univer = MakeSentinel(storage.ProfilePath(Old)); var odd = MakeSentinel(Path.Combine(storage.BrowserRoot, "web-notes"));
            storage.CleanOldWebProfiles(Active);
            Assert.False(File.Exists(oldWeb)); Assert.True(File.Exists(activeWeb)); Assert.True(File.Exists(univer)); Assert.True(File.Exists(odd));
        }
        [Fact]
        public void UniverCleanupNeverTakesWebProfiles()
        {
            var storage = new Storage(root); var web = MakeSentinel(storage.WebProfilePath(Old));
            storage.CleanOldProfiles(Active); Assert.True(File.Exists(web));
        }
        [Fact]
        public void JunctionInsideWebProfilePreservesBothProfileAndTarget()
        {
            var storage = new Storage(Path.Combine(root, "app")); var profile = storage.WebProfilePath(Old);
            var own = MakeSentinel(profile); var target = Path.Combine(root, "target"); var foreign = MakeSentinel(target);
            junction = Path.Combine(profile, "nested"); CreateJunction(junction, target);
            storage.CleanOldWebProfiles(Active); Assert.True(File.Exists(own)); Assert.True(File.Exists(foreign));
        }
        private static string MakeSentinel(string folder)
        { Directory.CreateDirectory(folder); var path = Path.Combine(folder, "sentinel.txt"); File.WriteAllText(path, "Isolated regression fixture"); return path; }
        private static void CreateJunction(string path, string target)
        {
            Directory.CreateDirectory(path);
            var substitute = Encoding.Unicode.GetBytes(@"\??\" + Path.GetFullPath(target));
            var print = Encoding.Unicode.GetBytes(Path.GetFullPath(target));
            var buffer = new byte[16 + substitute.Length + 2 + print.Length + 2];
            Array.Copy(BitConverter.GetBytes(0xA0000003u), 0, buffer, 0, 4);
            Array.Copy(BitConverter.GetBytes((ushort)(buffer.Length - 8)), 0, buffer, 4, 2);
            Array.Copy(BitConverter.GetBytes((ushort)substitute.Length), 0, buffer, 10, 2);
            Array.Copy(BitConverter.GetBytes((ushort)(substitute.Length + 2)), 0, buffer, 12, 2);
            Array.Copy(BitConverter.GetBytes((ushort)print.Length), 0, buffer, 14, 2);
            Array.Copy(substitute, 0, buffer, 16, substitute.Length); Array.Copy(print, 0, buffer, 18 + substitute.Length, print.Length);
            using (var handle = CreateFile(path, 0x40000000, 3, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero))
            {
                int returned;
                if (handle.IsInvalid || !DeviceIoControl(handle, 0x900A4, buffer, buffer.Length, IntPtr.Zero, 0, out returned, IntPtr.Zero))
                    throw new Win32Exception(Marshal.GetLastWin32Error());
            }
        }
        public void Dispose()
        {
            var expected = Path.GetFullPath(Path.Combine(Path.GetTempPath(), "Univer.Desktop.UnitTests")) + Path.DirectorySeparatorChar;
            if (!Path.GetFullPath(root).StartsWith(expected, StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException("Unexpected fixture path");
            // Remove only our verified junction, without recursive traversal, before deleting the fixture tree.
            if (junction != null && Directory.Exists(junction)) Directory.Delete(junction, false);
            if (Directory.Exists(root)) Directory.Delete(root, true);
        }
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern SafeFileHandle CreateFile(string path, uint access, uint share, IntPtr security, uint creation, uint flags, IntPtr template);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool DeviceIoControl(SafeFileHandle handle, uint code, byte[] input, int inputLength, IntPtr output, int outputLength, out int returned, IntPtr overlapped);
    }
}
