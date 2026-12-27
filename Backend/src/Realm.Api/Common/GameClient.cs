using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Extensions.FileProviders;

namespace Realm.Api.Common;

/// <summary>Serves the built browser game from the API's own origin, so no CORS rules or second web server are needed.</summary>
public static class GameClient
{
    private const string Policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

    public static void UseGameClient(this WebApplication app, string? directory)
    {
        if (directory is not { Length: > 0 } || !Directory.Exists(directory)) return;
        var files = new PhysicalFileProvider(Path.GetFullPath(directory));
        var types = new FileExtensionContentTypeProvider { Mappings = { [".bin"] = "application/octet-stream" } };
        app.Use(async (http, next) =>
        {
            if (http.Request.Path == "/admin" || http.Request.Path == "/admin/")
                http.Request.Path = "/admin.html";
            await next();
        });
        app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = files });
        app.UseStaticFiles(new StaticFileOptions
        {
            FileProvider = files, ContentTypeProvider = types,
            OnPrepareResponse = c =>
            {
                var h = c.Context.Response.Headers;
                h.ContentSecurityPolicy = Policy; h["Referrer-Policy"] = "same-origin"; h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
                // Vite puts a content hash in the names under /build; other files are revalidated by ETag.
                h.CacheControl = c.Context.Request.Path.StartsWithSegments("/build") ? "public, max-age=31536000, immutable" : "no-cache";
            }
        });
    }
}
