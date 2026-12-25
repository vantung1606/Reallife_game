using System.Text;

namespace Realm.Api.Common;

public sealed record Settings(
    string Database, string? Redis, string? MailDirectory, string JwtKey, string InternalKey, string SmtpHost, int SmtpPort, string MailFrom,
    bool SmtpTls, string? SmtpUser, string? SmtpPassword, string[] TrustedProxies,
    int RequestsPerMinute, int AuthRequestsPerMinute)
{
    public const string Issuer = "realm-api", Audience = "realm-client";
    public static readonly TimeSpan AccessLifetime = TimeSpan.FromMinutes(10), SessionLifetime = TimeSpan.FromDays(30);

    /// <summary>Fails at startup, not at first use, when a secret is missing or weak.</summary>
    public static Settings Load(IConfiguration c)
    {
        string Require(string key) => c[key] is { Length: > 0 } v ? v : throw new InvalidOperationException($"Configuration '{key}' is required.");
        string Secret(string key) => Require(key) is var v && Encoding.UTF8.GetByteCount(v) >= 32 ? v : throw new InvalidOperationException($"'{key}' must be at least 32 bytes.");
        return new(Require("Realm:Database"), c["Realm:Redis"], c["Realm:MailDirectory"], Secret("Realm:JwtKey"), Secret("Realm:InternalKey"),
            c["Realm:MailDirectory"] is { Length: > 0 } ? "" : Require("Realm:SmtpHost"), c.GetValue("Realm:SmtpPort", 1025), Require("Realm:MailFrom"),
            c.GetValue("Realm:SmtpTls", false), c["Realm:SmtpUser"], c["Realm:SmtpPassword"],
            (c["Realm:TrustedProxies"] ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries),
            c.GetValue("Realm:RequestsPerMinute", 300), c.GetValue("Realm:AuthRequestsPerMinute", 10));
    }
}
