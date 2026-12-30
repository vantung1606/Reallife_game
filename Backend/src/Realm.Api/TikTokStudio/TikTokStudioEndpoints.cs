using Microsoft.AspNetCore.Http.Features;
using Realm.Api.Common;

namespace Realm.Api.TikTokStudio;

public static class TikTokStudioEndpoints
{
    private const string StudioCsp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
    private static readonly HashSet<string> AllowedExt = new(StringComparer.OrdinalIgnoreCase) { ".mp4", ".mov", ".webm" };

    public static void MapTikTokStudio(this WebApplication app)
    {
        app.MapGet("/tiktok-studio", (HttpContext ctx) =>
        {
            ctx.Response.Headers.ContentSecurityPolicy = StudioCsp;
            ctx.Response.Headers["Referrer-Policy"] = "same-origin";
            return Results.Content(TikTokStudioAssets.PageHtml, "text/html; charset=utf-8");
        }).AllowAnonymous();

        app.MapGet("/tiktok-studio/app.js", () =>
            Results.Content(TikTokStudioAssets.AppJs, "text/javascript; charset=utf-8")
        ).AllowAnonymous();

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
            catch (Exception ex)
            {
                return Reply.Fail(400, "invalid_form", ex.Message);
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
    }
}

