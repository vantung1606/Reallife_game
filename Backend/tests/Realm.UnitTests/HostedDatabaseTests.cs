using Realm.Domain;

namespace Realm.UnitTests;

public class HostedDatabaseTests
{
    private const string Url = "postgresql://postgres:AbCdEfGhIjKlMnOp%3B%20x@db.internal:6543/railway";

    [Fact]
    public void One_address_gives_separate_stable_secrets()
    {
        var h = HostedDatabase.Parse(Url); Assert.Equal(("db.internal", 6543, "postgres", "AbCdEfGhIjKlMnOp; x", "railway"), (h.Host, h.Port, h.AdminUser, h.AdminPassword, h.AdminDatabase));
        string[] keys = [h.Key("jwt"), h.Key("internal"), h.Key("realm_owner"), h.Key("realm_app")]; Assert.Equal(4, keys.Distinct().Count()); Assert.All(keys, k => Assert.Matches("^[0-9a-f]{64}$", k));
        Assert.Equal(keys[0], HostedDatabase.Parse(Url).Key("jwt")); Assert.NotEqual(keys[0], HostedDatabase.Parse(Url.Replace("AbC", "XbC")).Key("jwt"));
        Assert.DoesNotContain("AbCdEf", h.AppConnection + h.OwnerConnection); Assert.Contains("\"AbCdEfGhIjKlMnOp; x\"", h.AdminConnection);
    }

    [Theory]
    [InlineData("")]
    [InlineData("mysql://a:AbCdEfGhIjKlMnOpQr@h/d")]
    [InlineData("postgresql://h/d")]
    [InlineData("postgresql://postgres:short@h/d")]
    public void Unusable_addresses_are_refused(string url) => Assert.Throws<InvalidOperationException>(() => HostedDatabase.Parse(url));
}
