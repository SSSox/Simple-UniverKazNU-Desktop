using System;
using System.Security.Cryptography;

namespace Univer.Desktop.Core
{
    // Checks the release author's own RSA-SHA256 signature of the installer file (the public key is built into
    // the app, the private key stays offline and is used by scripts/sign-release.ps1). The SHA-256 comes from the
    // update download itself, so one signature covers both the installer bytes and the checksum file. This
    // anchors updates for unsigned builds without an Authenticode certificate; a signed build still checks its
    // publisher in Publisher.SameApp as well.
    internal static class ReleaseSignature
    {
        public const string PublicKeyXml = "<RSAKeyValue><Modulus>zll4UrlZXK87B7wutgAkmrFINfFRERu/glLBUfVMYDWQQFLoSCWT0VJ0zrAjVwl+xTE1XmaCCYUQZGVQrbuDYWqmunb3e9fD0x3JNsDRcoGXz3oq0F+Tb1vKBjw7t7ES5fXF8y+cr2AhhDj9/748QRZ2CzgJ56wpZ3877goSkNkd6eYSn0Xsyo6ARBFdd6jK9pUeHCortpomAQ1xFLWXEYYffm97Vv6YpavILY2/DA8Hf7fR6NAP+KUoMM37HhE706XkZsfdzKSiNElyExVPfw0ROsUv38th0ek5XNXgt9C/TYLhCz79iNHakws8mYfluzHzqhryWRUlwXD0iQncyQ==</Modulus><Exponent>AQAB</Exponent></RSAKeyValue>";

        public static bool VerifyInstaller(string sha256Hex, byte[] signature)
        {
            return Verify(sha256Hex, signature, PublicKeyXml);
        }

        // sha256Hex: lower- or upper-case hex of the installer's SHA-256; signature: RSASSA-PKCS1-v1_5 SHA-256
        // over the raw 32-byte digest. Any malformed input or an unusable key simply fails closed.
        public static bool Verify(string sha256Hex, byte[] signature, string publicKeyXml)
        {
            var hash = Hash(sha256Hex);
            if (hash == null || signature == null || signature.Length == 0 || string.IsNullOrEmpty(publicKeyXml)) return false;
            try
            {
                using (var rsa = new RSACryptoServiceProvider())
                {
                    rsa.PersistKeyInCsp = false;
                    rsa.FromXmlString(publicKeyXml);
                    return rsa.VerifyHash(hash, CryptoConfig.MapNameToOID("SHA256"), signature);
                }
            }
            catch (CryptographicException) { return false; }
            catch (FormatException) { return false; }
            catch (System.Security.XmlSyntaxException) { return false; }
            catch (ArgumentException) { return false; }
        }

        private static byte[] Hash(string sha256Hex)
        {
            if (sha256Hex == null || sha256Hex.Length != 64) return null;
            var bytes = new byte[32];
            for (var i = 0; i < bytes.Length; i++)
            {
                var high = HexValue(sha256Hex[i * 2]);
                var low = HexValue(sha256Hex[i * 2 + 1]);
                if (high < 0 || low < 0) return null;
                bytes[i] = (byte)((high << 4) | low);
            }
            return bytes;
        }

        private static int HexValue(char c)
        {
            if (c >= '0' && c <= '9') return c - '0';
            if (c >= 'a' && c <= 'f') return c - 'a' + 10;
            if (c >= 'A' && c <= 'F') return c - 'A' + 10;
            return -1;
        }
    }
}
