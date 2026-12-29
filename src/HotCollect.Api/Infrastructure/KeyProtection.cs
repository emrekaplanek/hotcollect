using System.Security.Cryptography;
using System.Text;
using System.Xml.Linq;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.AspNetCore.DataProtection.XmlEncryption;

namespace HotCollect.Infrastructure;

/// <summary>
/// Encrypts the session key files with AES-256-GCM. The secret comes from configuration, not the data
/// directory, so a copied volume or backup alone cannot be used to forge or read sessions.
/// </summary>
public sealed class KeyProtection
{
    static readonly XNamespace Ns = "http://schemas.asp.net/2015/03/dataProtection";
    readonly byte[] key;
    public KeyProtection(string secret)
    {
        if (secret.Length < 32) throw new InvalidOperationException("DataProtection__KeySecret en az 32 karakter olmalı.");
        key = HKDF.DeriveKey(HashAlgorithmName.SHA256, Encoding.UTF8.GetBytes(secret), 32, info: "HotCollect.KeyRing.v1"u8.ToArray());
    }

    public static void Configure(WebApplicationBuilder builder, DirectoryInfo keys)
    {
        var secret = builder.Configuration["DataProtection:KeySecret"];
        if (string.IsNullOrWhiteSpace(secret))
        {
            if (builder.Environment.IsProduction()) throw new InvalidOperationException("Production için DataProtection__KeySecret gerekli.");
            return;
        }
        var protection = new KeyProtection(secret);
        protection.EncryptExisting(keys);
        builder.Services.AddSingleton(protection);
        builder.Services.Configure<KeyManagementOptions>(o => o.XmlEncryptor = new KeyXmlEncryptor(protection));
    }

    public XElement Encrypt(XElement plain)
    {
        var data = Encoding.UTF8.GetBytes(plain.ToString(SaveOptions.DisableFormatting));
        var nonce = RandomNumberGenerator.GetBytes(12); var tag = new byte[16]; var cipher = new byte[data.Length];
        using (var aes = new AesGcm(key, 16)) aes.Encrypt(nonce, data, cipher, tag);
        CryptographicOperations.ZeroMemory(data);
        return new XElement("encryptedKey", new XAttribute("algorithm", "AES-256-GCM"), Convert.ToBase64String([.. nonce, .. tag, .. cipher]));
    }
    public XElement Decrypt(XElement encrypted)
    {
        var data = Convert.FromBase64String(encrypted.Value); var plain = new byte[data.Length - 28];
        using (var aes = new AesGcm(key, 16)) aes.Decrypt(data.AsSpan(0, 12), data.AsSpan(28), data.AsSpan(12, 16), plain);
        return XElement.Parse(Encoding.UTF8.GetString(plain));
    }

    /// <summary>Key files written before a secret was set are rewritten in place, in the framework's own format.</summary>
    void EncryptExisting(DirectoryInfo keys)
    {
        foreach (var file in keys.EnumerateFiles("key-*.xml").ToArray())
        {
            var document = XDocument.Load(file.FullName);
            var secrets = document.Descendants().Where(e => (bool?)e.Attribute(Ns + "requiresEncryption") == true).ToArray();
            if (secrets.Length == 0) continue;
            foreach (var secret in secrets)
                secret.ReplaceWith(new XElement(Ns + "encryptedSecret", new XAttribute("decryptorType", typeof(KeyXmlDecryptor).AssemblyQualifiedName!), Encrypt(secret)));
            var temporary = file.FullName + ".tmp";
            document.Save(temporary);
            if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(temporary, UnixFileMode.UserRead | UnixFileMode.UserWrite);
            File.Move(temporary, file.FullName, true);
        }
    }
}

public sealed class KeyXmlEncryptor(KeyProtection protection) : IXmlEncryptor
{
    public EncryptedXmlInfo Encrypt(XElement plaintextElement) => new(protection.Encrypt(plaintextElement), typeof(KeyXmlDecryptor));
}
// Created by the framework from the type name stored in each key file.
public sealed class KeyXmlDecryptor(IServiceProvider services) : IXmlDecryptor
{
    public XElement Decrypt(XElement encryptedElement) => services.GetRequiredService<KeyProtection>().Decrypt(encryptedElement);
}
