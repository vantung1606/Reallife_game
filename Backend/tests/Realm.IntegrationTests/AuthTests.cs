using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Realm.IntegrationTests;

[Collection("realm")]
public class AuthTests(RealmFixture realm)
{
    private Task<HttpResponseMessage> Login(string identifier, string password) => realm.App.CreateClient().PostAsJsonAsync("/api/v1/auth/login", new { identifier, password });

    [Fact]
    public async Task Register_login_and_read_account()
    {
        var p = await realm.RegisterAsync();
        await Login(p.Username.ToUpperInvariant(), RealmFixture.Password).DataAsync();
        await Login(p.Email, RealmFixture.Password).DataAsync();
        Assert.Equal(p.Username, (await p.Http.GetAsync("/api/v1/account").DataAsync()).GetProperty("username").GetString());
        Assert.StartsWith("v1$", await RealmFixture.ScalarAsync<string>("SELECT password_hash FROM users WHERE username = $1::citext", p.Username));
    }

    [Fact]
    public async Task Duplicate_username_or_email_is_rejected()
    {
        var p = await realm.RegisterAsync();
        await p.Http.PostAsJsonAsync("/api/v1/auth/register", new { username = p.Username.ToUpperInvariant(), email = "x" + p.Email, password = RealmFixture.Password }).FailsAsync(409, "account_exists");
        await p.Http.PostAsJsonAsync("/api/v1/auth/register", new { username = "x" + p.Username, email = p.Email, password = RealmFixture.Password }).FailsAsync(409, "account_exists");
    }

    [Fact]
    public async Task Five_failures_lock_the_account_even_for_the_right_password()
    {
        var p = await realm.RegisterAsync();
        for (var i = 0; i < 5; i++) await Login(p.Username, "wrong-password").FailsAsync(401, "invalid_credentials");
        await Login(p.Username, RealmFixture.Password).FailsAsync(401, "invalid_credentials");
    }

    [Fact]
    public async Task Parallel_guesses_cannot_outrun_the_lock()
    {
        var p = await realm.RegisterAsync();
        await Task.WhenAll(Enumerable.Range(0, 12).Select(_ => Login(p.Username, "wrong-password")));
        await Login(p.Username, RealmFixture.Password).FailsAsync(401, "invalid_credentials");
    }

    [Fact]
    public async Task Logout_invalidates_the_access_token_immediately()
    {
        var p = await realm.RegisterAsync();
        await p.Http.PostAsync("/api/v1/auth/logout", null).DataAsync();
        await p.Http.GetAsync("/api/v1/account").FailsAsync(401, "unauthorized");
        await p.Http.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = p.RefreshToken }).FailsAsync(401, "invalid_session");
    }

    [Fact]
    public async Task Reusing_a_refresh_token_revokes_the_session()
    {
        var p = await realm.RegisterAsync();
        var next = await p.Http.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = p.RefreshToken }).DataAsync();
        await p.Http.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = p.RefreshToken }).FailsAsync(401, "invalid_session");
        await p.Http.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = next.GetProperty("refreshToken").GetString() }).FailsAsync(401, "invalid_session");
        await p.Http.GetAsync("/api/v1/account").FailsAsync(401, "unauthorized");
    }

    [Fact]
    public async Task Change_password_signs_out_other_sessions()
    {
        var p = await realm.RegisterAsync();
        var other = realm.App.CreateClient();
        other.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", (await Login(p.Username, RealmFixture.Password).DataAsync()).GetProperty("accessToken").GetString());
        await p.Http.PostAsJsonAsync("/api/v1/auth/change-password", new { currentPassword = "wrong-password", newPassword = "another-Pass-77" }).FailsAsync(403, "invalid_credentials");
        await p.Http.PostAsJsonAsync("/api/v1/auth/change-password", new { currentPassword = RealmFixture.Password, newPassword = "another-Pass-77" }).DataAsync();
        await other.GetAsync("/api/v1/account").FailsAsync(401, "unauthorized");
        await p.Http.GetAsync("/api/v1/account").DataAsync();
        await Login(p.Username, RealmFixture.Password).FailsAsync(401, "invalid_credentials");
    }

    [Fact]
    public async Task Password_reset_works_once_and_hides_unknown_emails()
    {
        var p = await realm.RegisterAsync();
        await p.Http.PostAsJsonAsync("/api/v1/auth/forgot-password", new { email = "nobody@test.local" }).DataAsync();
        await p.Http.PostAsJsonAsync("/api/v1/auth/forgot-password", new { email = p.Email }).DataAsync();
        for (var i = 0; i < 100 && !realm.Mailbox.LastBody.ContainsKey(p.Email); i++) await Task.Delay(50);
        var token = realm.Mailbox.LastBody[p.Email].Split(": ")[1];
        Assert.False(realm.Mailbox.LastBody.ContainsKey("nobody@test.local"));
        await p.Http.PostAsJsonAsync("/api/v1/auth/reset-password", new { token, newPassword = "brand-New-pass-3" }).DataAsync();
        await p.Http.PostAsJsonAsync("/api/v1/auth/reset-password", new { token, newPassword = "brand-New-pass-4" }).FailsAsync(400, "invalid_request");
        await Login(p.Username, "brand-New-pass-3").DataAsync();
    }

    [Theory]
    [InlineData(true, -5)]    // correct key, expired
    [InlineData(false, 5)]    // forged with another key
    public async Task Expired_or_forged_tokens_are_rejected(bool realKey, int minutes)
    {
        var p = await realm.RegisterAsync();
        var original = new JsonWebToken(p.AccessToken);
        var key = realKey ? Environment.GetEnvironmentVariable("Realm__JwtKey")! : new string('k', 64);
        var token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = original.Issuer, Audience = original.Audiences.First(), NotBefore = DateTime.UtcNow.AddHours(-1), IssuedAt = DateTime.UtcNow.AddHours(-1), Expires = DateTime.UtcNow.AddMinutes(minutes),
            Subject = new ClaimsIdentity(original.Claims.Where(c => c.Type is "sub" or "sid")),
            SigningCredentials = new(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)), SecurityAlgorithms.HmacSha256)
        });
        p.Http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        await p.Http.GetAsync("/api/v1/account").FailsAsync(401, "unauthorized");
    }

    [Theory]
    [InlineData("' OR 1=1 --")]
    [InlineData("x'; DROP TABLE users; --")]
    public async Task Sql_injection_in_login_is_plain_text(string identifier)
    {
        await Login(identifier, "whatever-pass").FailsAsync(401, "invalid_credentials");
        Assert.True(await RealmFixture.ScalarAsync<bool>("SELECT to_regclass('realm.users') IS NOT NULL"));
    }

    [Fact]
    public async Task Auth_requests_are_rate_limited()
    {
        await using var limited = realm.CreateApp(3);
        var http = limited.CreateClient();
        var codes = new List<int>();
        // Different spellings of one route share a limit. Eight calls exceed it even across a window boundary.
        string[] spellings = ["/api/v1/auth/refresh", "/api/v1/auth/Refresh", "/API/v1/AUTH/refresh", "/api/v1/auth/refresh/", "/api/v1/auth/reFresh", "/api/V1/auth/refresh", "/api/v1/Auth/refresh", "/api/v1/auth/REFRESH"];
        foreach (var path in spellings) codes.Add((int)(await http.PostAsJsonAsync(path, new { refreshToken = "nope" })).StatusCode);
        Assert.Contains(429, codes);
    }
}
