using System.Text;
using Realm.Domain;

namespace Realm.Api.Common;

public sealed record Settings(
    string Database, string? Redis, string? MailDirectory, string JwtKey, string InternalKey, string SmtpHost, int SmtpPort, string MailFrom,
    bool SmtpTls, string? SmtpUser, string? SmtpPassword, string[] TrustedProxies, string AddressHeader,
    int RequestsPerMinute, int AuthRequestsPerMinute)
{
    public const string Issuer = "realm-api", Audience = "realm-client";
    public static readonly TimeSpan AccessLifetime = TimeSpan.FromMinutes(10), SessionLifetime = TimeSpan.FromDays(30);

    /// <summary>On a hosting service only DATABASE_URL is known; anything set explicitly still wins.</summary>
    public static void AddHosted(IConfigurationManager c)
    {
        if (c["Realm:Database"] is { Length: > 0 } || c["DATABASE_URL"] is not { Length: > 0 } url) return;
        var host = HostedDatabase.Parse(url); var values = new Dictionary<string, string?> { ["Realm:Database"] = host.AppConnection, ["Realm:JwtKey"] = host.Key("jwt"), ["Realm:InternalKey"] = host.Key("internal"), ["Realm:MailFrom"] = "no-reply@realm.local" };
        // Without a mail server, letters are only written to a file on the server: nobody receives them.
        if (c["Realm:SmtpHost"] is not { Length: > 0 }) values["Realm:MailDirectory"] = Path.Combine(Path.GetTempPath(), "realm-mail");
        // Railway's proxies reach the server from this range; without it all players would share one rate limit.
        if (c["RAILWAY_ENVIRONMENT"] is { Length: > 0 }) {
            values["Realm:TrustedProxies"] = "100.64.0.0/10";
            // Railway writes this header itself on every request. With Cloudflare in front it names the player, where X-Forwarded-For names Cloudflare.
            values["Realm:AddressHeader"] = "X-Real-IP";
        }
        foreach (var (key, value) in values) if (c[key] is not { Length: > 0 }) c[key] = value;
    }

    /// <summary>Fails at startup, not at first use, when a secret is missing or weak.</summary>
    public static Settings Load(IConfiguration c)
    {
        string Require(string key) => c[key] is { Length: > 0 } v ? v : throw new InvalidOperationException($"Configuration '{key}' is required.");
        string Secret(string key) => Require(key) is var v && Encoding.UTF8.GetByteCount(v) >= 32 ? v : throw new InvalidOperationException($"'{key}' must be at least 32 bytes.");
        return new(Require("Realm:Database"), c["Realm:Redis"], c["Realm:MailDirectory"], Secret("Realm:JwtKey"), Secret("Realm:InternalKey"),
            c["Realm:MailDirectory"] is { Length: > 0 } ? "" : Require("Realm:SmtpHost"), c.GetValue("Realm:SmtpPort", 1025), Require("Realm:MailFrom"),
            c.GetValue("Realm:SmtpTls", false), c["Realm:SmtpUser"], c["Realm:SmtpPassword"],
            (c["Realm:TrustedProxies"] ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries),
            c["Realm:AddressHeader"] is { Length: > 0 } header ? header : "X-Forwarded-For",
            c.GetValue("Realm:RequestsPerMinute", 300), c.GetValue("Realm:AuthRequestsPerMinute", 10));
    }
}
