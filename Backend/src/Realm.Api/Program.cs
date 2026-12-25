using System.Text;
using Dapper;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using Realm.Api.Auth;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Land;
using Realm.Api.Realtime;
using Realm.Api.World;
using StackExchange.Redis;

DefaultTypeMap.MatchNamesWithUnderscores = true;
var builder = WebApplication.CreateBuilder(args);
var settings = Settings.Load(builder.Configuration);
builder.WebHost.ConfigureKestrel(k => { k.Limits.MaxRequestBodySize = 64 * 1024; k.AddServerHeader = false; });
builder.Logging.ClearProviders().AddJsonConsole();
builder.Services.AddSingleton(settings);
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(settings.Database));
builder.Services.AddSingleton<IConnectionMultiplexer>(_ => ConnectionMultiplexer.Connect(settings.Redis));
builder.Services.AddSingleton<RateLimiter>().AddSingleton<IEmailSender, SmtpEmailSender>();
builder.Services.AddSingleton<AuthService>().AddSingleton<CharacterService>().AddSingleton<PropertyService>();
builder.Services.AddExceptionHandler<ErrorHandler>().AddProblemDetails();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.MapInboundClaims = false;
    o.TokenValidationParameters = new()
    {
        ValidIssuer = Settings.Issuer, ValidAudience = Settings.Audience, ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.JwtKey)), ClockSkew = TimeSpan.FromSeconds(10), RoleClaimType = "role", NameClaimType = "sub"
    };
    o.Events = new()
    {
        // Logout, password change and bans take effect at once, not when the access token expires.
        OnTokenValidated = async c =>
        {
            var auth = c.HttpContext.RequestServices.GetRequiredService<AuthService>();
            if (!await auth.IsSessionActiveAsync(c.Principal!.UserId(), c.Principal!.SessionId())) c.Fail("Session is not active.");
        },
        OnChallenge = async c => { c.HandleResponse(); await Reply.Fail(401, "unauthorized", "Sign in to continue.").ExecuteAsync(c.HttpContext); }
    };
});
builder.Services.AddAuthorization(o => o.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

var app = builder.Build();
if (settings.TrustedProxies.Length > 0)
{
    // X-Forwarded-For is believed only when the connection comes from a listed proxy network (CIDR).
    var forwarded = new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto };
    forwarded.KnownProxies.Clear();
    forwarded.KnownIPNetworks.Clear();
    foreach (var network in settings.TrustedProxies) forwarded.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(network));
    app.UseForwardedHeaders(forwarded);
}
app.UseExceptionHandler();
app.Use(async (http, next) =>
{
    http.Response.Headers.XContentTypeOptions = "nosniff";
    http.Response.Headers.CacheControl = "no-store";
    if (http.Request.Path.StartsWithSegments("/api"))
        await http.RequestServices.GetRequiredService<RateLimiter>().EnsureAsync("api", http.RateLimitSubject(), settings.RequestsPerMinute);
    await next();
});
app.UseAuthentication();
app.UseAuthorization();
app.MapGet("/health/live", () => Reply.Ok(new { status = "live" })).AllowAnonymous();
app.MapGet("/health/ready", async (NpgsqlDataSource source, IServiceProvider services, ILogger<Program> logger) =>
{
    async Task<bool> Check(string name, Func<Task> probe)
    {
        try { await probe().WaitAsync(TimeSpan.FromSeconds(3)); return true; }
        catch (Exception e) { logger.LogWarning(e, "Dependency {Name} is not ready", name); return false; }
    }
    var postgres = await Check("postgres", async () => { await using var db = await source.OpenConnectionAsync(); await db.ExecuteScalarAsync("SELECT 1 FROM database_migrations LIMIT 1"); });
    var redis = await Check("redis", () => services.GetRequiredService<IConnectionMultiplexer>().GetDatabase().PingAsync());
    return postgres && redis ? Reply.Ok(new { postgres, redis }) : Results.Json(new Envelope(false, new { postgres, redis }, new ErrorBody("not_ready", "A dependency is not ready.")), statusCode: 503);
}).AllowAnonymous();
var api = app.MapGroup("/api/v1");
api.MapAuth();
api.MapCharacters();
api.MapWorld();
api.MapProperty();
app.MapRealtime(api);
app.Run();

public partial class Program;
