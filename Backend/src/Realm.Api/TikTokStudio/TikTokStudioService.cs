using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Realm.Api.TikTokStudio;

public sealed record TikTokConfigStatus(
    bool Configured,
    string RedirectUri,
    string Scopes,
    string[] MissingConfig);

public sealed record TikTokProfile(
    string OpenId,
    string DisplayName,
    string AvatarUrl,
    string Username);

public sealed record TikTokCreatorInfo(
    string CreatorAvatarUrl,
    string CreatorUsername,
    string CreatorNickname,
    string[] PrivacyLevelOptions,
    bool CommentDisabled,
    bool DuetDisabled,
    bool StitchDisabled,
    int MaxVideoPostDurationSec);

public sealed record TikTokSessionView(
    bool Connected,
    TikTokConfigStatus Config,
    TikTokProfile? Profile,
    TikTokCreatorInfo? CreatorInfo,
    string[] Scopes,
    string? Warning);

public sealed record TikTokPublishOptions(
    string Mode,
    string Caption,
    string? PrivacyLevel,
    bool AllowComment,
    bool AllowDuet,
    bool AllowStitch,
    bool BrandContentToggle,
    bool BrandOrganicToggle);

public sealed record TikTokPublishResult(
    string PublishId,
    string Mode,
    string Status);

public sealed record TikTokStatusResult(
    string PublishId,
    string Status,
    string? FailReason,
    string[] PublicPostIds);

internal sealed class PendingOAuthState
{
    public required DateTimeOffset CreatedAt { get; init; }
}

internal sealed class TikTokSession
{
    public required string AccessToken { get; set; }
    public string? RefreshToken { get; set; }
    public required DateTimeOffset ExpiresAt { get; set; }
    public required string OpenId { get; set; }
    public required string[] Scopes { get; set; }
    public TikTokProfile? Profile { get; set; }
    public TikTokCreatorInfo? CreatorInfo { get; set; }
    public required DateTimeOffset UpdatedAt { get; set; }
    public readonly SemaphoreSlim Gate = new(1, 1);
}

public sealed class TikTokApiException(string message, int statusCode = 400, string? code = null) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
    public string? Code { get; } = code;
}

/// <summary>
/// Server-side TikTok Login Kit &amp; Content Posting API v2 integration for https://realm.uno/tiktok-studio.
/// All client secrets and OAuth tokens remain strictly in server memory; browsers only receive an opaque HttpOnly session ID.
/// </summary>
public sealed class TikTokStudioService
{
    public const string SessionCookieName = "realm_tt_sid";
    public const long MaxUploadBytes = 50L * 1024 * 1024;
    private static readonly TimeSpan StateTtl = TimeSpan.FromMinutes(10);
    private static readonly TimeSpan SessionTtl = TimeSpan.FromHours(24);
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(90) };

    private readonly string _clientKey;
    private readonly string _clientSecret;
    private readonly string _redirectUri;
    private readonly string _scopes;
    private readonly string _apiBase;
    private readonly ConcurrentDictionary<string, PendingOAuthState> _states = new();
    private readonly ConcurrentDictionary<string, TikTokSession> _sessions = new();

    public TikTokStudioService(IConfiguration configuration)
    {
        _clientKey = (configuration["TIKTOK_CLIENT_KEY"] ?? configuration["TikTok:ClientKey"] ?? "").Trim();
        _clientSecret = (configuration["TIKTOK_CLIENT_SECRET"] ?? configuration["TikTok:ClientSecret"] ?? "").Trim();
        _redirectUri = (configuration["TIKTOK_REDIRECT_URI"] ?? configuration["TikTok:RedirectUri"] ?? "https://realm.uno/tiktok-studio/callback").Trim();
        _scopes = (configuration["TIKTOK_SCOPES"] ?? configuration["TikTok:Scopes"] ?? "user.info.basic,video.publish,video.upload").Trim();
        _apiBase = (configuration["TIKTOK_API_BASE"] ?? configuration["TikTok:ApiBase"] ?? "https://open.tiktokapis.com").Trim().TrimEnd('/');
    }

    public TikTokConfigStatus GetConfigStatus()
    {
        var missing = new List<string>();
        if (string.IsNullOrEmpty(_clientKey)) missing.Add("TIKTOK_CLIENT_KEY");
        if (string.IsNullOrEmpty(_clientSecret)) missing.Add("TIKTOK_CLIENT_SECRET");
        return new TikTokConfigStatus(missing.Count == 0, _redirectUri, _scopes, [.. missing]);
    }

    public string BuildAuthorizeUrl()
    {
        var cfg = GetConfigStatus();
        if (!cfg.Configured)
            throw new TikTokApiException($"TikTok credentials are not configured on the server ({string.Join(", ", cfg.MissingConfig)}).", 503, "not_configured");

        PruneExpired();
        var state = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        _states[state] = new PendingOAuthState { CreatedAt = DateTimeOffset.UtcNow };

        var query = new StringBuilder();
        query.Append("client_key=").Append(Uri.EscapeDataString(_clientKey));
        query.Append("&response_type=code");
        query.Append("&scope=").Append(Uri.EscapeDataString(_scopes));
        query.Append("&redirect_uri=").Append(Uri.EscapeDataString(_redirectUri));
        query.Append("&state=").Append(Uri.EscapeDataString(state));
        return $"https://www.tiktok.com/v2/auth/authorize/?{query}";
    }

    public async Task<string> HandleCallbackAsync(string? code, string? state, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(state) || !_states.TryRemove(state, out var pending))
            throw new TikTokApiException("Invalid or expired OAuth state parameter. Please restart login.", 400, "invalid_state");

        if (DateTimeOffset.UtcNow - pending.CreatedAt > StateTtl)
            throw new TikTokApiException("OAuth login request timed out. Please try again.", 400, "expired_state");

        if (string.IsNullOrWhiteSpace(code))
            throw new TikTokApiException("Missing authorization code from TikTok.", 400, "missing_code");

        var cfg = GetConfigStatus();
        if (!cfg.Configured)
            throw new TikTokApiException("TikTok credentials are missing on the server.", 503, "not_configured");

        using var form = new FormUrlEncodedContent([
            new("client_key", _clientKey),
            new("client_secret", _clientSecret),
            new("code", code.Trim()),
            new("grant_type", "authorization_code"),
            new("redirect_uri", _redirectUri)
        ]);

        using var res = await Http.PostAsync($"{_apiBase}/v2/oauth/token/", form, ct);
        using var doc = await ReadJsonAsync(res, ct);
        var root = doc.RootElement;

        if (!res.IsSuccessStatusCode || root.TryGetProperty("error", out var errProp) && errProp.ValueKind == JsonValueKind.String && errProp.GetString() is { Length: > 0 } errStr)
        {
            var desc = root.TryGetProperty("error_description", out var d) ? d.GetString() : null;
            throw new TikTokApiException(desc ?? $"TikTok token exchange failed (HTTP {(int)res.StatusCode}).", 400, "token_exchange_failed");
        }

        var accessToken = root.GetProperty("access_token").GetString() ?? throw new TikTokApiException("TikTok did not return access_token.", 502);
        var refreshToken = root.TryGetProperty("refresh_token", out var rt) ? rt.GetString() : null;
        var openId = root.TryGetProperty("open_id", out var oi) ? oi.GetString() ?? "" : "";
        var expiresIn = root.TryGetProperty("expires_in", out var ei) && ei.TryGetInt32(out var secs) ? Math.Max(60, secs - 120) : 3600;
        var scopeStr = root.TryGetProperty("scope", out var sc) ? sc.GetString() ?? _scopes : _scopes;
        var scopes = scopeStr.Split([',', ' '], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        var session = new TikTokSession
        {
            AccessToken = accessToken,
            RefreshToken = refreshToken,
            ExpiresAt = DateTimeOffset.UtcNow.AddSeconds(expiresIn),
            OpenId = openId,
            Scopes = scopes,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        try { session.Profile = await FetchUserInfoAsync(session.AccessToken, ct); } catch { /* fallback to creator_info below */ }
        try { session.CreatorInfo = await FetchCreatorInfoAsync(session.AccessToken, ct); } catch { /* handled when loading /me */ }

        if (session.Profile is null && session.CreatorInfo is { } ci)
        {
            session.Profile = new TikTokProfile(session.OpenId, ci.CreatorNickname, ci.CreatorAvatarUrl, ci.CreatorUsername);
        }

        PruneExpired();
        var sid = Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
        _sessions[sid] = session;
        return sid;
    }

    public async Task<TikTokSessionView> GetSessionViewAsync(string? sid, CancellationToken ct)
    {
        var cfg = GetConfigStatus();
        if (string.IsNullOrEmpty(sid) || !_sessions.TryGetValue(sid, out var session))
            return new TikTokSessionView(false, cfg, null, null, [], null);

        if (DateTimeOffset.UtcNow - session.UpdatedAt > SessionTtl)
        {
            _sessions.TryRemove(sid, out _);
            return new TikTokSessionView(false, cfg, null, null, [], null);
        }

        string? warning = null;
        var token = await EnsureFreshTokenAsync(session, ct);
        try { session.Profile = await FetchUserInfoAsync(token, ct); } catch (Exception ex) { warning ??= ex.Message; }
        try { session.CreatorInfo = await FetchCreatorInfoAsync(token, ct); } catch (Exception ex) { warning ??= ex.Message; }

        if (session.CreatorInfo is { } ci)
        {
            session.Profile = session.Profile is null
                ? new TikTokProfile(session.OpenId, ci.CreatorNickname, ci.CreatorAvatarUrl, ci.CreatorUsername)
                : session.Profile with { Username = ci.CreatorUsername, DisplayName = string.IsNullOrWhiteSpace(session.Profile.DisplayName) ? ci.CreatorNickname : session.Profile.DisplayName, AvatarUrl = string.IsNullOrWhiteSpace(session.Profile.AvatarUrl) ? ci.CreatorAvatarUrl : session.Profile.AvatarUrl };
        }

        session.UpdatedAt = DateTimeOffset.UtcNow;
        return new TikTokSessionView(true, cfg, session.Profile, session.CreatorInfo, session.Scopes, warning);
    }

    public async Task<TikTokPublishResult> PublishVideoAsync(
        string? sid,
        byte[] videoBytes,
        string contentType,
        TikTokPublishOptions options,
        CancellationToken ct)
    {
        var session = RequireSession(sid);
        if (videoBytes.Length == 0 || videoBytes.Length > MaxUploadBytes)
            throw new TikTokApiException("Video size must be between 1 byte and 50 MB.", 400, "invalid_file_size");

        var mode = options.Mode == "inbox" ? "inbox" : "direct";
        var token = await EnsureFreshTokenAsync(session, ct);

        object payload;
        string initPath;

        if (mode == "inbox")
        {
            initPath = "/v2/post/publish/inbox/video/init/";
            payload = new
            {
                source_info = new
                {
                    source = "FILE_UPLOAD",
                    video_size = videoBytes.LongLength,
                    chunk_size = videoBytes.LongLength,
                    total_chunk_count = 1
                }
            };
        }
        else
        {
            if (options.Caption.Length > 2200)
                throw new TikTokApiException("Caption exceeds TikTok's 2,200 character limit.", 400, "caption_too_long");

            var creator = session.CreatorInfo ?? await FetchCreatorInfoAsync(token, ct);
            session.CreatorInfo = creator;

            if (string.IsNullOrWhiteSpace(options.PrivacyLevel))
                throw new TikTokApiException("Please select a privacy level before publishing.", 400, "privacy_required");

            if (!creator.PrivacyLevelOptions.Contains(options.PrivacyLevel, StringComparer.Ordinal))
                throw new TikTokApiException("Selected privacy level is not allowed for this TikTok account.", 400, "privacy_not_allowed");

            if (options.BrandContentToggle && options.PrivacyLevel == "SELF_ONLY")
                throw new TikTokApiException("Branded content cannot be set to Private (SELF_ONLY).", 400, "branded_content_private");

            var disableComment = creator.CommentDisabled || !options.AllowComment;
            var disableDuet = creator.DuetDisabled || !options.AllowDuet;
            var disableStitch = creator.StitchDisabled || !options.AllowStitch;

            initPath = "/v2/post/publish/video/init/";
            payload = new
            {
                post_info = new
                {
                    title = options.Caption.Trim(),
                    privacy_level = options.PrivacyLevel,
                    disable_comment = disableComment,
                    disable_duet = disableDuet,
                    disable_stitch = disableStitch,
                    brand_content_toggle = options.BrandContentToggle,
                    brand_organic_toggle = options.BrandOrganicToggle
                },
                source_info = new
                {
                    source = "FILE_UPLOAD",
                    video_size = videoBytes.LongLength,
                    chunk_size = videoBytes.LongLength,
                    total_chunk_count = 1
                }
            };
        }

        using var initDoc = await PostTikTokJsonAsync(initPath, token, payload, ct);
        var dataEl = initDoc.RootElement.GetProperty("data");
        var publishId = dataEl.GetProperty("publish_id").GetString() ?? throw new TikTokApiException("TikTok did not return publish_id.", 502);
        var uploadUrl = dataEl.GetProperty("upload_url").GetString() ?? throw new TikTokApiException("TikTok did not return upload_url.", 502);

        using var putReq = new HttpRequestMessage(HttpMethod.Put, uploadUrl)
        {
            Content = new ByteArrayContent(videoBytes)
        };
        putReq.Content.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        putReq.Content.Headers.ContentLength = videoBytes.LongLength;
        putReq.Content.Headers.ContentRange = new ContentRangeHeaderValue(0, videoBytes.LongLength - 1, videoBytes.LongLength);

        using var putRes = await Http.SendAsync(putReq, ct);
        if ((int)putRes.StatusCode is not (200 or 201 or 206))
        {
            var body = await putRes.Content.ReadAsStringAsync(ct);
            throw new TikTokApiException($"Video upload failed (HTTP {(int)putRes.StatusCode}): {body[..Math.Min(body.Length, 200)]}", 502, "upload_failed");
        }

        return new TikTokPublishResult(publishId, mode, "PROCESSING_UPLOAD");
    }

    public async Task<TikTokStatusResult> CheckStatusAsync(string? sid, string publishId, CancellationToken ct)
    {
        var session = RequireSession(sid);
        if (string.IsNullOrWhiteSpace(publishId) || publishId.Length > 200)
            throw new TikTokApiException("Invalid publish_id.", 400);

        var token = await EnsureFreshTokenAsync(session, ct);
        using var doc = await PostTikTokJsonAsync("/v2/post/publish/status/fetch/", token, new { publish_id = publishId }, ct);
        var d = doc.RootElement.GetProperty("data");
        var status = d.TryGetProperty("status", out var st) ? st.GetString() ?? "UNKNOWN" : "UNKNOWN";
        var failReason = d.TryGetProperty("fail_reason", out var fr) && fr.ValueKind == JsonValueKind.String ? fr.GetString() : null;
        var postIds = new List<string>();
        if (d.TryGetProperty("publicaly_available_post_id", out var arr) && arr.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in arr.EnumerateArray())
            {
                if (item.ValueKind == JsonValueKind.String && item.GetString() is { Length: > 0 } id) postIds.Add(id);
                else if (item.ValueKind == JsonValueKind.Number) postIds.Add(item.GetRawText());
            }
        }
        return new TikTokStatusResult(publishId, status, failReason, [.. postIds]);
    }

    public void Logout(string? sid)
    {
        if (!string.IsNullOrEmpty(sid)) _sessions.TryRemove(sid, out _);
    }

    public bool IsConnected(string? sid)
    {
        PruneExpired();
        return !string.IsNullOrEmpty(sid)
            && _sessions.TryGetValue(sid, out var session)
            && DateTimeOffset.UtcNow - session.UpdatedAt <= SessionTtl;
    }

    private TikTokSession RequireSession(string? sid)
    {
        if (string.IsNullOrEmpty(sid) || !_sessions.TryGetValue(sid, out var session))
            throw new TikTokApiException("Please connect your TikTok account first.", 401, "not_connected");
        if (DateTimeOffset.UtcNow - session.UpdatedAt > SessionTtl)
        {
            _sessions.TryRemove(sid, out _);
            throw new TikTokApiException("TikTok session expired. Please reconnect your account.", 401, "session_expired");
        }
        return session;
    }

    private async Task<string> EnsureFreshTokenAsync(TikTokSession session, CancellationToken ct)
    {
        if (session.ExpiresAt > DateTimeOffset.UtcNow) return session.AccessToken;
        if (string.IsNullOrEmpty(session.RefreshToken)) return session.AccessToken;

        await session.Gate.WaitAsync(ct);
        try
        {
            if (session.ExpiresAt > DateTimeOffset.UtcNow) return session.AccessToken;
            using var form = new FormUrlEncodedContent([
                new("client_key", _clientKey),
                new("client_secret", _clientSecret),
                new("grant_type", "refresh_token"),
                new("refresh_token", session.RefreshToken)
            ]);
            using var res = await Http.PostAsync($"{_apiBase}/v2/oauth/token/", form, ct);
            using var doc = await ReadJsonAsync(res, ct);
            var root = doc.RootElement;
            if (!res.IsSuccessStatusCode || !root.TryGetProperty("access_token", out var at))
                throw new TikTokApiException("TikTok session expired. Please reconnect your account.", 401, "session_expired");

            session.AccessToken = at.GetString()!;
            if (root.TryGetProperty("refresh_token", out var rt) && rt.GetString() is { Length: > 0 } nextRt) session.RefreshToken = nextRt;
            var expiresIn = root.TryGetProperty("expires_in", out var ei) && ei.TryGetInt32(out var secs) ? Math.Max(60, secs - 120) : 3600;
            session.ExpiresAt = DateTimeOffset.UtcNow.AddSeconds(expiresIn);
            return session.AccessToken;
        }
        finally
        {
            session.Gate.Release();
        }
    }

    private async Task<TikTokProfile> FetchUserInfoAsync(string token, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, $"{_apiBase}/v2/user/info/?fields=open_id,avatar_url,display_name");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var res = await Http.SendAsync(req, ct);
        using var doc = await ReadJsonAsync(res, ct);
        ThrowIfTikTokError(res, doc.RootElement, "Failed to load TikTok user profile");
        var u = doc.RootElement.GetProperty("data").GetProperty("user");
        return new TikTokProfile(
            u.TryGetProperty("open_id", out var oi) ? oi.GetString() ?? "" : "",
            u.TryGetProperty("display_name", out var dn) ? dn.GetString() ?? "" : "",
            u.TryGetProperty("avatar_url", out var av) ? av.GetString() ?? "" : "",
            "");
    }

    private async Task<TikTokCreatorInfo> FetchCreatorInfoAsync(string token, CancellationToken ct)
    {
        using var doc = await PostTikTokJsonAsync("/v2/post/publish/creator_info/query/", token, new { }, ct);
        var d = doc.RootElement.GetProperty("data");
        var privacy = new List<string>();
        if (d.TryGetProperty("privacy_level_options", out var pl) && pl.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in pl.EnumerateArray())
                if (item.GetString() is { Length: > 0 } p) privacy.Add(p);
        }
        return new TikTokCreatorInfo(
            d.TryGetProperty("creator_avatar_url", out var av) ? av.GetString() ?? "" : "",
            d.TryGetProperty("creator_username", out var un) ? un.GetString() ?? "" : "",
            d.TryGetProperty("creator_nickname", out var nn) ? nn.GetString() ?? "" : "",
            privacy.Count > 0 ? [.. privacy] : ["SELF_ONLY"],
            d.TryGetProperty("comment_disabled", out var cd) && cd.GetBoolean(),
            d.TryGetProperty("duet_disabled", out var dd) && dd.GetBoolean(),
            d.TryGetProperty("stitch_disabled", out var sd) && sd.GetBoolean(),
            d.TryGetProperty("max_video_post_duration_sec", out var md) && md.TryGetInt32(out var secs) ? secs : 600);
    }

    private async Task<JsonDocument> PostTikTokJsonAsync(string path, string token, object payload, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, $"{_apiBase}{path}")
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var res = await Http.SendAsync(req, ct);
        var doc = await ReadJsonAsync(res, ct);
        try
        {
            ThrowIfTikTokError(res, doc.RootElement, $"TikTok API error ({path})");
            return doc;
        }
        catch
        {
            doc.Dispose();
            throw;
        }
    }

    private static void ThrowIfTikTokError(HttpResponseMessage res, JsonElement root, string fallback)
    {
        if (root.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.Object)
        {
            var code = err.TryGetProperty("code", out var c) ? c.GetString() : null;
            var msg = err.TryGetProperty("message", out var m) ? m.GetString() : null;
            if (!string.IsNullOrEmpty(code) && code != "ok")
                throw new TikTokApiException($"{msg ?? code} ({code})", Math.Max(400, (int)res.StatusCode), code);
        }
        if (!res.IsSuccessStatusCode)
            throw new TikTokApiException($"{fallback} (HTTP {(int)res.StatusCode})", (int)res.StatusCode);
    }

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage res, CancellationToken ct)
    {
        var text = await res.Content.ReadAsStringAsync(ct);
        try { return JsonDocument.Parse(text); }
        catch { return JsonDocument.Parse(JsonSerializer.Serialize(new { error = new { code = "invalid_json", message = text[..Math.Min(text.Length, 200)] } })); }
    }

    private void PruneExpired()
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var kv in _states)
            if (now - kv.Value.CreatedAt > StateTtl) _states.TryRemove(kv.Key, out _);
        foreach (var kv in _sessions)
            if (now - kv.Value.UpdatedAt > SessionTtl) _sessions.TryRemove(kv.Key, out _);

        if (_states.Count > 500)
        {
            foreach (var kv in _states.OrderBy(k => k.Value.CreatedAt).Take(_states.Count - 500))
                _states.TryRemove(kv.Key, out _);
        }
        if (_sessions.Count > 200)
        {
            foreach (var kv in _sessions.OrderBy(k => k.Value.UpdatedAt).Take(_sessions.Count - 200))
                _sessions.TryRemove(kv.Key, out _);
        }
    }
}
