using System.Net;
using System.Net.Sockets;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Dapper;
using Microsoft.AspNetCore.Diagnostics;
using Npgsql;
using StackExchange.Redis;

namespace Realm.Api.Common;

public sealed record Envelope(bool Success, object? Data, ErrorBody? Error, object? Meta = null);
public sealed record ErrorBody(string Code, string Message, IReadOnlyList<string>? Details = null);

public sealed class AppException(int status, string code, string message, IReadOnlyList<string>? details = null) : Exception(message)
{
    public int Status { get; } = status;
    public string Code { get; } = code;
    public IReadOnlyList<string>? Details { get; } = details;

    public static AppException Invalid(string message, IReadOnlyList<string>? details = null) => new(400, "invalid_request", message, details);
    public static AppException NotFound(string what) => new(404, "not_found", $"{what} was not found.");
    public static AppException Conflict(string code, string message) => new(409, code, message);
}

public static class Reply
{
    public static IResult Ok(object? data, object? meta = null) => Results.Json(new Envelope(true, data, null, meta));
    public static IResult Created(object data) => Results.Json(new Envelope(true, data, null), statusCode: 201);
    public static IResult Fail(int status, string code, string message, IReadOnlyList<string>? details = null) =>
        Results.Json(new Envelope(false, null, new ErrorBody(code, message, details)), statusCode: status);
}

public sealed class ErrorHandler(ILogger<ErrorHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext http, Exception error, CancellationToken ct)
    {
        var result = error switch
        {
            AppException e => Reply.Fail(e.Status, e.Code, e.Message, e.Details),
            BadHttpRequestException e => Reply.Fail(e.StatusCode, "invalid_request", "The request could not be read."),
            RedisException => Reply.Fail(503, "unavailable", "Service temporarily unavailable."),
            _ => Reply.Fail(500, "internal_error", "An unexpected error occurred.")
        };
        if (error is not (AppException or BadHttpRequestException)) logger.LogError(error, "Unhandled error {TraceId}", http.TraceIdentifier);
        await result.ExecuteAsync(http);
        return true;
    }
}

public static class Secrets
{
    public static string NewToken() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    public static byte[] Hash(string token) => SHA256.HashData(Encoding.UTF8.GetBytes(token));
}

public static class HttpContextExtensions
{
    public static Guid UserId(this ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue("sub")!);
    public static Guid SessionId(this ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue("sid")!);
    public static string? Ip(this HttpContext http) => Address(http)?.ToString();

    /// <summary>IPv6 clients control a whole /64, so they are limited by that prefix and not by single address.</summary>
    public static string? RateLimitSubject(this HttpContext http) =>
        Address(http) is { AddressFamily: AddressFamily.InterNetworkV6 } v6 ? Convert.ToHexStringLower(v6.GetAddressBytes()[..8]) : http.Ip();

    private static IPAddress? Address(HttpContext http) => http.Connection.RemoteIpAddress switch
    {
        null => null,
        { IsIPv4MappedToIPv6: true } mapped => mapped.MapToIPv4(),
        var ip => new IPAddress(ip.GetAddressBytes())   // drops the scope suffix, which PostgreSQL inet rejects
    };
}

public static class Audit
{
    public static Task WriteAsync(NpgsqlConnection db, Guid? actor, string action, string? entityType = null, string? entityId = null, string? ip = null, object? data = null) =>
        db.ExecuteAsync("""
            INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, ip, data)
            VALUES (@actor, @action, @entityType, @entityId, @ip::inet, @json::jsonb)
            """, new { actor, action, entityType, entityId, ip, json = System.Text.Json.JsonSerializer.Serialize(data ?? new { }) });
}

/// <summary>Fixed one-minute windows in Redis, shared by every API instance.</summary>
public sealed class RateLimiter(IConnectionMultiplexer redis)
{
    private const string Script = "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], 60) end; return n";

    public async Task EnsureAsync(string scope, string? subject, int perMinute)
    {
        var count = (long)await redis.GetDatabase().ScriptEvaluateAsync(Script, [new RedisKey($"rl:{scope}:{subject ?? "unknown"}")]);
        if (count > perMinute) throw new AppException(429, "rate_limited", "Too many requests. Try again in a minute.");
    }
}
