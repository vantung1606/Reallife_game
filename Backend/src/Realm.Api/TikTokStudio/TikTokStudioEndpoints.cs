using Microsoft.AspNetCore.Http.Features;
using Realm.Api.Common;

namespace Realm.Api.TikTokStudio;

public static class TikTokStudioEndpoints
{
    private static readonly HashSet<string> AllowedExt = new(StringComparer.OrdinalIgnoreCase) { ".mp4", ".mov", ".webm" };

    public static void MapTikTokStudio(this WebApplication app)
    {
        app.MapGet("/tiktok-studio/auth", (TikTokStudioService studio) =>
        {
            try
            {
                return Results.Redirect(studio.BuildAuthorizeUrl());
            }
            catch (TikTokApiException ex)
            {
                return Results.Redirect($"/tiktok-studio?error={Uri.EscapeDataString(ex.Message)}");
            }
        }).AllowAnonymous();

        app.MapGet("/tiktok-studio/callback", async (HttpContext ctx, TikTokStudioService studio, CancellationToken ct) =>
        {
            var err = ctx.Request.Query["error"].ToString();
            var errDesc = ctx.Request.Query["error_description"].ToString();
            if (!string.IsNullOrEmpty(err))
            {
                var msg = string.IsNullOrEmpty(errDesc) ? err : $"{err}: {errDesc}";
                return Results.Redirect($"/tiktok-studio?error={Uri.EscapeDataString(msg)}");
            }

            try
            {
                var sid = await studio.HandleCallbackAsync(
                    ctx.Request.Query["code"].ToString(),
                    ctx.Request.Query["state"].ToString(),
                    ct);

                ctx.Response.Cookies.Append(TikTokStudioService.SessionCookieName, sid, new CookieOptions
                {
                    HttpOnly = true,
                    SameSite = SameSiteMode.Lax,
                    Secure = ctx.Request.IsHttps || string.Equals(ctx.Request.Headers["X-Forwarded-Proto"], "https", StringComparison.OrdinalIgnoreCase),
                    Path = "/",
                    MaxAge = TimeSpan.FromHours(24)
                });
                return Results.Redirect("/tiktok-studio?connected=1");
            }
            catch (TikTokApiException ex)
            {
                return Results.Redirect($"/tiktok-studio?error={Uri.EscapeDataString(ex.Message)}");
            }
        }).AllowAnonymous();

        app.MapGet("/api/tiktok-studio/me", async (HttpContext ctx, TikTokStudioService studio, CancellationToken ct) =>
        {
            var sid = ctx.Request.Cookies[TikTokStudioService.SessionCookieName];
            var view = await studio.GetSessionViewAsync(sid, ct);
            return Reply.Ok(view);
        }).AllowAnonymous();

        app.MapPost("/api/tiktok-studio/logout", (HttpContext ctx, TikTokStudioService studio) =>
        {
            var sid = ctx.Request.Cookies[TikTokStudioService.SessionCookieName];
            studio.Logout(sid);
            ctx.Response.Cookies.Delete(TikTokStudioService.SessionCookieName, new CookieOptions { Path = "/" });
            return Reply.Ok(new { disconnected = true });
        }).AllowAnonymous();

        app.MapPost("/api/tiktok-studio/publish", async (HttpContext ctx, TikTokStudioService studio, RateLimiter limiter, CancellationToken ct) =>
        {
            await limiter.EnsureAsync("tiktok-upload", ctx.RateLimitSubject(), 5);

            var maxRequestBytes = TikTokStudioService.MaxUploadBytes + 5L * 1024 * 1024;
            if (ctx.Request.ContentLength is long len && len > maxRequestBytes)
                return Reply.Fail(413, "file_too_large", "Video file must be 50 MB or smaller.");

            var sizeFeature = ctx.Features.Get<IHttpMaxRequestBodySizeFeature>();
            if (sizeFeature is { IsReadOnly: false })
                sizeFeature.MaxRequestBodySize = maxRequestBytes;

            if (!ctx.Request.HasFormContentType)
                return Reply.Fail(400, "invalid_request", "Expected multipart/form-data upload.");

            IFormCollection form;
            try
            {
                form = await ctx.Request.ReadFormAsync(ct);
            }
            catch (BadHttpRequestException)
            {
                return Reply.Fail(413, "file_too_large", "Video file must be 50 MB or smaller.");
            }
            catch
            {
                return Reply.Fail(400, "invalid_form", "Dữ liệu form tải lên không hợp lệ.");
            }

            var file = form.Files.GetFile("video");
            if (file is null || file.Length == 0)
                return Reply.Fail(400, "missing_video", "Please select a video file (.mp4, .mov, or .webm).");

            if (file.Length > TikTokStudioService.MaxUploadBytes)
                return Reply.Fail(400, "file_too_large", "Video file must be 50 MB or smaller.");

            var ext = Path.GetExtension(file.FileName);
            if (!AllowedExt.Contains(ext))
                return Reply.Fail(400, "unsupported_format", "Supported formats: .mp4, .mov, .webm.");

            var contentType = ext.ToLowerInvariant() switch
            {
                ".mov" => "video/quicktime",
                ".webm" => "video/webm",
                _ => "video/mp4"
            };

            var sid = ctx.Request.Cookies[TikTokStudioService.SessionCookieName];
            using var ms = new MemoryStream((int)file.Length);
            await file.CopyToAsync(ms, ct);

            var options = new TikTokPublishOptions(
                Mode: form["mode"].ToString(),
                Caption: form["caption"].ToString(),
                PrivacyLevel: form["privacyLevel"].ToString() is { Length: > 0 } p ? p : null,
                AllowComment: string.Equals(form["allowComment"], "true", StringComparison.OrdinalIgnoreCase),
                AllowDuet: string.Equals(form["allowDuet"], "true", StringComparison.OrdinalIgnoreCase),
                AllowStitch: string.Equals(form["allowStitch"], "true", StringComparison.OrdinalIgnoreCase),
                BrandContentToggle: string.Equals(form["brandContentToggle"], "true", StringComparison.OrdinalIgnoreCase),
                BrandOrganicToggle: string.Equals(form["brandOrganicToggle"], "true", StringComparison.OrdinalIgnoreCase));

            try
            {
                var result = await studio.PublishVideoAsync(sid, ms.ToArray(), contentType, options, ct);
                return Reply.Ok(result);
            }
            catch (TikTokApiException ex)
            {
                return Reply.Fail(ex.StatusCode, ex.Code ?? "tiktok_error", ex.Message);
            }
        }).AllowAnonymous();

        app.MapGet("/api/tiktok-studio/status/{publishId}", async (string publishId, HttpContext ctx, TikTokStudioService studio, CancellationToken ct) =>
        {
            var sid = ctx.Request.Cookies[TikTokStudioService.SessionCookieName];
            try
            {
                var status = await studio.CheckStatusAsync(sid, publishId, ct);
                return Reply.Ok(status);
            }
            catch (TikTokApiException ex)
            {
                return Reply.Fail(ex.StatusCode, ex.Code ?? "tiktok_error", ex.Message);
            }
        }).AllowAnonymous();

        app.MapGet("/api/tiktok-studio/story/config", (StoryService story) =>
            Reply.Ok(story.GetConfig())).AllowAnonymous();

        app.MapPost("/api/tiktok-studio/story/script", async (
            HttpContext ctx,
            TikTokStudioService studio,
            StoryService story,
            RateLimiter limiter,
            CancellationToken ct) =>
        {
            var sid = ctx.Request.Cookies[TikTokStudioService.SessionCookieName];
            if (!studio.IsConnected(sid))
                return Reply.Fail(401, "not_connected", "Vui lòng đăng nhập TikTok trước khi tạo kịch bản AI.");
            await limiter.EnsureAsync("story-script", ctx.RateLimitSubject(), 10);

            StoryScriptRequest? req;
            try { req = await ctx.Request.ReadFromJsonAsync<StoryScriptRequest>(ct); }
            catch { return Reply.Fail(400, "invalid_json", "Dữ liệu gửi lên không hợp lệ."); }
            if (req is null) return Reply.Fail(400, "invalid_request", "Thiếu nội dung yêu cầu.");

            try
            {
                var result = await story.GenerateScriptAsync(req, ct);
                return Reply.Ok(result);
            }
            catch (TikTokApiException ex)
            {
                return Reply.Fail(ex.StatusCode, ex.Code ?? "story_error", ex.Message);
            }
        }).AllowAnonymous();

        app.MapPost("/api/tiktok-studio/story/image", async (
            HttpContext ctx,
            TikTokStudioService studio,
            StoryService story,
            RateLimiter limiter,
            CancellationToken ct) =>
        {
            var sid = ctx.Request.Cookies[TikTokStudioService.SessionCookieName];
            if (!studio.IsConnected(sid))
                return Reply.Fail(401, "not_connected", "Vui lòng đăng nhập TikTok trước khi tạo ảnh AI.");
            await limiter.EnsureAsync("story-image", ctx.RateLimitSubject(), 24);

            StoryImageRequest? req;
            try { req = await ctx.Request.ReadFromJsonAsync<StoryImageRequest>(ct); }
            catch { return Reply.Fail(400, "invalid_json", "Dữ liệu gửi lên không hợp lệ."); }
            if (req is null) return Reply.Fail(400, "invalid_request", "Thiếu nội dung yêu cầu.");

            try
            {
                var result = await story.GenerateImageAsync(req, ct);
                return Reply.Ok(result);
            }
            catch (TikTokApiException ex)
            {
                return Reply.Fail(ex.StatusCode, ex.Code ?? "story_error", ex.Message);
            }
        }).AllowAnonymous();

        app.MapPost("/api/tiktok-studio/story/tts", async (
            HttpContext ctx,
            TikTokStudioService studio,
            StoryService story,
            RateLimiter limiter,
            CancellationToken ct) =>
        {
            var sid = ctx.Request.Cookies[TikTokStudioService.SessionCookieName];
            if (!studio.IsConnected(sid))
                return Reply.Fail(401, "not_connected", "Vui lòng đăng nhập TikTok trước khi tạo giọng đọc AI.");
            await limiter.EnsureAsync("story-tts", ctx.RateLimitSubject(), 24);

            StoryTtsRequest? req;
            try { req = await ctx.Request.ReadFromJsonAsync<StoryTtsRequest>(ct); }
            catch { return Reply.Fail(400, "invalid_json", "Dữ liệu gửi lên không hợp lệ."); }
            if (req is null) return Reply.Fail(400, "invalid_request", "Thiếu nội dung yêu cầu.");

            try
            {
                var result = await story.GenerateTtsAsync(req, ct);
                return Reply.Ok(result);
            }
            catch (TikTokApiException ex)
            {
                return Reply.Fail(ex.StatusCode, ex.Code ?? "story_error", ex.Message);
            }
        }).AllowAnonymous();
    }
}

