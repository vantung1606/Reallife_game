using Dapper;
using Npgsql;
using Realm.Api.Common;

namespace Realm.Api.Auth;

public static class AuthEndpoints
{
    public sealed record RegisterRequest(string? Username, string? Email, string? Password);
    public sealed record LoginRequest(string? Identifier, string? Password);
    public sealed record RefreshRequest(string? RefreshToken);
    public sealed record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);
    public sealed record DeleteAccountRequest(string? Password);
    public sealed record ForgotRequest(string? Email);
    public sealed record ResetRequest(string? Token, string? NewPassword);
    public sealed record ProfileRequest(string? DisplayName, string? Bio);
    private sealed record Account { public Guid Id { get; init; } public string Username { get; init; } = ""; public string Email { get; init; } = ""; public string DisplayName { get; init; } = ""; public string Bio { get; init; } = ""; public int MaxCharacters { get; init; } }

    private static ClientInfo Client(HttpContext http) => new(http.Ip(), http.Request.Headers.UserAgent.ToString());
    private static string Need(string? value, string name) => value is { Length: > 0 and <= 512 } ? value : throw AppException.Invalid($"'{name}' is required.");

    public static void MapAuth(this RouteGroupBuilder api)
    {
        var auth = api.MapGroup("/auth").AllowAnonymous().AddEndpointFilter(async (context, next) =>
        {
            var services = context.HttpContext.RequestServices;
            await services.GetRequiredService<RateLimiter>().EnsureAsync("auth:" + ((RouteEndpoint)context.HttpContext.GetEndpoint()!).RoutePattern.RawText, context.HttpContext.RateLimitSubject(), services.GetRequiredService<Settings>().AuthRequestsPerMinute);
            return await next(context);
        });
        auth.MapPost("/register", async (RegisterRequest r, AuthService s, HttpContext h) => Reply.Created(await s.RegisterAsync(Need(r.Username, "username"), Need(r.Email, "email"), Need(r.Password, "password"), Client(h))));
        auth.MapPost("/login", async (LoginRequest r, AuthService s, HttpContext h) => Reply.Ok(await s.LoginAsync(Need(r.Identifier, "identifier"), Need(r.Password, "password"), Client(h))));
        auth.MapPost("/refresh", async (RefreshRequest r, AuthService s, HttpContext h) => Reply.Ok(await s.RefreshAsync(Need(r.RefreshToken, "refreshToken"), Client(h))));
        auth.MapPost("/forgot-password", (ForgotRequest r, AuthService s) => { s.RequestReset(Need(r.Email, "email")); return Reply.Ok(null); });
        auth.MapPost("/reset-password", async (ResetRequest r, AuthService s, HttpContext h) => { await s.ResetPasswordAsync(Need(r.Token, "token"), Need(r.NewPassword, "newPassword"), Client(h)); return Reply.Ok(null); });

        api.MapPost("/auth/logout", async (AuthService s, HttpContext h) => { await s.LogoutAsync(h.User.UserId(), h.User.SessionId()); return Reply.Ok(null); });
        api.MapPost("/auth/change-password", async (ChangePasswordRequest r, AuthService s, RateLimiter limiter, HttpContext h) =>
        {
            await limiter.EnsureAsync("change-password", h.User.UserId().ToString(), 5);
            await s.ChangePasswordAsync(h.User.UserId(), h.User.SessionId(), Need(r.CurrentPassword, "currentPassword"), Need(r.NewPassword, "newPassword"), Client(h));
            return Reply.Ok(null);
        });
        api.MapPost("/auth/delete-account", async (DeleteAccountRequest r, AuthService s, RateLimiter limiter, HttpContext h) =>
        {
            await limiter.EnsureAsync("delete-account", h.User.UserId().ToString(), 5);
            await s.DeleteAccountAsync(h.User.UserId(), Need(r.Password, "password"), Client(h));
            return Reply.Ok(null);
        });
        api.MapGet("/account", async (NpgsqlDataSource source, HttpContext h) => { await using var db = await source.OpenConnectionAsync(); return Reply.Ok(await LoadAsync(db, h.User.UserId())); });
        api.MapPatch("/account/profile", async (ProfileRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            var name = r.DisplayName?.Trim();
            if (name is { Length: 0 or > 40 }) throw AppException.Invalid("Display name must be 1-40 characters.");
            if (r.Bio is { Length: > 500 }) throw AppException.Invalid("Bio must be at most 500 characters.");
            await using var db = await source.OpenConnectionAsync();
            await db.ExecuteAsync("UPDATE player_profiles SET display_name = coalesce(@name, display_name), bio = coalesce(@Bio, bio) WHERE user_id = @id", new { name, r.Bio, id = h.User.UserId() });
            return Reply.Ok(await LoadAsync(db, h.User.UserId()));
        });
    }

    private static Task<Account> LoadAsync(NpgsqlConnection db, Guid id) => db.QuerySingleAsync<Account>("""
        SELECT u.id, u.username::text, u.email::text, p.display_name, p.bio, p.max_characters::int FROM users u JOIN player_profiles p ON p.user_id = u.id WHERE u.id = @id
        """, new { id });
}
