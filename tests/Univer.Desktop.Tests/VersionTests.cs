using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Xunit;

namespace Univer.Desktop.Tests
{
    // A release bumps the version in three files; the 0.13.0 manifest kept 0.12.1.0 until this test.
    public class VersionTests
    {
        private static string Root()
        {
            for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory != null; directory = directory.Parent)
                if (File.Exists(Path.Combine(directory.FullName, "src", "Univer.Desktop", "Univer.Desktop.csproj"))) return directory.FullName;
            throw new DirectoryNotFoundException("src/Univer.Desktop/Univer.Desktop.csproj");
        }
        private static string ProjectVersion(string root)
        {
            var project = XDocument.Load(Path.Combine(root, "src", "Univer.Desktop", "Univer.Desktop.csproj"));
            return project.Descendants("Version").Select(element => element.Value.Trim()).First(value => value.Length != 0);
        }
        [Fact]
        public void ManifestAndPackageCarryTheProjectVersion()
        {
            var root = Root();
            var version = ProjectVersion(root);
            Assert.Matches(@"^\d+\.\d+\.\d+$", version);
            XNamespace asm = "urn:schemas-microsoft-com:asm.v1";
            var identity = XDocument.Load(Path.Combine(root, "src", "Univer.Desktop", "app.manifest")).Root.Element(asm + "assemblyIdentity");
            Assert.Equal(version + ".0", (string)identity.Attribute("version"));
            var package = File.ReadAllText(Path.Combine(root, "package.json"));
            Assert.Equal(version, Regex.Match(package, "\"version\"\\s*:\\s*\"([^\"]+)\"").Groups[1].Value);
        }

        // The browser extension ships with each release; a fourth part is a fix to the extension alone.
        [Fact]
        public void ExtensionCarriesTheProjectVersion()
        {
            var root = Root();
            var version = ProjectVersion(root);
            var manifest = File.ReadAllText(Path.Combine(root, "src", "Univer.Extension", "manifest.json"));
            var extension = Regex.Match(manifest, "\"version\"\\s*:\\s*\"([^\"]+)\"").Groups[1].Value;
            Assert.Matches(@"^\d+\.\d+\.\d+(\.\d+)?$", extension);
            Assert.Equal(version, string.Join(".", extension.Split('.').Take(3)));
        }

        // BUILD.md promises NU1903 is not suppressed: the Legacy Chromium 109 advisory is real.
        [Fact]
        public void DependencyAuditWarningIsNotSuppressed()
        {
            var root = Root();
            var appDirectory = Path.Combine(root, "src", "Univer.Desktop");
            var files = new List<string> { Path.Combine(appDirectory, "Univer.Desktop.csproj") };
            for (var directory = new DirectoryInfo(appDirectory); directory != null; directory = directory.Parent)
            {
                foreach (var path in Directory.GetFiles(directory.FullName, "Directory.Build.*"))
                    if (!files.Contains(path)) files.Add(path);
                if (string.Equals(directory.FullName.TrimEnd('\\'), root.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase)) break;
            }
            foreach (var file in files)
            {
                var document = XDocument.Load(file);
                foreach (var element in document.Descendants())
                {
                    if (IsWarningSuppression(element.Name.LocalName))
                        AssertNoNu1903Suppression(file, element.Name.LocalName, element.Value);
                    foreach (var attribute in element.Attributes())
                        if (IsWarningSuppression(attribute.Name.LocalName))
                            AssertNoNu1903Suppression(file, attribute.Name.LocalName, attribute.Value);
                }
            }
        }
        private static bool IsWarningSuppression(string name)
        {
            return string.Equals(name, "NoWarn", StringComparison.OrdinalIgnoreCase) || string.Equals(name, "WarningsNotAsErrors", StringComparison.OrdinalIgnoreCase);
        }
        private static void AssertNoNu1903Suppression(string file, string name, string value)
        {
            var tokens = value.Split(new[] { ';', ',', ' ', '\t', '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
            Assert.False(tokens.Any(token => string.Equals(token.Trim(), "NU1903", StringComparison.OrdinalIgnoreCase)),
                Path.GetFileName(file) + " suppresses NU1903 in " + name + ".");
        }
    }
}
