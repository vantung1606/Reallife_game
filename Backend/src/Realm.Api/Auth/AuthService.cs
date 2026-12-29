using System.Security.Claims;
using System.Text;
using Dapper;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using Realm.Api.Common;
using Realm.Domain;

namespace Realm.Api.Auth;

public sealed record TokenPair(string AccessToken, DateTime AccessTokenExpiresAt, string RefreshToken);
public sealed record ClientInfo(string? Ip, string? UserAgent);

public sealed class AuthService(NpgsqlDataSource source, Settings settings, IEmailSender email, ILogger<AuthService> logger)
{
    /// <summary>Wrong passwords for the whole account, from anywhere; and from one address. Only the address is shut out early, so that nobody can lock another person's account.</summary>
    private const int MaxFailures = 40, MaxFromOnePlace = 5;
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<(Guid User, string Ip), (int Count, DateTime Since)> wrong = new();
    private static bool ReserveFrom(Guid user, string ip) { if (wrong.Count > 20_000) wrong.Clear(); var now = DateTime.UtcNow; return wrong.AddOrUpdate((user, ip), (1, now), (_, w) => now - w.Since > TimeSpan.FromMinutes(15) ? (1, now) : (w.Count + 1, w.Since)).Count <= MaxFromOnePlace; }
    private const string LockDuration = "15 minutes";
    private static AppException BadCredentials => new(401, "invalid_credentials", "Username/email or password is incorrect.");
    private static AppException BadSession => new(401, "invalid_session", "The session is no longer valid. Sign in again.");

    private sealed record UserRow { public Guid Id { get; init; } public string Username { get; init; } = ""; public string PasswordHash { get; init; } = ""; public string Status { get; init; } = ""; public string Email { get; init; } = ""; }
    private sealed record TokenRow { public Guid SessionId { get; init; } public Guid UserId { get; init; } public bool Used { get; init; } public bool Valid { get; init; } }

    public async Task<TokenPair> RegisterAsync(string username, string mail, string password, ClientInfo client)
    {
        if (!AccountRules.IsValidUsername(username)) throw AppException.Invalid("Username must be 3-24 letters, digits or underscores.");
        if (!AccountRules.IsValidEmail(mail)) throw AppException.Invalid("Email address is not valid.");
        if (AccountRules.PasswordError(password, username) is { } problem) throw AppException.Invalid(problem);
        var hash = PasswordHashing.Hash(password);
        await using var db = await source.OpenConnectionAsync();
        await using var tx = await db.BeginTransactionAsync();
        Guid id;
        try
        {
            id = await db.ExecuteScalarAsync<Guid>("INSERT INTO users(username, email, password_hash) VALUES (@username::citext, @mail::citext, @hash) RETURNING id", new { username, mail, hash });
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw AppException.Conflict("account_exists", e.ConstraintName == "users_email_key" ? "Email is already registered." : "Username is already taken.");
        }
        await db.ExecuteAsync("INSERT INTO account_security(user_id) VALUES (@id); INSERT INTO player_profiles(user_id, display_name) VALUES (@id, @username)", new { id, username });
        var tokens = await StartSessionAsync(db, id, client);
        await Audit.WriteAsync(db, id, "auth.register", "user", id.ToString(), client.Ip);
        await tx.CommitAsync();
        return tokens;
    }

    public async Task<TokenPair> LoginAsync(string identifier, string password, ClientInfo client)
    {
        await using var db = await source.OpenConnectionAsync();
        var user = await db.QuerySingleOrDefaultAsync<UserRow>("""
            SELECT u.id, u.username::text, u.password_hash, u.status
            FROM users u
            WHERE u.username = @identifier::citext OR u.email = @identifier::citext
            """, new { identifier });
        // The attempt is counted before the password is checked, so a parallel burst gets no extra guesses.
        var allowed = user is not null && ReserveFrom(user.Id, client.Ip ?? "") && await ReserveAttemptAsync(db, user.Id);
        var correct = PasswordHashing.Verify(user?.PasswordHash, password);
        // A locked account gets the same answer as a wrong password, so the lock reveals nothing.
        if (user is null || !allowed || !correct)
        {
            if (user is not null) await Audit.WriteAsync(db, user.Id, "auth.login_failed", "user", user.Id.ToString(), client.Ip);
            throw BadCredentials;
        }
        if (user.Status != "active") throw new AppException(403, "account_disabled", "This account cannot sign in.");
        await using var tx = await db.BeginTransactionAsync();
        // Fails if the password was changed or reset while this login was being verified.
        if (await db.ExecuteScalarAsync<int?>("SELECT 1 FROM users WHERE id = @Id AND password_hash = @PasswordHash AND status = 'active' FOR SHARE", user) is null) throw BadCredentials;
        wrong.TryRemove((user.Id, client.Ip ?? ""), out _);
        await db.ExecuteAsync("UPDATE account_security SET failed_login_count = 0, locked_until = NULL, last_login_at = now() WHERE user_id = @Id", user);
        var tokens = await StartSessionAsync(db, user.Id, client);
        await Audit.WriteAsync(db, user.Id, "auth.login", "user", user.Id.ToString(), client.Ip);
        await tx.CommitAsync();
        return tokens;
    }

    private static async Task<bool> ReserveAttemptAsync(NpgsqlConnection db, Guid id) =>
        await db.ExecuteAsync($"""
            UPDATE account_security SET
              locked_until = CASE WHEN failed_login_count + 1 >= {MaxFailures} THEN now() + interval '{LockDuration}' ELSE locked_until END,
              failed_login_count = CASE WHEN failed_login_count + 1 >= {MaxFailures} THEN 0 ELSE failed_login_count + 1 END
            WHERE user_id = @id AND (locked_until IS NULL OR locked_until <= now())
            """, new { id }) == 1;

    public async Task<TokenPair> RefreshAsync(string refreshToken, ClientInfo client)
    {
        await using var db = await source.OpenConnectionAsync();
        await using var tx = await db.BeginTransactionAsync();
        var hash = Secrets.Hash(refreshToken);
        var row = await db.QuerySingleOrDefaultAsync<TokenRow>("""
            SELECT t.session_id, s.user_id, t.used_at IS NOT NULL AS used,
                   (s.revoked_at IS NULL AND s.expires_at > now() AND u.status = 'active') AS valid
            FROM refresh_tokens t JOIN user_sessions s ON s.id = t.session_id JOIN users u ON u.id = s.user_id
            WHERE t.token_hash = @hash FOR UPDATE OF t
            """, new { hash });
        if (row is not { Valid: true }) throw BadSession;
        if (row.Used)
        {
            await RevokeAsync(db, "id = @SessionId", row, "refresh_token_reuse");
            await Audit.WriteAsync(db, row.UserId, "auth.refresh_reuse", "session", row.SessionId.ToString(), client.Ip);
            await tx.CommitAsync();
            throw BadSession;
        }
        await db.ExecuteAsync("UPDATE refresh_tokens SET used_at = now() WHERE token_hash = @hash", new { hash });
        var tokens = await IssueAsync(db, row.UserId, row.SessionId);
        await tx.CommitAsync();
        return tokens;
    }

    public async Task LogoutAsync(Guid userId, Guid sessionId)
    {
        await using var db = await source.OpenConnectionAsync();
        await RevokeAsync(db, "id = @sessionId", new { sessionId }, "logout");
        await Audit.WriteAsync(db, userId, "auth.logout", "session", sessionId.ToString());
    }

    public async Task ChangePasswordAsync(Guid userId, Guid sessionId, string current, string next, ClientInfo client)
    {
        await using var db = await source.OpenConnectionAsync();
        var user = await db.QuerySingleAsync<UserRow>("SELECT id, username::text, password_hash, status FROM users WHERE id = @userId", new { userId });
        if (!PasswordHashing.Verify(user.PasswordHash, current)) throw new AppException(403, "invalid_credentials", "Current password is incorrect.");
        await using var tx = await db.BeginTransactionAsync();
        await SetPasswordAsync(db, user, next);
        await RevokeAsync(db, "user_id = @userId AND id <> @sessionId", new { userId, sessionId }, "password_changed");
        await Audit.WriteAsync(db, userId, "auth.password_changed", "user", userId.ToString(), client.Ip);
        await tx.CommitAsync();
    }

    public async Task DeleteAccountAsync(Guid userId, string password, ClientInfo client)
    {
        await using var db = await source.OpenConnectionAsync();
        var user = await db.QuerySingleOrDefaultAsync<UserRow>("SELECT id, username::text, password_hash, status FROM users WHERE id = @userId AND status = 'active'", new { userId })
            ?? throw BadSession;
        if (!PasswordHashing.Verify(user.PasswordHash, password)) throw new AppException(403, "invalid_credentials", "Current password is incorrect.");
        await using var tx = await db.BeginTransactionAsync();
        var changed = await db.ExecuteAsync("""
            UPDATE users
            SET status = 'deleted',
                deleted_at = now(),
                username = ('del_' || substr(replace(id::text, '-', ''), 1, 20))::citext,
                email = ('del_' || id::text || '@deleted.invalid')::citext,
                password_hash = '!deleted!'
            WHERE id = @userId AND status = 'active' AND password_hash = @PasswordHash
            """, new { userId, user.PasswordHash });
        if (changed == 0) throw BadSession;
        await db.ExecuteAsync("UPDATE player_profiles SET display_name = 'Người dùng đã xóa', bio = '' WHERE user_id = @userId", new { userId });
        await db.ExecuteAsync("UPDATE characters SET deleted_at = now() WHERE user_id = @userId AND deleted_at IS NULL", new { userId });
        await db.ExecuteAsync("UPDATE password_reset_tokens SET used_at = now() WHERE user_id = @userId AND used_at IS NULL", new { userId });
        await db.ExecuteAsync("UPDATE account_security SET failed_login_count = 0, locked_until = NULL WHERE user_id = @userId", new { userId });
        await RevokeAsync(db, "user_id = @userId", new { userId }, "account_deleted");
        await Audit.WriteAsync(db, userId, "auth.account_deleted", "user", userId.ToString(), client.Ip);
        await tx.CommitAsync();
    }

    /// <summary>Runs in the background: neither the answer nor its timing reveals whether the email is registered.</summary>
    public void RequestReset(string mail) => _ = Task.Run(async () =>
    {
        try { await SendResetAsync(mail); }
        catch (Exception e) { logger.LogError(e, "Password reset could not be processed"); }
    });

    private async Task SendResetAsync(string mail)
    {
        await using var db = await source.OpenConnectionAsync();
        var user = await db.QuerySingleOrDefaultAsync<UserRow>("SELECT id, email::text FROM users WHERE email = @mail::citext AND status = 'active'", new { mail });
        if (user is null) return;
        var token = Secrets.NewToken();
        await db.ExecuteAsync("INSERT INTO password_reset_tokens(token_hash, user_id, expires_at) VALUES (@hash, @Id, now() + interval '30 minutes')", new { hash = Secrets.Hash(token), user.Id });
        // Sent to the stored address, never to the text the caller typed.
        await email.SendAsync(user.Email, "REALM - Khôi phục mật khẩu", $"Mã khôi phục (hiệu lực 30 phút): {token}", CancellationToken.None);
    }

    public async Task ResetPasswordAsync(string token, string next, ClientInfo client)
    {
        await using var db = await source.OpenConnectionAsync();
        await using var tx = await db.BeginTransactionAsync();
        var user = await db.QuerySingleOrDefaultAsync<UserRow>("""
            WITH t AS (UPDATE password_reset_tokens SET used_at = now()
                       WHERE token_hash = @hash AND used_at IS NULL AND expires_at > now() RETURNING user_id)
            SELECT u.id, u.username::text, u.password_hash, u.status FROM users u JOIN t ON t.user_id = u.id WHERE u.status = 'active'
            """, new { hash = Secrets.Hash(token) }) ?? throw AppException.Invalid("The reset code is invalid or has expired.");
        await SetPasswordAsync(db, user, next);
        await db.ExecuteAsync("UPDATE password_reset_tokens SET used_at = now() WHERE user_id = @Id AND used_at IS NULL", user);
        await RevokeAsync(db, "user_id = @Id", user, "password_reset");
        await Audit.WriteAsync(db, user.Id, "auth.password_reset", "user", user.Id.ToString(), client.Ip);
        await tx.CommitAsync();
    }

    public async Task<bool> IsSessionActiveAsync(Guid userId, Guid sessionId)
    {
        await using var db = await source.OpenConnectionAsync();
        return await db.ExecuteScalarAsync<bool>("""
            SELECT EXISTS (SELECT 1 FROM user_sessions s JOIN users u ON u.id = s.user_id
              WHERE s.id = @sessionId AND u.id = @userId AND s.revoked_at IS NULL AND s.expires_at > now() AND u.status = 'active')
            """, new { userId, sessionId });
    }

    private static async Task SetPasswordAsync(NpgsqlConnection db, UserRow user, string next)
    {
        if (AccountRules.PasswordError(next, user.Username) is { } problem) throw AppException.Invalid(problem);
        var changed = await db.ExecuteAsync("UPDATE users SET password_hash = @hash WHERE id = @Id AND password_hash = @PasswordHash", new { hash = PasswordHashing.Hash(next), user.Id, user.PasswordHash });
        if (changed == 0) throw AppException.Conflict("password_changed", "The password was changed by another request. Sign in again.");
        await db.ExecuteAsync("UPDATE account_security SET password_changed_at = now(), failed_login_count = 0, locked_until = NULL WHERE user_id = @Id", user);
    }

    // "filter" is always a constant from this class, never user input.
    private static Task RevokeAsync(NpgsqlConnection db, string filter, object args, string reason)
    {
        var parameters = new DynamicParameters(args);
        parameters.Add("reason", reason);
        return db.ExecuteAsync($"UPDATE user_sessions SET revoked_at = now(), revoke_reason = @reason WHERE revoked_at IS NULL AND {filter}", parameters);
    }

    private async Task<TokenPair> StartSessionAsync(NpgsqlConnection db, Guid userId, ClientInfo client)
    {
        var agent = client.UserAgent is { Length: > 300 } long_ ? long_[..300] : client.UserAgent;
        var sessionId = await db.ExecuteScalarAsync<Guid>("INSERT INTO user_sessions(user_id, ip, user_agent, expires_at) VALUES (@userId, @Ip::inet, @agent, now() + @life) RETURNING id",
            new { userId, client.Ip, agent, life = Settings.SessionLifetime });
        return await IssueAsync(db, userId, sessionId);
    }

    private async Task<TokenPair> IssueAsync(NpgsqlConnection db, Guid userId, Guid sessionId)
    {
        var refresh = Secrets.NewToken();
        await db.ExecuteAsync("INSERT INTO refresh_tokens(token_hash, session_id) VALUES (@hash, @sessionId)", new { hash = Secrets.Hash(refresh), sessionId });
        var roles = await db.QueryAsync<string>("SELECT role_code FROM user_roles WHERE user_id = @userId", new { userId });
        var expires = DateTime.UtcNow.Add(Settings.AccessLifetime);
        var claims = new List<Claim> { new("sub", userId.ToString()), new("sid", sessionId.ToString()) };
        claims.AddRange(roles.Select(r => new Claim("role", r)));
        var access = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = Settings.Issuer, Audience = Settings.Audience, Expires = expires, Subject = new ClaimsIdentity(claims),
            SigningCredentials = new(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.JwtKey)), SecurityAlgorithms.HmacSha256)
        });
        return new(access, expires, refresh);
    }
}
