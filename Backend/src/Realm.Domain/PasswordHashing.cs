using System.Security.Cryptography;

namespace Realm.Domain;

/// <summary>PBKDF2-HMAC-SHA512, 210,000 iterations (OWASP guidance). Format: v1$iterations$salt$hash.</summary>
public static class PasswordHashing
{
    private const int Iterations = 210_000, SaltSize = 16, HashSize = 32;
    private static readonly string Dummy = Hash("unused-value-for-timing");

    public static string Hash(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(SaltSize);
        return $"v1${Iterations}${Convert.ToBase64String(salt)}${Convert.ToBase64String(Derive(password, salt, Iterations))}";
    }

    /// <summary>A null hash (unknown user) costs the same time as a real one, then fails.</summary>
    public static bool Verify(string? storedHash, string password)
    {
        var parts = (storedHash ?? Dummy).Split('$');
        if (parts.Length != 4 || parts[0] != "v1" || !int.TryParse(parts[1], out var iterations)) return false;
        var matches = CryptographicOperations.FixedTimeEquals(Derive(password, Convert.FromBase64String(parts[2]), iterations), Convert.FromBase64String(parts[3]));
        return matches && storedHash is not null;
    }

    private static byte[] Derive(string password, byte[] salt, int iterations) =>
        Rfc2898DeriveBytes.Pbkdf2(password, salt, iterations, HashAlgorithmName.SHA512, HashSize);
}
