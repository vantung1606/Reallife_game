using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Extensions.FileProviders;

namespace Realm.Api.Common;

/// <summary>Serves the built browser game from the API's own origin, so no CORS rules or second web server are needed.</summary>
public static class GameClient
{
    private const string Policy = "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://cloudflareinsights.com; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";
    private const string StudioPolicy = "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob:; connect-src 'self' https://cloudflareinsights.com; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

    private const string Packed = "realm.packed";

    public static void UseGameClient(this WebApplication app, string? directory)
    {
        if (directory is not { Length: > 0 } || !Directory.Exists(directory)) return;
        var files = new PhysicalFileProvider(Path.GetFullPath(directory));
        var types = new FileExtensionContentTypeProvider { Mappings = { [".bin"] = "application/octet-stream", [".br"] = "application/octet-stream", [".mobileconfig"] = "application/x-apple-aspen-config" } };
        app.Use(async (http, next) =>
        {
            if (http.Request.Path == "/admin" || http.Request.Path == "/admin/")
                http.Request.Path = "/admin.html";
            else if (http.Request.Path == "/iphone" || http.Request.Path == "/iphone/")
                http.Request.Path = "/iphone.html";
            else if (http.Request.Path == "/android" || http.Request.Path == "/android/")
                http.Request.Path = "/android.html";
            else if (http.Request.Path == "/privacy" || http.Request.Path == "/privacy/")
                http.Request.Path = "/privacy.html";
            else if (http.Request.Path == "/terms" || http.Request.Path == "/terms/")
                http.Request.Path = "/terms.html";
            else if (http.Request.Path == "/delete-account" || http.Request.Path == "/delete-account/")
                http.Request.Path = "/delete-account.html";
            else if (http.Request.Path == "/tiktok-studio" || http.Request.Path == "/tiktok-studio/")
                http.Request.Path = "/tiktok-studio.html";
            await next();
        });
        app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = files });
        // The build puts a packed copy beside large files; browsers that can read it get that one.
        app.Use(async (http, next) =>
        {
            var path = http.Request.Path.Value; if ((HttpMethods.IsGet(http.Request.Method) || HttpMethods.IsHead(http.Request.Method)) && path is not null && !path.StartsWith("/api/") && !path.EndsWith(".br") && files.GetFileInfo(path + ".br") is { Exists: true, IsDirectory: false })
            {
                http.Response.Headers.Vary = "Accept-Encoding";
                if (http.Request.GetTypedHeaders().AcceptEncoding.Any(e => e.Value.Equals("br", StringComparison.OrdinalIgnoreCase) && e.Quality is null or > 0)) { http.Items[Packed] = path; http.Request.Path = path + ".br"; }
            }
            await next();
        });
        app.UseStaticFiles(new StaticFileOptions
        {
            FileProvider = files, ContentTypeProvider = types,
            OnPrepareResponse = c =>
            {
                var h = c.Context.Response.Headers;
                if (c.Context.Items[Packed] is string whole) { h.ContentEncoding = "br"; h.ContentType = types.TryGetContentType(whole, out var type) ? type : "application/octet-stream"; }
                var isStudio = (c.Context.Items[Packed] as string ?? c.Context.Request.Path.Value) == "/tiktok-studio.html";
                h.ContentSecurityPolicy = isStudio ? StudioPolicy : Policy; h["Referrer-Policy"] = "same-origin"; h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
                // Vite puts a content hash in the names under /build; other files are revalidated by ETag.
                h.CacheControl = c.Context.Request.Path.StartsWithSegments("/build") ? "public, max-age=31536000, immutable" : "no-cache";
            }
        });
    }
}
