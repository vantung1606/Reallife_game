using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Realm.Api.TikTokStudio;

namespace Realm.IntegrationTests;

public sealed class StoryServiceTests
{
    private sealed class ManualTimeProvider(DateTimeOffset start) : TimeProvider
    {
        private DateTimeOffset _now = start;
        public override DateTimeOffset GetUtcNow() => _now;
        public void Advance(TimeSpan delta) => _now = _now.Add(delta);
    }

    private sealed class StubHandler(Func<HttpRequestMessage, int, CancellationToken, Task<HttpResponseMessage>> handler) : HttpMessageHandler
    {
        private int _calls;
        public int Calls => Volatile.Read(ref _calls);
        public List<string> Bodies { get; } = [];
        public List<string> Urls { get; } = [];
        public List<string?> ContentTypes { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var n = Interlocked.Increment(ref _calls);
            Urls.Add(request.RequestUri?.ToString() ?? "");
            ContentTypes.Add(request.Content?.Headers.ContentType?.MediaType);
            if (request.Content is not null)
                Bodies.Add(await request.Content.ReadAsStringAsync(cancellationToken));
            else
                Bodies.Add("");
            return await handler(request, n, cancellationToken);
        }
    }

    private static IConfiguration Config(Dictionary<string, string?> values) =>
        new ConfigurationBuilder().AddInMemoryCollection(values).Build();

    private static StoryService CreateCfService(StubHandler handler, ManualTimeProvider clock, string model = "@cf/black-forest-labs/flux-2-klein-4b") =>
        new(
            Config(new()
            {
                ["GEMINI_API_KEY"] = "test-gemini-key",
                ["GEMINI_TEXT_MODEL"] = "gemini-3.5-flash-lite",
                ["GEMINI_TTS_MODEL"] = "gemini-3.8-flash-tts",
                ["CF_ACCOUNT_ID"] = "acc123",
                ["CF_API_TOKEN"] = "tok123",
                ["CF_IMAGE_MODEL"] = model
            }),
            NullLogger<StoryService>.Instance,
            new HttpClient(handler),
            clock,
            retryBaseDelay: TimeSpan.Zero);

    private static HttpResponseMessage JsonResp(HttpStatusCode code, string json) =>
        new(code) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    private static string FakeJpegBase64(int length = 1600)
    {
        var bytes = new byte[length];
        bytes[0] = 0xFF; bytes[1] = 0xD8; bytes[2] = 0xFF; bytes[3] = 0xE0;
        return Convert.ToBase64String(bytes);
    }

    [Fact]
    public async Task Cloudflare_flux2_image_success_uses_multipart_and_caches_duplicate()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        var handler = new StubHandler((_, _, _) =>
            Task.FromResult(JsonResp(HttpStatusCode.OK, JsonSerializer.Serialize(new { success = true, result = new { image = FakeJpegBase64() } }))));

        var svc = CreateCfService(handler, clock);
        var req = new StoryImageRequest("Vietnamese dinner table", "35mm film still", "30yo Vietnamese man");

        var r1 = await svc.GenerateImageAsync(req, CancellationToken.None);
        var r2 = await svc.GenerateImageAsync(req, CancellationToken.None);

        Assert.Equal("image/jpeg", r1.MimeType);
        Assert.Equal(r1.DataBase64, r2.DataBase64);
        Assert.Equal(1, handler.Calls); // served from bounded cache on 2nd identical request
        Assert.Equal("multipart/form-data", handler.ContentTypes[0]);
        Assert.Contains("576", handler.Bodies[0]);
        Assert.Contains("1024", handler.Bodies[0]);
        Assert.Equal(1, svc.GetQuotaSnapshot().CfImagesToday);
    }

    [Fact]
    public async Task Cloudflare_leonardo_binary_image_success()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        var rawImg = new byte[1500];
        rawImg[0] = 0xFF; rawImg[1] = 0xD8;
        var handler = new StubHandler((_, _, _) =>
        {
            var resp = new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(rawImg) };
            resp.Content.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
            return Task.FromResult(resp);
        });

        var svc = CreateCfService(handler, clock, "@cf/leonardo/phoenix-1.0");
        var r = await svc.GenerateImageAsync(new StoryImageRequest("warm home", null, null), CancellationToken.None);
        Assert.Equal("image/jpeg", r.MimeType);
        Assert.Equal(rawImg.Length, Convert.FromBase64String(r.DataBase64).Length);
        Assert.Equal("application/json", handler.ContentTypes[0]);
    }

    [Fact]
    public async Task Cloudflare_daily_quota_exhausted_opens_breaker_without_retry_and_resets_next_day()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 1, 16, 0, 0, TimeSpan.Zero));
        var handler = new StubHandler((_, callNo, _) =>
        {
            if (callNo == 1)
                return Task.FromResult(JsonResp(HttpStatusCode.TooManyRequests,
                    """{"errors":[{"message":"AiError: you have used up your daily free allocation of 10,000 neurons, please upgrade"}],"success":false}"""));
            return Task.FromResult(JsonResp(HttpStatusCode.OK,
                JsonSerializer.Serialize(new { success = true, result = new { image = FakeJpegBase64() } })));
        });

        var svc = CreateCfService(handler, clock);
        var ex1 = await Assert.ThrowsAsync<TikTokApiException>(() => svc.GenerateImageAsync(new StoryImageRequest("scene 1", null, null), CancellationToken.None));
        Assert.Equal(429, ex1.StatusCode);
        Assert.Equal("cf_quota_exhausted", ex1.Code);
        Assert.Equal(1, handler.Calls); // ZERO retries on daily quota exhaustion!
        Assert.True(svc.GetQuotaSnapshot().CfQuotaExhausted);

        // Second request must be blocked locally WITHOUT calling Cloudflare!
        var ex2 = await Assert.ThrowsAsync<TikTokApiException>(() => svc.GenerateImageAsync(new StoryImageRequest("scene 2", null, null), CancellationToken.None));
        Assert.Equal("cf_quota_exhausted", ex2.Code);
        Assert.Equal(1, handler.Calls);

        // After 00:00 UTC next day, quota resets cleanly and succeeds.
        clock.Advance(TimeSpan.FromHours(8.1));
        Assert.False(svc.GetQuotaSnapshot().CfQuotaExhausted);
        var ok = await svc.GenerateImageAsync(new StoryImageRequest("scene 3", null, null), CancellationToken.None);
        Assert.Equal("image/jpeg", ok.MimeType);
        Assert.Equal(2, handler.Calls);
    }

    [Fact]
    public async Task Cloudflare_burst_rate_limit_does_not_open_daily_quota_and_does_not_retry()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        var handler = new StubHandler((_, _, _) =>
            Task.FromResult(JsonResp(HttpStatusCode.TooManyRequests, """{"errors":[{"message":"Too many requests per minute"}]}""")));

        var svc = CreateCfService(handler, clock);
        var ex = await Assert.ThrowsAsync<TikTokApiException>(() => svc.GenerateImageAsync(new StoryImageRequest("scene 1", null, null), CancellationToken.None));
        Assert.Equal("cf_rate_limited", ex.Code);
        Assert.False(svc.GetQuotaSnapshot().CfQuotaExhausted);
        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public async Task Cloudflare_500_retries_once_and_circuit_breaker_opens_after_3_failures()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        var handler = new StubHandler((_, _, _) =>
            Task.FromResult(JsonResp(HttpStatusCode.InternalServerError, """{"errors":[{"message":"upstream boom"}]}""")));

        var svc = CreateCfService(handler, clock);
        var ex1 = await Assert.ThrowsAsync<TikTokApiException>(() => svc.GenerateImageAsync(new StoryImageRequest("a", null, null), CancellationToken.None));
        Assert.Equal("cf_server_error", ex1.Code);
        Assert.Equal(2, handler.Calls); // initial + 1 transient retry

        var ex2 = await Assert.ThrowsAsync<TikTokApiException>(() => svc.GenerateImageAsync(new StoryImageRequest("b", null, null), CancellationToken.None));
        Assert.Equal("cf_server_error", ex2.Code);
        Assert.Equal(4, handler.Calls);

        // Circuit breaker is now open (3+ consecutive 500 failures) — blocked locally with 503!
        var snap = svc.GetQuotaSnapshot();
        Assert.NotNull(snap.CfCircuitOpenUntilUtc);
        var ex3 = await Assert.ThrowsAsync<TikTokApiException>(() => svc.GenerateImageAsync(new StoryImageRequest("c", null, null), CancellationToken.None));
        Assert.Equal(503, ex3.StatusCode);
        Assert.Equal("cf_circuit_open", ex3.Code);
        Assert.Equal(4, handler.Calls);
    }

    [Fact]
    public async Task Cloudflare_auth_401_and_model_404_fail_without_retry()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        var h401 = new StubHandler((_, _, _) => Task.FromResult(JsonResp(HttpStatusCode.Unauthorized, """{"errors":[{"message":"invalid token"}]}""")));
        var ex401 = await Assert.ThrowsAsync<TikTokApiException>(() => CreateCfService(h401, clock).GenerateImageAsync(new StoryImageRequest("x", null, null), CancellationToken.None));
        Assert.Equal("cf_auth_error", ex401.Code);
        Assert.Equal(1, h401.Calls);

        var h404 = new StubHandler((_, _, _) => Task.FromResult(JsonResp(HttpStatusCode.NotFound, """{"errors":[{"message":"no model"}]}""")));
        var ex404 = await Assert.ThrowsAsync<TikTokApiException>(() => CreateCfService(h404, clock).GenerateImageAsync(new StoryImageRequest("y", null, null), CancellationToken.None));
        Assert.Equal("cf_model_not_found", ex404.Code);
        Assert.Equal(1, h404.Calls);
    }

    [Fact]
    public async Task Cloudflare_timeout_and_invalid_response_fail_safely()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        var hTimeout = new StubHandler((_, _, _) => throw new TaskCanceledException("simulated timeout"));
        var exTo = await Assert.ThrowsAsync<TikTokApiException>(() => CreateCfService(hTimeout, clock).GenerateImageAsync(new StoryImageRequest("t", null, null), CancellationToken.None));
        Assert.Equal(504, exTo.StatusCode);
        Assert.Equal("cf_timeout", exTo.Code);

        var hBad = new StubHandler((_, _, _) => Task.FromResult(JsonResp(HttpStatusCode.OK, "not-json-at-all")));
        var exBad = await Assert.ThrowsAsync<TikTokApiException>(() => CreateCfService(hBad, clock).GenerateImageAsync(new StoryImageRequest("j", null, null), CancellationToken.None));
        Assert.Equal("cf_invalid_response", exBad.Code);

        var hEmpty = new StubHandler((_, _, _) => Task.FromResult(JsonResp(HttpStatusCode.OK, """{"success":true,"result":{"image":""}}""")));
        var exEmpty = await Assert.ThrowsAsync<TikTokApiException>(() => CreateCfService(hEmpty, clock).GenerateImageAsync(new StoryImageRequest("e", null, null), CancellationToken.None));
        Assert.Equal("cf_invalid_response", exEmpty.Code);
    }

    [Fact]
    public async Task Cloudflare_nsfw_8007_softens_prompt_and_aborts_immediately_if_quota_hits()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        var hOk = new StubHandler((_, n, _) =>
        {
            if (n == 1)
                return Task.FromResult(JsonResp(HttpStatusCode.BadRequest, """{"errors":[{"code":8007,"message":"AiError: Input prompt contains NSFW content."}]}"""));
            return Task.FromResult(JsonResp(HttpStatusCode.OK, JsonSerializer.Serialize(new { success = true, result = new { image = FakeJpegBase64() } })));
        });
        var res = await CreateCfService(hOk, clock).GenerateImageAsync(new StoryImageRequest("man crying in bedroom", null, null), CancellationToken.None);
        Assert.Equal("image/jpeg", res.MimeType);
        Assert.Equal(2, hOk.Calls);
        Assert.DoesNotContain("crying", hOk.Bodies[1], StringComparison.OrdinalIgnoreCase);

        var hQuota = new StubHandler((_, n, _) =>
        {
            if (n == 1)
                return Task.FromResult(JsonResp(HttpStatusCode.BadRequest, """{"errors":[{"code":8007,"message":"Input prompt contains NSFW content."}]}"""));
            return Task.FromResult(JsonResp(HttpStatusCode.TooManyRequests, """{"errors":[{"message":"you have used up your daily free allocation of 10,000 neurons"}]}"""));
        });
        var svcQ = CreateCfService(hQuota, clock);
        var ex = await Assert.ThrowsAsync<TikTokApiException>(() => svcQ.GenerateImageAsync(new StoryImageRequest("man crying", null, null), CancellationToken.None));
        Assert.Equal("cf_quota_exhausted", ex.Code);
        Assert.Equal(2, hQuota.Calls); // did NOT try attempt 3!
        Assert.True(svcQ.GetQuotaSnapshot().CfQuotaExhausted);
    }

    [Fact]
    public async Task Concurrent_duplicate_image_requests_deduplicate_to_single_call()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        var gate = new TaskCompletionSource<bool>();
        var handler = new StubHandler(async (_, _, ct) =>
        {
            await gate.Task.WaitAsync(ct);
            return JsonResp(HttpStatusCode.OK, JsonSerializer.Serialize(new { success = true, result = new { image = FakeJpegBase64() } }));
        });

        var svc = CreateCfService(handler, clock);
        var req = new StoryImageRequest("same prompt", "same style", "same bible");
        var t1 = svc.GenerateImageAsync(req, CancellationToken.None);
        var t2 = svc.GenerateImageAsync(req, CancellationToken.None);
        var t3 = svc.GenerateImageAsync(req, CancellationToken.None);
        await Task.Delay(50);
        gate.SetResult(true);

        var results = await Task.WhenAll(t1, t2, t3);
        Assert.Equal(1, handler.Calls);
        Assert.All(results, r => Assert.Equal("image/jpeg", r.MimeType));
    }

    [Fact]
    public async Task Client_cancellation_propagates_without_retry()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        using var cts = new CancellationTokenSource();
        var handler = new StubHandler(async (_, _, ct) =>
        {
            await cts.CancelAsync();
            ct.ThrowIfCancellationRequested();
            return JsonResp(HttpStatusCode.OK, "{}");
        });

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            CreateCfService(handler, clock).GenerateImageAsync(new StoryImageRequest("cancel me", null, null), cts.Token));
        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public async Task Tts_sends_pure_narration_only_and_wraps_pcm_as_valid_wav()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        var pcm = new byte[48000]; // 1 second of 24kHz 16-bit mono PCM
        var handler = new StubHandler((_, _, _) =>
        {
            var payload = new
            {
                candidates = new[]
                {
                    new
                    {
                        content = new
                        {
                            parts = new[] { new { inlineData = new { mimeType = "audio/L16;codec=pcm;rate=24000", data = Convert.ToBase64String(pcm) } } }
                        }
                    }
                }
            };
            return Task.FromResult(JsonResp(HttpStatusCode.OK, JsonSerializer.Serialize(payload)));
        });

        var svc = CreateCfService(handler, clock);
        var r = await svc.GenerateTtsAsync(new StoryTtsRequest("[thì thầm] Lời kể: \"Xin chào đêm mưa\"", "Aoede", "Tâm lý"), CancellationToken.None);

        Assert.Equal("audio/wav", r.MimeType);
        Assert.Equal(1.0, r.DurationSec);
        var wav = Convert.FromBase64String(r.DataBase64);
        Assert.Equal("RIFF", Encoding.ASCII.GetString(wav, 0, 4));
        Assert.Equal("WAVE", Encoding.ASCII.GetString(wav, 8, 4));
        Assert.Equal(44 + pcm.Length, wav.Length);

        // Ensure ZERO Vietnamese director instructions leaked into TTS text!
        using var reqDoc = JsonDocument.Parse(handler.Bodies[0]);
        var sentText = reqDoc.RootElement.GetProperty("contents")[0].GetProperty("parts")[0].GetProperty("text").GetString();
        Assert.Equal("Xin chào đêm mưa", sentText);
    }

    [Fact]
    public async Task Tts_rejects_corrupt_or_zero_audio_and_skips_exhausted_gemini_models()
    {
        var clock = new ManualTimeProvider(new DateTimeOffset(2027, 1, 2, 1, 0, 0, TimeSpan.Zero));
        var hTiny = new StubHandler((_, _, _) =>
        {
            var payload = new
            {
                candidates = new[] { new { content = new { parts = new[] { new { inlineData = new { mimeType = "audio/L16", data = Convert.ToBase64String(new byte[10]) } } } } } }
            };
            return Task.FromResult(JsonResp(HttpStatusCode.OK, JsonSerializer.Serialize(payload)));
        });
        var exTiny = await Assert.ThrowsAsync<TikTokApiException>(() => CreateCfService(hTiny, clock).GenerateTtsAsync(new StoryTtsRequest("test", "Aoede", null), CancellationToken.None));
        Assert.Equal("gemini_empty_audio", exTiny.Code);

        // First TTS model returns daily limit:0 quota -> marked exhausted -> 2nd scene skips it!
        var hRot = new StubHandler((req, _, _) =>
        {
            var url = req.RequestUri!.ToString();
            if (url.Contains("gemini-3.8-flash-tts:", StringComparison.Ordinal))
                return Task.FromResult(JsonResp(HttpStatusCode.TooManyRequests, """{"error":{"message":"Quota exceeded: RequestsPerDay limit: 0"}}"""));

            var wav = new byte[44 + 24000 * 2]; // 1s 24kHz mono wav
            Encoding.ASCII.GetBytes("RIFF").CopyTo(wav, 0);
            BitConverter.GetBytes(wav.Length - 8).CopyTo(wav, 4);
            Encoding.ASCII.GetBytes("WAVE").CopyTo(wav, 8);
            Encoding.ASCII.GetBytes("fmt ").CopyTo(wav, 12);
            BitConverter.GetBytes(16).CopyTo(wav, 16);
            BitConverter.GetBytes((short)1).CopyTo(wav, 20);
            BitConverter.GetBytes((short)1).CopyTo(wav, 22);
            BitConverter.GetBytes(24000).CopyTo(wav, 24);
            BitConverter.GetBytes(48000).CopyTo(wav, 28);
            BitConverter.GetBytes((short)2).CopyTo(wav, 32);
            BitConverter.GetBytes((short)16).CopyTo(wav, 34);
            Encoding.ASCII.GetBytes("data").CopyTo(wav, 36);
            BitConverter.GetBytes(24000 * 2).CopyTo(wav, 40);

            var payload = new
            {
                candidates = new[] { new { content = new { parts = new[] { new { inlineData = new { mimeType = "audio/wav", data = Convert.ToBase64String(wav) } } } } } }
            };
            return Task.FromResult(JsonResp(HttpStatusCode.OK, JsonSerializer.Serialize(payload)));
        });

        var svc = CreateCfService(hRot, clock);
        var a1 = await svc.GenerateTtsAsync(new StoryTtsRequest("Câu một", "Aoede", null), CancellationToken.None);
        Assert.Equal(1.0, a1.DurationSec);
        Assert.Contains("gemini-3.8-flash-tts", svc.GetQuotaSnapshot().GeminiExhaustedModels);
        Assert.Equal(2, hRot.Calls); // tried 3.8 (exhausted), rotated to 3.8-lite (ok)

        await svc.GenerateTtsAsync(new StoryTtsRequest("Câu hai", "Aoede", null), CancellationToken.None);
        Assert.Equal(3, hRot.Calls); // skipped exhausted 3.8 immediately -> only 1 call!
    }

    [Fact]
    public void ReadWavDurationSec_respects_actual_sample_rate()
    {
        var wav = new byte[44 + 16000 * 2 * 3]; // 3s at 16kHz mono 16-bit
        Encoding.ASCII.GetBytes("RIFF").CopyTo(wav, 0);
        Encoding.ASCII.GetBytes("WAVE").CopyTo(wav, 8);
        Encoding.ASCII.GetBytes("fmt ").CopyTo(wav, 12);
        BitConverter.GetBytes(16).CopyTo(wav, 16);
        BitConverter.GetBytes((short)1).CopyTo(wav, 20);
        BitConverter.GetBytes((short)1).CopyTo(wav, 22);
        BitConverter.GetBytes(16000).CopyTo(wav, 24);
        BitConverter.GetBytes(32000).CopyTo(wav, 28);
        BitConverter.GetBytes((short)2).CopyTo(wav, 32);
        BitConverter.GetBytes((short)16).CopyTo(wav, 34);
        Encoding.ASCII.GetBytes("data").CopyTo(wav, 36);
        BitConverter.GetBytes(16000 * 2 * 3).CopyTo(wav, 40);

        Assert.Equal(3.0, StoryService.ReadWavDurationSec(wav));
    }

    [Fact]
    public async Task TikTokStudioService_rejects_missing_or_invalid_session()
    {
        var svc = new TikTokStudioService(Config(new() { ["TIKTOK_CLIENT_KEY"] = "k", ["TIKTOK_CLIENT_SECRET"] = "s" }));
        Assert.False(svc.IsConnected(null));
        Assert.False(svc.IsConnected("does-not-exist"));
        var ex = await Assert.ThrowsAsync<TikTokApiException>(() => svc.CheckStatusAsync("does-not-exist", "pub123", CancellationToken.None));
        Assert.Equal(401, ex.StatusCode);
    }
}

