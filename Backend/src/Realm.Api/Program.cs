using Realm.Domain;
using System.Text;
using Dapper;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using Realm.Api.Admin;
using Realm.Api.Auth;
using Realm.Api.Bank;
using Realm.Api.Business;
using Realm.Api.Characters;
using Realm.Api.City;
using Realm.Api.Common;
using Realm.Api.Events;
using Realm.Api.Diamonds;
using Realm.Api.Fishing;
using Realm.Api.Football;
using Realm.Api.Racing;
using Realm.Api.Farming;
using Realm.Api.Gardening;
using Realm.Api.Goods;
using Realm.Api.Growth;
using Realm.Api.Homes;
using Realm.Api.Jobs;
using Realm.Api.Land;
using Realm.Api.Pets;
using Realm.Api.Safety;
using Realm.Api.Realtime;
using Realm.Api.Social;
using Realm.Api.Travel;
using Realm.Api.Tutorials;
using Realm.Api.Vehicles;
using Realm.Api.World;
using StackExchange.Redis;

DefaultTypeMap.MatchNamesWithUnderscores = true;
var builder = WebApplication.CreateBuilder(args);
Settings.AddHosted(builder.Configuration);
var settings = Settings.Load(builder.Configuration);
builder.WebHost.ConfigureKestrel(k => { k.Limits.MaxRequestBodySize = 64 * 1024; k.AddServerHeader = false; });
builder.Logging.ClearProviders().AddJsonConsole();
builder.Services.AddSingleton(settings);
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(settings.Database));
builder.Services.AddSingleton(TimeProvider.System);
if (settings.Redis is { Length: > 0 } redisAddress) builder.Services.AddSingleton<IConnectionMultiplexer>(_ => ConnectionMultiplexer.Connect(redisAddress)).AddSingleton<IEphemeralStore, RedisStore>();
else builder.Services.AddSingleton<IEphemeralStore, MemoryStore>();
builder.Services.AddSingleton(services => WorldMap.LoadAsync(services.GetRequiredService<NpgsqlDataSource>()).GetAwaiter().GetResult());   // once, at startup
builder.Services.AddSingleton(services => HomeRegistry.LoadAsync(services.GetRequiredService<NpgsqlDataSource>(), services.GetRequiredService<WorldMap>()).GetAwaiter().GetResult());
builder.Services.AddSingleton<Clinic>().AddSingleton<Party>().AddSingleton<Festivals>().AddSingleton<Incidents>().AddSingleton<EmergencyService>().AddSingleton<Police>().AddSingleton<Brawls>().AddSingleton<PoliceDesk>().AddSingleton<Crashes>().AddSingleton<Repairs>().AddSingleton<Walks>().AddSingleton<PetService>();
builder.Services.AddSingleton<WorldServer>().AddHostedService(services => services.GetRequiredService<WorldServer>());
builder.Services.AddSingleton<CityState>().AddSingleton<Developments>().AddSingleton<Proposals>().AddSingleton<CityOffice>().AddHostedService(services => services.GetRequiredService<CityOffice>());
builder.Services.AddSingleton<Shops>().AddSingleton<ShopService>().AddSingleton<ShopOffice>().AddHostedService(services => services.GetRequiredService<ShopOffice>());
builder.Services.AddSingleton<GrowthService>().AddHostedService(services => services.GetRequiredService<GrowthService>());
if (TopUpAccount.From(builder.Configuration) is { } topUpAccount) builder.Services.AddSingleton(topUpAccount);   // topping up stays closed without it
builder.Services.AddSingleton<JourneyService>().AddSingleton<TopUps>().AddSingleton<Realm.Api.Admin.SalesReport>().AddSingleton<GemService>().AddSingleton<FashionService>().AddSingleton<SpeedUps>().AddSingleton<Realm.Api.Tutorials.GuideBook>();
builder.Services.AddSingleton<RateLimiter>();
if (settings.MailDirectory is { Length: > 0 }) builder.Services.AddSingleton<IEmailSender, FileEmailSender>(); else builder.Services.AddSingleton<IEmailSender, SmtpEmailSender>();
builder.Services.AddSingleton<Realm.Api.Realtime.Doorman>().AddHostedService(s => s.GetRequiredService<Realm.Api.Realtime.Doorman>());
builder.Services.AddSingleton<Realm.Api.Community.ClubService>().AddSingleton<Realm.Api.Community.MarketService>().AddSingleton<Realm.Api.Community.Rankings>().AddSingleton<Realm.Api.Community.CreditService>().AddHostedService(s => s.GetRequiredService<Realm.Api.Community.Rankings>()).AddHostedService(s => s.GetRequiredService<Realm.Api.Community.CreditService>());
builder.Services.AddSingleton<Realm.Api.Casino.CasinoService>().AddHostedService(services => services.GetRequiredService<Realm.Api.Casino.CasinoService>());
builder.Services.AddSingleton<Realm.Api.Homes.SuiteBook>().AddSingleton<Realm.Api.Realtime.Indoors>().AddSingleton<Realm.Api.Realtime.Passers>().AddSingleton<Realm.Api.Homes.SuiteService>().AddHostedService(services => services.GetRequiredService<Realm.Api.Homes.SuiteService>());
builder.Services.AddSingleton<PlaceRegistry>().AddSingleton<Realm.Api.Community.HeartService>().AddSingleton<Realm.Api.Community.HolidayService>().AddSingleton<Realm.Api.Events.SeasonService>().AddSingleton<Realm.Api.Realtime.Trips>().AddSingleton<Realm.Api.Realtime.ParkLife>().AddSingleton<Realm.Api.Vehicles.Fuel>().AddSingleton<Realm.Api.Travel.Buses>().AddSingleton<Realm.Api.Realtime.Rallies>().AddSingleton<Realm.Api.Realtime.CardTables>().AddSingleton<Realm.Api.Realtime.PoolTables>().AddSingleton<Realm.Api.Casino.CardStakes>().AddSingleton<Realm.Api.Badminton.BadmintonService>().AddSingleton<AuthService>().AddSingleton<CharacterService>().AddSingleton<SavedLooks>().AddSingleton<PropertyService>().AddSingleton<JobService>().AddSingleton<HomeService>().AddSingleton<HomeWorks>().AddHostedService(services => services.GetRequiredService<HomeWorks>()).AddSingleton<BankService>().AddSingleton<GoodsService>().AddSingleton<GardenService>().AddSingleton<Gardens>().AddSingleton<FarmService>().AddSingleton<Farms>().AddSingleton<FootballService>().AddSingleton<Matches>().AddSingleton<Races>().AddSingleton<RacingService>().AddSingleton<Guests>().AddSingleton<SocialService>().AddSingleton<TutorialService>().AddSingleton<FishingService>().AddSingleton<Angling>().AddSingleton<Activities>().AddSingleton<Garage>().AddSingleton<BicycleFleet>().AddSingleton<VehicleService>().AddSingleton<TravelService>().AddSingleton<Conversations>();
builder.Services.AddSingleton<Realm.Api.TikTokStudio.TikTokStudioService>();
builder.Services.AddSingleton<Realm.Api.TikTokStudio.StoryService>();
builder.Services.AddHostedService<TelegramAdminBot>();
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
// The screen of whoever paid changes the moment the money is booked.
app.Services.GetRequiredService<TopUps>().Settled += r => { if (r is { Outcome: "paid", UserId: { } payer }) app.Services.GetRequiredService<Realm.Api.Realtime.WorldServer>().TellAccount(payer, new { t = "order", code = r.Code }); };
if (settings.MailDirectory is not null && !app.Environment.IsDevelopment()) app.Logger.LogWarning("No mail server is configured: password reset letters are not sent. Set Realm__SmtpHost, Realm__SmtpPort, Realm__SmtpUser, Realm__SmtpPassword, Realm__SmtpTls and Realm__MailFrom.");
if (settings.TrustedProxies.Length > 0)
{
    // The header with the player's address is believed only when the connection comes from a listed proxy network (CIDR).
    var forwarded = new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto, ForwardedForHeaderName = settings.AddressHeader };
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
app.UseGameClient(builder.Configuration["Realm:WebRoot"]);
app.UseWebSockets(new() { KeepAliveInterval = TimeSpan.FromSeconds(15), KeepAliveTimeout = TimeSpan.FromSeconds(30) });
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
    var store = await Check("store", () => services.GetRequiredService<IEphemeralStore>().PingAsync());
    return postgres && store ? Reply.Ok(new { postgres, store }) : Results.Json(new Envelope(false, new { postgres, store }, new ErrorBody("not_ready", "A dependency is not ready.")), statusCode: 503);
}).AllowAnonymous();
var api = app.MapGroup("/api/v1");
api.MapAuth();
api.MapCharacters();
api.MapWorld();
api.MapJobs(); api.MapGet("/characters/{id:guid}/health", async (Guid id, Clinic clinic, WorldServer world, HttpContext h) => Reply.Ok(await clinic.PageAsync(h.User.UserId(), id, world.Playing(id)))); api.MapGoods(); api.MapGardens(); api.MapFarms(); api.MapShops(); api.MapSocial(); api.MapGrowth(); api.MapJourney(); api.MapGems(); api.MapFashion(); Realm.Api.Events.SeasonEndpoints.MapSeasons(api); api.MapFavourites(); api.MapEmergency(); api.MapPolice(); api.MapRepairs(); api.MapPets(); api.MapFishing(); api.MapFootball(); Realm.Api.Badminton.BadmintonEndpoints.MapBadminton(api); api.MapRacing();
api.MapHomes(); Realm.Api.Homes.SuiteEndpoints.MapSuites(api); Realm.Api.Casino.CasinoEndpoints.MapCasino(api); Realm.Api.Community.CommunityEndpoints.MapCommunity(api); api.MapSpeedUps(); Realm.Api.Tutorials.GuideEndpoints.MapGuides(api);
api.MapBank();
api.MapNotices();
api.MapVehicles(); api.MapFuel(); api.MapTravel(); api.MapBuses();
api.MapCity();
api.MapCityAdmin();
// Development only: room layouts for the drawing preview page.
if (app.Environment.IsDevelopment() && app.Configuration.GetValue<double?>("Realm:Hour") is { } hour) CityClock.Shift = (hour * 60 - CityClock.Minute(DateTimeOffset.UtcNow) + 1440) % 1440;
if (app.Environment.IsDevelopment() && app.Configuration["Realm:Festival"] is { Length: > 0 } feast) Festival.Fixed = Festival.Kinds.Contains(feast) || feast == "none" ? feast : throw new InvalidOperationException($"Unknown festival '{feast}'.");
if (app.Environment.IsDevelopment()) Holiday.Fixed = app.Configuration["Realm:Holiday"];
if (app.Environment.IsDevelopment() && app.Configuration.GetValue<double?>("Realm:Thirst") is > 0 and var thirst) Realm.Api.Vehicles.Garage.Thirst = thirst;
if (app.Environment.IsDevelopment() && app.Configuration["Realm:Weather"] is { Length: > 0 } sky) Weather.Fixed = Weather.Of(sky);
if (app.Environment.IsDevelopment()) api.MapGet("/world/load", (WorldServer world) => { var (usual, worst) = world.Load; world.ResetLoad(); return Reply.Ok(new { residents = world.Residents.All.Count, outdoors = world.Residents.Outdoors.Count(), passers = world.Passing, players = world.Online, usual = Math.Round(usual, 2), worst = Math.Round(worst, 2), memory = Environment.WorkingSet / 1048576 }); });
if (app.Environment.IsDevelopment()) api.MapGet("/world/interiors/{code}", (string code, int? floor, WorldMap map) => map.Lots.FirstOrDefault(l => l.Code == code && l.Building is not null) is { } lot ? Reply.Ok(InteriorPlan.For(lot, null, floor ?? 0).View()) : throw AppException.NotFound("Building")).AllowAnonymous();
api.MapProperty();
Realm.Api.TikTokStudio.TikTokStudioEndpoints.MapTikTokStudio(app);
app.MapRealtime(api);
app.MapWorldSocket();
app.Run();

public partial class Program;
