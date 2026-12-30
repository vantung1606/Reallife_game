using Realm.Domain;

namespace Realm.UnitTests;

public class RulesTests
{
    private static readonly AppearanceLimit[] Limits = [new("face.chin", -1, 1, 0), new("body.height_cm", 145, 205, 168), new("body.weight_kg", 40, 150, 62)];

    [Fact]
    public void Appearance_fills_defaults()
    {
        var (values, errors) = AppearanceRules.Resolve(new Dictionary<string, decimal> { ["face.chin"] = 0.5m }, Limits);
        Assert.Empty(errors);
        Assert.Equal(0.5m, values["face.chin"]);
        Assert.Equal(168m, values["body.height_cm"]);
    }

    [Theory]
    [InlineData("face.chin", 1.01)]
    [InlineData("face.chin", -1.01)]
    [InlineData("face.unknown", 0)]
    public void Appearance_rejects_bad_parameters(string key, double value) =>
        Assert.Single(AppearanceRules.Resolve(new Dictionary<string, decimal> { [key] = (decimal)value }, Limits).Errors);

    [Theory]
    [InlineData(205, 40, false)]
    [InlineData(145, 150, false)]
    [InlineData(170, 65, true)]
    public void Appearance_rejects_impossible_proportions(int height, int weight, bool valid) =>
        Assert.Equal(valid, AppearanceRules.Resolve(new Dictionary<string, decimal> { ["body.height_cm"] = height, ["body.weight_kg"] = weight }, Limits).Errors.Count == 0);

    [Theory]
    [InlineData("tung_2k4", true)]
    [InlineData("ab", false)]
    [InlineData("name with space", false)]
    [InlineData("name\n", false)]
    [InlineData("x'; DROP", false)]
    public void Username_format(string value, bool valid) => Assert.Equal(valid, AccountRules.IsValidUsername(value));

    [Theory]
    [InlineData("a@b.vn", true)]
    [InlineData("x<victim@example.com>", false)]
    [InlineData("a@b.vn\n", false)]
    [InlineData("a b@c.vn", false)]
    [InlineData("no-at.example", false)]
    public void Email_must_be_a_plain_address(string value, bool valid) => Assert.Equal(valid, AccountRules.IsValidEmail(value));

    [Theory]
    [InlineData("short", false)]
    [InlineData("ababab", false)]
    [InlineData("aaaaaaaaaaaa", false)]
    [InlineData("my-Player1-pass", false)]
    [InlineData("abc123", true)]
    [InlineData("aabb11", true)]
    [InlineData("correct horse battery", true)]
    public void Password_policy(string value, bool valid) => Assert.Equal(valid, AccountRules.PasswordError(value, "player1") is null);

    [Fact]
    public void Password_hash_is_salted_and_verifiable()
    {
        var hash = PasswordHashing.Hash("correct horse");
        Assert.DoesNotContain("correct", hash);
        Assert.NotEqual(hash, PasswordHashing.Hash("correct horse"));
        Assert.True(PasswordHashing.Verify(hash, "correct horse"));
        Assert.False(PasswordHashing.Verify(hash, "wrong horse"));
        Assert.False(PasswordHashing.Verify(null, "unused-value-for-timing"));
    }

    [Theory]
    [InlineData(10_000, 200, false, 200)]
    [InlineData(149, 200, false, 2)]
    [InlineData(10_000, 200, true, 0)]
    [InlineData(1_000_000_000_000, 5000, false, 500_000_000_000)]
    public void Property_tax(long price, int rate, bool government, long expected) => Assert.Equal(expected, PropertyTax.Calculate(price, rate, government));

    [Fact]
    public void Property_tax_rejects_nonpositive_price() => Assert.Throws<ArgumentOutOfRangeException>(() => PropertyTax.Calculate(0, 200, false));

    [Fact]
    public void Address_query_splits_words_and_escapes_wildcards()
    {
        Assert.Equal(["Đại", "lộ", "NOVA"], AddressQuery.ToTokens("Đại lộ, NOVA"));
        Assert.Equal([@"100\%\_"], AddressQuery.ToTokens("100%_"));
        Assert.Equal(AddressQuery.MaxTokens, AddressQuery.ToTokens(string.Join(' ', Enumerable.Range(0, 50))).Length);
    }
}
