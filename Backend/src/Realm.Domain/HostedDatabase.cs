using System.Security.Cryptography;
using System.Text;

namespace Realm.Domain;

/// <summary>
/// Settings for a hosting service that hands out one administrator address (DATABASE_URL) and nothing else.
/// Every other password and key is derived from that address' random password, so none has to be typed or stored,
/// and all of them change together when the password does.
/// </summary>
public sealed record HostedDatabase(string Host, int Port, string AdminUser, string AdminPassword, string AdminDatabase)
{
    public const string Name = "realm";

    public static HostedDatabase Parse(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var u) || u.Scheme is not ("postgres" or "postgresql") || u.UserInfo.Split(':', 2) is not [{ Length: > 0 } user, var password])
            throw new InvalidOperationException("DATABASE_URL must look like postgresql://user:password@host:port/database.");
        password = Uri.UnescapeDataString(password);
        // Everything else is as strong as this password, so a short one is refused.
        if (password.Length < 16) throw new InvalidOperationException("The password in DATABASE_URL must have at least 16 characters.");
        return new(u.Host, u.Port > 0 ? u.Port : 5432, Uri.UnescapeDataString(user), password, u.AbsolutePath.Trim('/') is { Length: > 0 } name ? Uri.UnescapeDataString(name) : "postgres");
    }

    /// <summary>A key for one purpose. Knowing it reveals neither the password nor the other keys.</summary>
    public string Key(string purpose) => Convert.ToHexStringLower(HKDF.DeriveKey(HashAlgorithmName.SHA256, Encoding.UTF8.GetBytes(AdminPassword), 32, info: Encoding.UTF8.GetBytes("realm/" + purpose)));

    public string AdminConnection => Connection(AdminDatabase, AdminUser, AdminPassword, 2);
    public string OwnerConnection => Connection(Name, "realm_owner", Key("realm_owner"), 4);
    public string AppConnection => Connection(Name, "realm_app", Key("realm_app"), 30) + ";Search Path=realm,public";

    private string Connection(string database, string user, string password, int pool) =>
        new System.Data.Common.DbConnectionStringBuilder { ["Host"] = Host, ["Port"] = Port, ["Database"] = database, ["Username"] = user, ["Password"] = password, ["Maximum Pool Size"] = pool }.ConnectionString;
}
