using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.DependencyInjection;

namespace Realm.Api.TikTokStudio;

public sealed record StoryVoiceInfo(string Id, string Label, string Gender, string Vibe);

public sealed record StoryQuotaSnapshot(
    bool CfQuotaExhausted,
    string? CfResetAtUtc,
    int CfImagesToday,
    string? CfCircuitOpenUntilUtc,
    string? CfLastErrorCode,
    int GeminiScriptToday,
    int GeminiTtsToday,
    string[] GeminiExhaustedModels);

public sealed record StoryConfigStatus(
    bool Configured,
    string TextModel,
    string ImageModel,
    string TtsModel,
    StoryVoiceInfo[] Voices,
    string ImageProvider = "gemini",
    StoryQuotaSnapshot? Quota = null);

public sealed record StoryScriptRequest(
    string? Idea,
    string? Genre,
    string? VisualStyle,
    int? SceneCount,
    string? SeriesTitle,
    int? EpisodeNumber,
    string? PreviousSummary,
    string? PreviousCliffhanger,
    string? CharacterBible);

public sealed record StorySceneDraft(
    int Index,
    string Narration,
    string Subtitle,
    string ImagePrompt,
    string Motion);

public sealed record StoryScriptResult(
    string SeriesTitle,
    int EpisodeNumber,
    string EpisodeTitle,
    string Hook,
    string CharacterBible,
    string Cliffhanger,
    string EpisodeSummary,
    string TiktokCaption,
    string[] Hashtags,
    StorySceneDraft[] Scenes);

public sealed record StoryImageRequest(
    string? Prompt,
    string? StylePrompt,
    string? CharacterBible);

public sealed record StoryImageResult(
    string MimeType,
    string DataBase64);

public sealed record StoryTtsRequest(
    string? Text,
    string? Voice,
    string? StyleNote);

public sealed record StoryTtsResult(
    string MimeType,
    string DataBase64,
    double DurationSec);

/// <summary>
/// Server-side AI service for TikTok Storytelling Video Studio.
/// Coordinates Gemini (Vietnamese script + pure-narration WAV TTS) and Cloudflare Workers AI (Flux 2 Klein 4B 9:16 film stills)
/// with quota tracking, daily-exhaustion circuit breaker, transient-only backoff retry, in-flight deduplication, and bounded caching.
/// </summary>
public sealed class StoryService
{
    private const string ApiBase = "https://generativelanguage.googleapis.com/v1beta/models";
    private const int MaxImageCacheEntries = 40;
    private const int MaxTtsCacheEntries = 60;
    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(20);
    private static readonly TimeSpan CircuitOpenDuration = TimeSpan.FromSeconds(30);
    private static readonly HttpClient SharedHttp = new() { Timeout = TimeSpan.FromSeconds(60) };

    public static readonly StoryVoiceInfo[] BuiltInVoices =
    [
        new("Aoede", "Aoede — Nữ ấm áp, kể chuyện sâu lắng", "Nữ", "Tâm lý / Đời sống"),
        new("Kore", "Kore — Nữ rõ nét, cuốn hút kịch tính", "Nữ", "Drama / Plot-twist"),
        new("Charon", "Charon — Nam trầm ấm, từng trải", "Nam", "Nhân quả / Đêm khuya"),
        new("Puck", "Puck — Nam trẻ trung, nhịp kể nhanh", "Nam", "Hiện đại / Bất ngờ"),
        new("Fenrir", "Fenrir — Nam mạnh mẽ, hồi hộp", "Nam", "Bí ẩn / Cao trào")
    ];

    private static readonly HashSet<string> AllowedVoices = new(BuiltInVoices.Select(v => v.Id), StringComparer.OrdinalIgnoreCase);
    private static readonly HashSet<string> AllowedMotions = new(["zoom_in", "zoom_out", "pan_left", "pan_right"], StringComparer.OrdinalIgnoreCase);

    private readonly string _apiKey;
    private readonly string _textModel;
    private readonly string _imageModel;
    private readonly string _ttsModel;
    private readonly string _cfAccountId;
    private readonly string _cfApiToken;
    private readonly string _cfImageModel;
    private readonly ILogger<StoryService> _logger;
    private readonly HttpClient _http;
    private readonly TimeProvider _clock;
    private readonly TimeSpan _retryBaseDelay;

    private readonly object _quotaLock = new();
    private DateOnly _utcDay;
    private int _cfImagesToday;
    private int _geminiScriptToday;
    private int _geminiTtsToday;
    private DateTimeOffset? _cfExhaustedUntilUtc;
    private DateTimeOffset? _cfCircuitOpenUntilUtc;
    private int _cfConsecutiveFailures;
    private string? _cfLastErrorCode;
    private readonly ConcurrentDictionary<string, DateTimeOffset> _exhaustedGeminiModels = new(StringComparer.OrdinalIgnoreCase);

    private readonly SemaphoreSlim _imageGate = new(2, 2);
    private readonly SemaphoreSlim _ttsGate = new(2, 2);

    private readonly ConcurrentDictionary<string, Lazy<Task<StoryImageResult>>> _inFlightImages = new();
    private readonly ConcurrentDictionary<string, Lazy<Task<StoryTtsResult>>> _inFlightTts = new();
    private readonly ConcurrentDictionary<string, (StoryImageResult Value, DateTimeOffset ExpiresAt)> _imageCache = new();
    private readonly ConcurrentDictionary<string, (StoryTtsResult Value, DateTimeOffset ExpiresAt)> _ttsCache = new();

    private bool HasCloudflareImages => !string.IsNullOrEmpty(_cfAccountId) && !string.IsNullOrEmpty(_cfApiToken);

    [ActivatorUtilitiesConstructor]
    public StoryService(IConfiguration configuration, ILogger<StoryService> logger)
        : this(configuration, logger, SharedHttp, TimeProvider.System, TimeSpan.FromMilliseconds(750))
    {
    }

    public StoryService(
        IConfiguration configuration,
        ILogger<StoryService> logger,
        HttpClient httpClient,
        TimeProvider timeProvider,
        TimeSpan? retryBaseDelay = null)
    {
        _logger = logger;
        _http = httpClient;
        _clock = timeProvider;
        _retryBaseDelay = retryBaseDelay ?? TimeSpan.FromMilliseconds(750);
        _utcDay = DateOnly.FromDateTime(_clock.GetUtcNow().UtcDateTime);

        _apiKey = (configuration["GEMINI_API_KEY"] ?? configuration["Gemini:ApiKey"] ?? "").Trim();
        _textModel = NormalizeModel(configuration["GEMINI_TEXT_MODEL"] ?? configuration["Gemini:TextModel"], "gemini-2.5-flash");
        _imageModel = NormalizeModel(configuration["GEMINI_IMAGE_MODEL"] ?? configuration["Gemini:ImageModel"], "gemini-2.5-flash-image");
        _ttsModel = NormalizeModel(configuration["GEMINI_TTS_MODEL"] ?? configuration["Gemini:TtsModel"], "gemini-2.5-flash-preview-tts");
        _cfAccountId = (configuration["CF_ACCOUNT_ID"] ?? configuration["Cloudflare:AccountId"] ?? "").Trim();
        _cfApiToken = (configuration["CF_API_TOKEN"] ?? configuration["Cloudflare:ApiToken"] ?? "").Trim();
        _cfImageModel = (configuration["CF_IMAGE_MODEL"] ?? configuration["Cloudflare:ImageModel"] ?? "@cf/black-forest-labs/flux-2-klein-4b").Trim().TrimStart('/');
    }

    public StoryConfigStatus GetConfig() =>
        new(
            !string.IsNullOrEmpty(_apiKey),
            _textModel,
            HasCloudflareImages ? _cfImageModel : _imageModel,
            _ttsModel,
            BuiltInVoices,
            HasCloudflareImages ? "cloudflare" : "gemini",
            GetQuotaSnapshot());

    public StoryQuotaSnapshot GetQuotaSnapshot()
    {
        var now = _clock.GetUtcNow();
        RollDayIfNeeded(now);
        PruneExhaustedGemini(now);

        lock (_quotaLock)
        {
            var cfExhausted = _cfExhaustedUntilUtc is { } eu && eu > now;
            if (!cfExhausted) _cfExhaustedUntilUtc = null;
            var circuitOpen = _cfCircuitOpenUntilUtc is { } co && co > now;
            if (!circuitOpen) _cfCircuitOpenUntilUtc = null;

            return new StoryQuotaSnapshot(
                CfQuotaExhausted: cfExhausted,
                CfResetAtUtc: cfExhausted ? _cfExhaustedUntilUtc!.Value.ToString("O") : null,
                CfImagesToday: _cfImagesToday,
                CfCircuitOpenUntilUtc: circuitOpen ? _cfCircuitOpenUntilUtc!.Value.ToString("O") : null,
                CfLastErrorCode: _cfLastErrorCode,
                GeminiScriptToday: _geminiScriptToday,
                GeminiTtsToday: _geminiTtsToday,
                GeminiExhaustedModels: [.. _exhaustedGeminiModels.Keys.Order(StringComparer.OrdinalIgnoreCase)]);
        }
    }

    public async Task<StoryScriptResult> GenerateScriptAsync(StoryScriptRequest req, CancellationToken ct)
    {
        EnsureConfigured();
        var idea = TrimLimit(req.Idea, 800);
        if (string.IsNullOrWhiteSpace(idea))
            throw new TikTokApiException("Vui lòng nhập ý tưởng câu chuyện trước khi tạo kịch bản.", 400, "missing_idea");

        var genre = TrimLimit(req.Genre, 120) is { Length: > 0 } g ? g : "Truyện tâm lý đời sống, nhân quả, có cú plot-twist cuối tập";
        var visualStyle = TrimLimit(req.VisualStyle, 260) is { Length: > 0 } vs ? vs : "realistic 35mm Vietnamese cinema film still, natural skin texture, authentic Vietnam home and street setting, warm practical lighting, shallow depth of field, movie photography, no anime, no cartoon";
        var sceneCount = Math.Clamp(req.SceneCount ?? 9, 6, 10);
        var episodeNumber = Math.Clamp(req.EpisodeNumber ?? 1, 1, 999);
        var seriesTitle = TrimLimit(req.SeriesTitle, 100);
        var previousSummary = TrimLimit(req.PreviousSummary, 1000);
        var previousCliffhanger = TrimLimit(req.PreviousCliffhanger, 500);
        var characterBible = TrimLimit(req.CharacterBible, 1000);

        var continuationBlock = episodeNumber > 1 && (!string.IsNullOrEmpty(previousSummary) || !string.IsNullOrEmpty(previousCliffhanger))
            ? $"""
               ĐÂY LÀ TẬP {episodeNumber} TIẾP NỐI SERIES "{seriesTitle}".
               Tóm tắt tập trước: {previousSummary}
               Nút thắt cuối tập trước: {previousCliffhanger}
               Hồ sơ ngoại hình nhân vật (BẮT BUỘC GIỮ NGUYÊN bằng tiếng Anh để ảnh nhất quán): {characterBible}
               Mở đầu tập {episodeNumber} phải giải quyết trực tiếp hoặc đẩy căng thẳng từ nút thắt tập trước ngay trong 3 giây đầu!
               """
            : """
              ĐÂY LÀ TẬP 1 (hoặc truyện trọn vẹn 1 tập). Hãy thiết kế characterBible chi tiết bằng tiếng Anh (tuổi, giới tính, kiểu tóc, khuôn mặt, trang phục đặc trưng, bối cảnh chính) để các cảnh và các tập sau luôn đồng nhất nhân vật.
              """;

        var prompt = $$"""
            Bạn là biên kịch TikTok kể chuyện triệu view chuyên thể loại: {{genre}}.
            Hãy viết kịch bản cho ĐÚNG {{sceneCount}} cảnh, mục tiêu thời lượng đọc tự nhiên ~60–75 giây (đủ chuẩn kiếm tiền Creator Rewards >= 60 giây).

            Ý tưởng của người dùng: {{idea}}
            Phong cách hình ảnh mong muốn: {{visualStyle}}
            {{continuationBlock}}

            Yêu cầu bắt buộc:
            1. Toàn bộ lời kể (`narration`), phụ đề (`subtitle`), tiêu đề, tóm tắt, nút thắt, caption phải bằng tiếng Việt tự nhiên, giàu cảm xúc, câu ngắn dễ nghe, không sến sẩm kiểu dịch máy.
            2. Cảnh 1 phải là Hook cực mạnh trong 3 giây đầu (gợi tò mò hoặc mâu thuẫn ngay lập tức).
            3. Mỗi cảnh `narration` dài khoảng 20–28 từ tiếng Việt (tương đương ~7–9 giây khi đọc). Tổng {{sceneCount}} cảnh phải đạt khoảng 185–240 từ để video chắc chắn dài hơn 60 giây.
            4. Cảnh giữa có nhịp tăng căng thẳng; cảnh {{sceneCount - 1}} có cú lật (plot-twist) hoặc tiết lộ bất ngờ; cảnh cuối có kết đọng sâu sắc HOẶC cliffhanger rõ ràng khiến người xem muốn chờ Tập tiếp theo.
            5. `subtitle` ngắn gọn (10–22 từ, giữ nguyên ý chính để hiển thị đẹp trên khung 9:16).
            6. `imagePrompt` PHẢI viết bằng TIẾNG ANH ngắn gọn (25–45 từ), mô tả ĐÚNG khung hình phim thật dọc 9:16 khớp với lời kể cảnh đó: ai đang làm gì, biểu cảm khuôn mặt thật, góc máy điện ảnh, ánh sáng, đồ vật/bối cảnh Việt Nam đời thực (gạch bông, bàn gỗ, đèn tuýp/đèn vàng, nhà cấp 4, phố Việt...). Tuyệt đối KHÔNG tả anime/hoạt hình, KHÔNG viết chữ/text/logo trong ảnh, tránh từ nhạy cảm/bạo lực.
            7. `motion` chỉ dùng một trong 4 giá trị: "zoom_in", "zoom_out", "pan_left", "pan_right" (luân phiên mượt mà).
            8. `hashtags` gồm 4–6 hashtag ngắn viết liền không dấu hoặc phổ biến (không cần ký tự #).

            Trả về DUY NHẤT JSON hợp lệ đúng schema sau:
            {
              "seriesTitle": "string",
              "episodeNumber": {{episodeNumber}},
              "episodeTitle": "string",
              "hook": "string",
              "characterBible": "string (English visual bible for consistent characters)",
              "cliffhanger": "string",
              "episodeSummary": "string (2-3 sentences for Episode N+1 continuity)",
              "tiktokCaption": "string (cuốn hút, kêu gọi theo dõi tập sau)",
              "hashtags": ["truyentamly", "nhanqua", "ketcauchuyen"],
              "scenes": [
                {
                  "index": 1,
                  "narration": "string",
                  "subtitle": "string",
                  "imagePrompt": "string",
                  "motion": "zoom_in"
                }
              ]
            }
            """;

        var body = new
        {
            contents = new[]
            {
                new { parts = new[] { new { text = prompt } } }
            },
            generationConfig = new
            {
                temperature = 0.85,
                responseMimeType = "application/json"
            }
        };

        string[] textModels = [.. new[] { _textModel, "gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-3.1-flash-lite" }.Distinct(StringComparer.OrdinalIgnoreCase)];
        using var doc = await PostGeminiWithFallbackAsync(textModels, body, ct);
        var rawText = ExtractText(doc.RootElement);
        if (string.IsNullOrWhiteSpace(rawText))
            throw new TikTokApiException("Gemini không trả về nội dung kịch bản. Hãy thử lại.", 502, "gemini_empty");

        var jsonText = StripJsonFence(rawText);
        JsonDocument parsed;
        try
        {
            parsed = JsonDocument.Parse(jsonText);
        }
        catch
        {
            throw new TikTokApiException("Kịch bản AI trả về không đúng định dạng JSON. Hãy bấm tạo lại.", 502, "gemini_bad_json");
        }

        using (parsed)
        {
            var r = parsed.RootElement;
            var scenes = new List<StorySceneDraft>();
            if (r.TryGetProperty("scenes", out var arr) && arr.ValueKind == JsonValueKind.Array)
            {
                var idx = 1;
                foreach (var item in arr.EnumerateArray())
                {
                    var narration = CleanNarrationForTts(GetStr(item, "narration"));
                    var subtitle = GetStr(item, "subtitle");
                    var imagePrompt = GetStr(item, "imagePrompt");
                    var motion = GetStr(item, "motion");
                    if (string.IsNullOrWhiteSpace(narration)) continue;
                    if (!AllowedMotions.Contains(motion)) motion = idx % 2 == 1 ? "zoom_in" : "pan_left";
                    if (string.IsNullOrWhiteSpace(subtitle)) subtitle = ShortenSubtitle(narration);
                    if (string.IsNullOrWhiteSpace(imagePrompt)) imagePrompt = "Realistic 35mm film still of a quiet Vietnamese home interior, warm tungsten lighting, authentic details, no text";
                    scenes.Add(new StorySceneDraft(idx++, narration, subtitle, imagePrompt, motion.ToLowerInvariant()));
                    if (scenes.Count >= 12) break;
                }
            }

            if (scenes.Count == 0)
                throw new TikTokApiException("Kịch bản AI không có cảnh nào hợp lệ. Hãy bấm tạo lại.", 502, "gemini_empty_scenes");

            var hashtags = new List<string>();
            if (r.TryGetProperty("hashtags", out var ht) && ht.ValueKind == JsonValueKind.Array)
            {
                foreach (var h in ht.EnumerateArray())
                {
                    var tag = h.GetString()?.Trim().TrimStart('#');
                    if (!string.IsNullOrWhiteSpace(tag)) hashtags.Add(tag);
                    if (hashtags.Count >= 8) break;
                }
            }
            if (hashtags.Count == 0) hashtags.AddRange(["truyentamly", "chuyendoi", "nhanqua", "xuhuong"]);

            var outSeries = GetStr(r, "seriesTitle");
            if (string.IsNullOrWhiteSpace(outSeries)) outSeries = !string.IsNullOrWhiteSpace(seriesTitle) ? seriesTitle : "Chuyện Đời Đêm Khuya";
            var outTitle = GetStr(r, "episodeTitle");
            if (string.IsNullOrWhiteSpace(outTitle)) outTitle = $"Tập {episodeNumber}";
            var outHook = GetStr(r, "hook");
            if (string.IsNullOrWhiteSpace(outHook)) outHook = scenes[0].Subtitle;
            var outBible = GetStr(r, "characterBible");
            if (string.IsNullOrWhiteSpace(outBible)) outBible = characterBible;

            lock (_quotaLock) _geminiScriptToday++;
            return new StoryScriptResult(
                outSeries,
                episodeNumber,
                outTitle,
                outHook,
                outBible,
                GetStr(r, "cliffhanger"),
                GetStr(r, "episodeSummary"),
                GetStr(r, "tiktokCaption"),
                [.. hashtags],
                [.. scenes]);
        }
    }

    public async Task<StoryImageResult> GenerateImageAsync(StoryImageRequest req, CancellationToken ct)
    {
        var prompt = TrimLimit(req.Prompt, 1200);
        if (string.IsNullOrWhiteSpace(prompt))
            throw new TikTokApiException("Thiếu mô tả ảnh (imagePrompt) cho cảnh này.", 400, "missing_prompt");

        var style = TrimLimit(req.StylePrompt, 320);
        var bible = TrimLimit(req.CharacterBible, 360);

        var combined = new StringBuilder();
        if (!string.IsNullOrWhiteSpace(style)) combined.Append(style).Append(". ");
        if (!string.IsNullOrWhiteSpace(bible)) combined.Append(bible).Append(". ");
        combined.Append(prompt).Append(". ");
        combined.Append("Vertical 9:16 frame, natural authentic Vietnamese setting, sharp focus, no text, no subtitles, no logo, no watermark.");
        var finalPrompt = TrimLimit(combined.ToString(), 1600);

        var cacheKey = ComputeHash($"img|{(HasCloudflareImages ? _cfImageModel : _imageModel)}|{finalPrompt}");
        var now = _clock.GetUtcNow();
        if (_imageCache.TryGetValue(cacheKey, out var cached) && cached.ExpiresAt > now)
            return cached.Value;

        if (HasCloudflareImages)
        {
            ThrowIfCloudflareBlocked(now);
        }
        else
        {
            EnsureConfigured();
        }

        // Deduplicate concurrent identical requests so double-clicks never burn double neurons.
        var lazy = _inFlightImages.GetOrAdd(cacheKey, _ => new Lazy<Task<StoryImageResult>>(
            () => RunImageCoreAsync(finalPrompt, cacheKey, ct),
            LazyThreadSafetyMode.ExecutionAndPublication));

        try
        {
            return await lazy.Value.WaitAsync(ct);
        }
        finally
        {
            _inFlightImages.TryRemove(new KeyValuePair<string, Lazy<Task<StoryImageResult>>>(cacheKey, lazy));
        }
    }

    private async Task<StoryImageResult> RunImageCoreAsync(string finalPrompt, string cacheKey, CancellationToken ct)
    {
        await _imageGate.WaitAsync(ct);
        try
        {
            var now = _clock.GetUtcNow();
            if (_imageCache.TryGetValue(cacheKey, out var cached) && cached.ExpiresAt > now)
                return cached.Value;

            StoryImageResult result;
            if (HasCloudflareImages)
            {
                ThrowIfCloudflareBlocked(now);
                result = await GenerateCloudflareImageAsync(finalPrompt, ct);
            }
            else
            {
                EnsureConfigured();
                result = await GenerateGeminiImageAsync(finalPrompt, ct);
            }

            if (string.IsNullOrWhiteSpace(result.DataBase64) || result.DataBase64.Length < 1000)
                throw new TikTokApiException("Dịch vụ tạo ảnh trả về file rỗng hoặc hỏng.", 502, "invalid_image");

            PruneCache(_imageCache, MaxImageCacheEntries, _clock.GetUtcNow());
            _imageCache[cacheKey] = (result, _clock.GetUtcNow().Add(CacheTtl));
            return result;
        }
        finally
        {
            _imageGate.Release();
        }
    }

    private async Task<StoryImageResult> GenerateGeminiImageAsync(string prompt, CancellationToken ct)
    {
        var body = new
        {
            contents = new[]
            {
                new { parts = new[] { new { text = prompt } } }
            },
            generationConfig = new
            {
                responseModalities = new[] { "IMAGE" },
                imageConfig = new { aspectRatio = "9:16" }
            }
        };

        using var doc = await PostGeminiAsync(_imageModel, body, ct);
        if (!TryExtractInlineData(doc.RootElement, out var mimeType, out var dataBase64))
            throw new TikTokApiException("Gemini không trả về dữ liệu hình ảnh. Có thể mô tả cảnh bị bộ lọc an toàn chặn — hãy sửa nhẹ mô tả rồi thử lại.", 502, "gemini_no_image");

        if (string.IsNullOrWhiteSpace(mimeType)) mimeType = "image/png";
        return new StoryImageResult(mimeType, dataBase64);
    }

    private async Task<StoryImageResult> GenerateCloudflareImageAsync(string prompt, CancellationToken ct)
    {
        var url = $"https://api.cloudflare.com/client/v4/accounts/{Uri.EscapeDataString(_cfAccountId)}/ai/run/{_cfImageModel}";
        var isFlux2 = _cfImageModel.Contains("flux-2", StringComparison.OrdinalIgnoreCase);
        var isLeonardo = _cfImageModel.Contains("leonardo/", StringComparison.OrdinalIgnoreCase);
        var attempts = new[]
        {
            prompt,
            SoftenImagePrompt(prompt),
            "Realistic cinematic 35mm film still of a quiet Vietnamese home interior at evening, warm wooden table with a glass of iced tea and a ceramic lamp, natural shadows, shallow depth of field, movie photography, authentic Vietnam setting, no text, no anime, no cartoon"
        };

        TikTokApiException? lastError = null;
        var transientRetries = 0;

        for (var i = 0; i < attempts.Length; i++)
        {
            ct.ThrowIfCancellationRequested();

            HttpContent content;
            if (isFlux2)
            {
                content = new MultipartFormDataContent
                {
                    { new StringContent(attempts[i], Encoding.UTF8), "prompt" },
                    { new StringContent("576"), "width" },
                    { new StringContent("1024"), "height" }
                };
            }
            else
            {
                var jsonPayload = isLeonardo
                    ? JsonSerializer.Serialize(new { prompt = attempts[i], width = 576, height = 1024 })
                    : JsonSerializer.Serialize(new { prompt = attempts[i], steps = 6 });
                var bac = new ByteArrayContent(Encoding.UTF8.GetBytes(jsonPayload));
                bac.Headers.ContentType = new MediaTypeHeaderValue("application/json");
                content = bac;
            }

            using var req = new HttpRequestMessage(HttpMethod.Post, url) { Content = content };
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _cfApiToken);

            HttpResponseMessage res;
            try
            {
                res = await _http.SendAsync(req, ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                throw;
            }
            catch (TaskCanceledException)
            {
                RecordCloudflareFailure("cf_timeout");
                lastError = new TikTokApiException("Cloudflare Workers AI quá thời gian xử lý (timeout). Hãy thử lại.", 504, "cf_timeout");
                if (transientRetries < 1 && i < attempts.Length - 1)
                {
                    transientRetries++;
                    await DelayWithJitterAsync(transientRetries, ct);
                    continue;
                }
                throw lastError;
            }
            catch (HttpRequestException ex)
            {
                RecordCloudflareFailure("cf_network_error");
                _logger.LogWarning(ex, "Cloudflare image network error on model={Model}", _cfImageModel);
                throw new TikTokApiException("Không thể kết nối đến Cloudflare Workers AI. Vui lòng thử lại sau.", 502, "cf_network_error");
            }

            using (res)
            {
                var contentType = res.Content.Headers.ContentType?.MediaType ?? "";
                if (res.IsSuccessStatusCode && contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
                {
                    var imgBytes = await res.Content.ReadAsByteArrayAsync(ct);
                    if (imgBytes.Length > 1000)
                    {
                        RecordCloudflareSuccess();
                        return new StoryImageResult(contentType, Convert.ToBase64String(imgBytes));
                    }
                    lastError = new TikTokApiException("Cloudflare trả về dữ liệu ảnh rỗng hoặc hỏng.", 502, "cf_invalid_response");
                    throw lastError;
                }

                var raw = await res.Content.ReadAsStringAsync(ct);
                JsonDocument? doc = null;
                try { doc = JsonDocument.Parse(raw); } catch { /* handled below */ }

                if (!res.IsSuccessStatusCode)
                {
                    var (errMsg, errCode) = TryReadCloudflareError(doc?.RootElement);
                    doc?.Dispose();
                    _logger.LogWarning("Cloudflare image attempt {Attempt} model={Model} failed: HTTP {Status} code={Code} msg={Msg}", i + 1, _cfImageModel, (int)res.StatusCode, errCode, errMsg);

                    // 1) Daily free neuron quota exhausted — open circuit breaker until 00:00 UTC, NEVER retry!
                    if (res.StatusCode == HttpStatusCode.TooManyRequests && IsDailyQuotaMessage(errMsg))
                    {
                        var resetAt = NextUtcMidnight(_clock.GetUtcNow());
                        lock (_quotaLock)
                        {
                            _cfExhaustedUntilUtc = resetAt;
                            _cfLastErrorCode = "cf_quota_exhausted";
                        }
                        throw new TikTokApiException(BuildQuotaExhaustedMessage(resetAt), 429, "cf_quota_exhausted");
                    }

                    // 2) Short burst rate limit — do NOT retry immediately inside NSFW loop
                    if (res.StatusCode == HttpStatusCode.TooManyRequests)
                    {
                        lock (_quotaLock) _cfLastErrorCode = "cf_rate_limited";
                        throw new TikTokApiException("Hệ thống tạo ảnh đang bị giới hạn tốc độ tạm thời (429). Đợi khoảng 15–30 giây rồi thử lại.", 429, "cf_rate_limited");
                    }

                    // 3) Auth / configuration errors — NEVER retry
                    if (res.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
                    {
                        lock (_quotaLock) _cfLastErrorCode = "cf_auth_error";
                        throw new TikTokApiException("Cấu hình CF_API_TOKEN không hợp lệ hoặc thiếu quyền Workers AI.", 502, "cf_auth_error");
                    }

                    // 4) Model missing/retired — NEVER retry
                    if (res.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Gone)
                    {
                        lock (_quotaLock) _cfLastErrorCode = "cf_model_not_found";
                        throw new TikTokApiException($"Model tạo ảnh '{_cfImageModel}' hiện không khả dụng trên Cloudflare.", 502, "cf_model_not_found");
                    }

                    var isSafety = errCode == 8007 || (errMsg?.Contains("NSFW", StringComparison.OrdinalIgnoreCase) ?? false);
                    var isTransient = (int)res.StatusCode >= 500;

                    if (isSafety)
                    {
                        lastError = new TikTokApiException("Mô tả cảnh bị bộ lọc an toàn ảnh chặn. Hãy sửa nhẹ mô tả rồi thử lại.", 400, "cf_nsfw_blocked");
                        if (i < attempts.Length - 1) continue;
                        throw lastError;
                    }

                    if (isTransient)
                    {
                        RecordCloudflareFailure("cf_server_error");
                        lastError = new TikTokApiException($"Máy chủ tạo ảnh Cloudflare tạm gặp sự cố (HTTP {(int)res.StatusCode}).", 502, "cf_server_error");
                        if (transientRetries < 1 && i < attempts.Length - 1)
                        {
                            transientRetries++;
                            await DelayWithJitterAsync(transientRetries, ct);
                            continue;
                        }
                        throw lastError;
                    }

                    lock (_quotaLock) _cfLastErrorCode = "cf_bad_request";
                    throw new TikTokApiException("Yêu cầu tạo ảnh không hợp lệ.", 400, "cf_bad_request");
                }

                if (doc is null)
                {
                    RecordCloudflareFailure("cf_invalid_response");
                    throw new TikTokApiException("Cloudflare trả về phản hồi không đúng định dạng JSON.", 502, "cf_invalid_response");
                }

                using (doc)
                {
                    if (!doc.RootElement.TryGetProperty("result", out var resultEl)
                        || !resultEl.TryGetProperty("image", out var imgEl)
                        || imgEl.ValueKind != JsonValueKind.String
                        || imgEl.GetString() is not { Length: > 1000 } b64)
                    {
                        RecordCloudflareFailure("cf_invalid_response");
                        var (errMsg, _) = TryReadCloudflareError(doc.RootElement);
                        _logger.LogWarning("Cloudflare image missing result.image: {Msg}", errMsg);
                        throw new TikTokApiException("Cloudflare không trả về dữ liệu ảnh hợp lệ.", 502, "cf_invalid_response");
                    }

                    RecordCloudflareSuccess();
                    var mime = b64.StartsWith("iVBOR", StringComparison.Ordinal) ? "image/png" : "image/jpeg";
                    return new StoryImageResult(mime, b64);
                }
            }
        }

        throw lastError ?? new TikTokApiException("Không tạo được ảnh từ Cloudflare.", 502, "cf_server_error");
    }

    public async Task<StoryTtsResult> GenerateTtsAsync(StoryTtsRequest req, CancellationToken ct)
    {
        EnsureConfigured();
        // CRITICAL: Gemini TTS reads contents.parts.text VERBATIM — never prepend instructions or style labels!
        var text = CleanNarrationForTts(TrimLimit(req.Text, 1200));
        if (string.IsNullOrWhiteSpace(text))
            throw new TikTokApiException("Thiếu lời kể để tạo giọng đọc.", 400, "missing_text");

        var voice = req.Voice?.Trim() ?? "Aoede";
        if (!AllowedVoices.Contains(voice)) voice = "Aoede";

        var cacheKey = ComputeHash($"tts|{_ttsModel}|{voice}|{text}");
        var now = _clock.GetUtcNow();
        if (_ttsCache.TryGetValue(cacheKey, out var cached) && cached.ExpiresAt > now)
            return cached.Value;

        var lazy = _inFlightTts.GetOrAdd(cacheKey, _ => new Lazy<Task<StoryTtsResult>>(
            () => RunTtsCoreAsync(text, voice, cacheKey, ct),
            LazyThreadSafetyMode.ExecutionAndPublication));

        try
        {
            return await lazy.Value.WaitAsync(ct);
        }
        finally
        {
            _inFlightTts.TryRemove(new KeyValuePair<string, Lazy<Task<StoryTtsResult>>>(cacheKey, lazy));
        }
    }

    private async Task<StoryTtsResult> RunTtsCoreAsync(string text, string voice, string cacheKey, CancellationToken ct)
    {
        await _ttsGate.WaitAsync(ct);
        try
        {
            var now = _clock.GetUtcNow();
            if (_ttsCache.TryGetValue(cacheKey, out var cached) && cached.ExpiresAt > now)
                return cached.Value;

            var body = new
            {
                contents = new[]
                {
                    new { parts = new[] { new { text } } }
                },
                generationConfig = new
                {
                    responseModalities = new[] { "AUDIO" },
                    speechConfig = new
                    {
                        voiceConfig = new
                        {
                            prebuiltVoiceConfig = new { voiceName = voice }
                        }
                    }
                }
            };

            string[] ttsModels = [.. new[] { _ttsModel, "gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts", "gemini-2.5-flash-preview-tts", "gemini-3.1-flash-tts-preview" }.Distinct(StringComparer.OrdinalIgnoreCase)];
            using var doc = await PostGeminiWithFallbackAsync(ttsModels, body, ct);
            if (!TryExtractInlineData(doc.RootElement, out var rawMime, out var b64))
                throw new TikTokApiException("Gemini TTS không trả về dữ liệu âm thanh. Hãy thử lại.", 502, "gemini_no_audio");

            byte[] rawBytes;
            try
            {
                rawBytes = Convert.FromBase64String(b64);
            }
            catch
            {
                throw new TikTokApiException("Dữ liệu âm thanh từ Gemini bị lỗi định dạng.", 502, "gemini_invalid_audio");
            }

            if (rawBytes.Length < 100)
                throw new TikTokApiException("File âm thanh trả về bị rỗng hoặc hỏng.", 502, "gemini_empty_audio");

            StoryTtsResult result;
            var isAlreadyWav = rawBytes.Length >= 44
                && rawBytes[0] == (byte)'R' && rawBytes[1] == (byte)'I' && rawBytes[2] == (byte)'F' && rawBytes[3] == (byte)'F'
                && rawBytes[8] == (byte)'W' && rawBytes[9] == (byte)'A' && rawBytes[10] == (byte)'V' && rawBytes[11] == (byte)'E';

            if (isAlreadyWav)
            {
                var wavSec = ReadWavDurationSec(rawBytes);
                result = new StoryTtsResult("audio/wav", b64, wavSec);
            }
            else if (rawBytes.Length >= 4 && rawBytes[0] == (byte)'R' && rawBytes[1] == (byte)'I' && rawBytes[2] == (byte)'F' && rawBytes[3] == (byte)'F')
            {
                throw new TikTokApiException("File WAV trả về bị cắt cụt (hỏng header).", 502, "gemini_invalid_audio");
            }
            else
            {
                var sampleRate = ParseSampleRate(rawMime);
                var wavBytes = WrapPcmAsWav(rawBytes, sampleRate, channels: 1, bitsPerSample: 16);
                var durationSec = Math.Round(Math.Max(0.5, rawBytes.Length / (double)(sampleRate * 2)), 2);
                result = new StoryTtsResult("audio/wav", Convert.ToBase64String(wavBytes), durationSec);
            }

            lock (_quotaLock) _geminiTtsToday++;
            PruneCache(_ttsCache, MaxTtsCacheEntries, _clock.GetUtcNow());
            _ttsCache[cacheKey] = (result, _clock.GetUtcNow().Add(CacheTtl));
            return result;
        }
        finally
        {
            _ttsGate.Release();
        }
    }

    private void ThrowIfCloudflareBlocked(DateTimeOffset now)
    {
        RollDayIfNeeded(now);
        lock (_quotaLock)
        {
            if (_cfExhaustedUntilUtc is { } eu && eu > now)
                throw new TikTokApiException(BuildQuotaExhaustedMessage(eu), 429, "cf_quota_exhausted");
            if (_cfCircuitOpenUntilUtc is { } co && co > now)
            {
                var waitSec = Math.Max(1, (int)Math.Ceiling((co - now).TotalSeconds));
                throw new TikTokApiException($"Cloudflare đang lỗi liên tục — tạm nghỉ {waitSec}s để tránh nghẽn hệ thống.", 503, "cf_circuit_open");
            }
        }
    }

    private void RecordCloudflareSuccess()
    {
        lock (_quotaLock)
        {
            _cfImagesToday++;
            _cfConsecutiveFailures = 0;
            _cfCircuitOpenUntilUtc = null;
            _cfLastErrorCode = null;
        }
    }

    private void RecordCloudflareFailure(string code)
    {
        lock (_quotaLock)
        {
            _cfLastErrorCode = code;
            _cfConsecutiveFailures++;
            if (_cfConsecutiveFailures >= 3)
            {
                _cfCircuitOpenUntilUtc = _clock.GetUtcNow().Add(CircuitOpenDuration);
                _cfConsecutiveFailures = 0;
            }
        }
    }

    private void RollDayIfNeeded(DateTimeOffset now)
    {
        var today = DateOnly.FromDateTime(now.UtcDateTime);
        lock (_quotaLock)
        {
            if (today <= _utcDay) return;
            _utcDay = today;
            _cfImagesToday = 0;
            _geminiScriptToday = 0;
            _geminiTtsToday = 0;
            _cfExhaustedUntilUtc = null;
            _cfCircuitOpenUntilUtc = null;
            _cfConsecutiveFailures = 0;
            _cfLastErrorCode = null;
            _exhaustedGeminiModels.Clear();
        }
    }

    private void PruneExhaustedGemini(DateTimeOffset now)
    {
        foreach (var kv in _exhaustedGeminiModels)
            if (kv.Value <= now) _exhaustedGeminiModels.TryRemove(kv.Key, out _);
    }

    private void EnsureConfigured()
    {
        if (string.IsNullOrEmpty(_apiKey))
            throw new TikTokApiException("Chưa gắn GEMINI_API_KEY trên server Railway. Vui lòng thêm biến môi trường GEMINI_API_KEY để bật tạo kịch bản và giọng đọc AI.", 503, "gemini_not_configured");
    }

    private async Task<JsonDocument> PostGeminiWithFallbackAsync(string[] models, object payload, CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        RollDayIfNeeded(now);
        PruneExhaustedGemini(now);

        var candidates = models.Where(m => !_exhaustedGeminiModels.ContainsKey(m)).ToArray();
        if (candidates.Length == 0)
        {
            var resetAt = NextUtcMidnight(now);
            throw new TikTokApiException(
                $"Tất cả model Gemini miễn phí đã hết hạn mức ngày hôm nay. Hạn mức mở lại lúc {FormatVietnamTime(resetAt)}.",
                429,
                "gemini_quota_exhausted");
        }

        TikTokApiException? lastRetryable = null;
        var allDailyQuota = true;

        foreach (var model in candidates)
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                return await PostGeminiAsync(model, payload, ct);
            }
            catch (TikTokApiException ex) when (ex.Code is "gemini_quota_exhausted" or "gemini_model_not_found")
            {
                _exhaustedGeminiModels[model] = NextUtcMidnight(_clock.GetUtcNow());
                lastRetryable = ex;
            }
            catch (TikTokApiException ex) when (ex.StatusCode is 429 or 503)
            {
                allDailyQuota = false;
                lastRetryable = ex;
            }
        }

        if (allDailyQuota && lastRetryable?.Code == "gemini_quota_exhausted")
        {
            var resetAt = NextUtcMidnight(_clock.GetUtcNow());
            throw new TikTokApiException(
                $"Tất cả model Gemini miễn phí đã hết hạn mức ngày hôm nay. Hạn mức mở lại lúc {FormatVietnamTime(resetAt)}.",
                429,
                "gemini_quota_exhausted");
        }

        throw lastRetryable is { StatusCode: 429 }
            ? new TikTokApiException("Tất cả model Gemini miễn phí đang chạm giới hạn tốc độ tạm thời (429). Vui lòng đợi 20–30 giây rồi thử lại.", 429, "gemini_rate_limited")
            : (lastRetryable ?? new TikTokApiException("Không gọi được Gemini lúc này. Hãy thử lại sau.", 502, "gemini_error"));
    }

    private async Task<JsonDocument> PostGeminiAsync(string model, object payload, CancellationToken ct)
    {
        var url = $"{ApiBase}/{Uri.EscapeDataString(model)}:generateContent";
        using var req = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };
        req.Headers.Add("x-goog-api-key", _apiKey);

        HttpResponseMessage res;
        try
        {
            res = await _http.SendAsync(req, ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (TaskCanceledException)
        {
            throw new TikTokApiException("Gemini phản hồi quá chậm (timeout). Hãy thử lại.", 504, "gemini_timeout");
        }
        catch (HttpRequestException ex)
        {
            _logger.LogWarning(ex, "Gemini network error on model={Model}", model);
            throw new TikTokApiException("Không thể kết nối đến máy chủ Gemini. Hãy thử lại sau.", 502, "gemini_network_error");
        }

        using (res)
        {
            var raw = await res.Content.ReadAsStringAsync(ct);
            JsonDocument? doc = null;
            try { doc = JsonDocument.Parse(raw); } catch { /* handled below */ }

            if (!res.IsSuccessStatusCode)
            {
                var errMsg = TryReadErrorMessage(doc?.RootElement) ?? $"HTTP {(int)res.StatusCode}";
                doc?.Dispose();
                _logger.LogWarning("Gemini model={Model} failed: HTTP {Status} msg={Msg}", model, (int)res.StatusCode, errMsg);

                if (res.StatusCode == HttpStatusCode.TooManyRequests)
                {
                    if (IsDailyQuotaMessage(errMsg) || errMsg.Contains("limit: 0", StringComparison.OrdinalIgnoreCase) || errMsg.Contains("PerDay", StringComparison.OrdinalIgnoreCase))
                        throw new TikTokApiException($"Model {model} đã hết hạn mức ngày hôm nay.", 429, "gemini_quota_exhausted");
                    throw new TikTokApiException("Gemini tạm giới hạn tốc độ (429). Đợi khoảng 15–30 giây rồi thử lại.", 429, "gemini_rate_limited");
                }
                if (res.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
                    throw new TikTokApiException("Cấu hình GEMINI_API_KEY không hợp lệ hoặc chưa được cấp quyền.", 502, "gemini_auth_error");
                if (res.StatusCode == HttpStatusCode.NotFound)
                    throw new TikTokApiException($"Model Gemini '{model}' không khả dụng.", 502, "gemini_model_not_found");
                if (res.StatusCode == HttpStatusCode.BadRequest)
                    throw new TikTokApiException($"Yêu cầu không hợp lệ hoặc bị Gemini từ chối: {errMsg}", 400, "gemini_bad_request");

                throw new TikTokApiException($"Máy chủ Gemini tạm gặp sự cố (HTTP {(int)res.StatusCode}).", res.StatusCode == HttpStatusCode.ServiceUnavailable ? 503 : 502, "gemini_server_error");
            }

            if (doc is null)
                throw new TikTokApiException("Gemini trả về dữ liệu không phải JSON.", 502, "gemini_invalid_json");

            if (doc.RootElement.TryGetProperty("promptFeedback", out var pf)
                && pf.TryGetProperty("blockReason", out var br)
                && br.ValueKind == JsonValueKind.String
                && br.GetString() is { Length: > 0 } reason)
            {
                doc.Dispose();
                throw new TikTokApiException($"Nội dung bị bộ lọc an toàn của Gemini chặn ({reason}). Hãy điều chỉnh câu chữ dịu hơn.", 400, "gemini_blocked");
            }

            return doc;
        }
    }

    private Task DelayWithJitterAsync(int attempt, CancellationToken ct)
    {
        if (_retryBaseDelay <= TimeSpan.Zero) return Task.CompletedTask;
        var baseMs = _retryBaseDelay.TotalMilliseconds * Math.Pow(2, attempt - 1);
        var jitterMs = Random.Shared.Next(0, Math.Max(1, (int)(baseMs * 0.3)));
        return Task.Delay(TimeSpan.FromMilliseconds(baseMs + jitterMs), ct);
    }

    private static bool IsDailyQuotaMessage(string? msg)
    {
        if (string.IsNullOrWhiteSpace(msg)) return false;
        return msg.Contains("daily free allocation", StringComparison.OrdinalIgnoreCase)
            || msg.Contains("used up your daily", StringComparison.OrdinalIgnoreCase)
            || msg.Contains("10,000 neurons", StringComparison.OrdinalIgnoreCase)
            || msg.Contains("per day limit exceeded", StringComparison.OrdinalIgnoreCase)
            || msg.Contains("RequestsPerDay", StringComparison.OrdinalIgnoreCase);
    }

    private static DateTimeOffset NextUtcMidnight(DateTimeOffset now)
    {
        var d = now.UtcDateTime.Date.AddDays(1);
        return new DateTimeOffset(d, TimeSpan.Zero);
    }

    private static string FormatVietnamTime(DateTimeOffset utc)
    {
        var vn = utc.ToOffset(TimeSpan.FromHours(7));
        return $"{vn:HH:mm} ngày {vn:dd/MM}";
    }

    private static string BuildQuotaExhaustedMessage(DateTimeOffset resetAtUtc) =>
        $"Hết hạn mức tạo ảnh miễn phí trong ngày (10.000 neurons Cloudflare). Hạn mức tự mở lại lúc {FormatVietnamTime(resetAtUtc)} (giờ VN) — tạm thời hãy dùng nút \"Up ảnh máy\".";

    private static void PruneCache<T>(ConcurrentDictionary<string, (T Value, DateTimeOffset ExpiresAt)> cache, int maxEntries, DateTimeOffset now)
    {
        foreach (var kv in cache)
            if (kv.Value.ExpiresAt <= now) cache.TryRemove(kv.Key, out _);

        if (cache.Count >= maxEntries)
        {
            foreach (var kv in cache.OrderBy(k => k.Value.ExpiresAt).Take(cache.Count - maxEntries + 1))
                cache.TryRemove(kv.Key, out _);
        }
    }

    private static string ComputeHash(string input) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(input)));

    private static string SoftenImagePrompt(string input)
    {
        var cleaned = Regex.Replace(
            input,
            @"\b(blood|bleeding|knife|weapon|gun|dead|death|corpse|naked|nude|sex|sensual|bed|bedroom|underwear|crying|sobbing|tears|violence|violent|kill|murder|suicide|slap|hit|punch|fight|ghost|horror|terrifying|scream|screaming|choke|dark silhouette|unfamiliar|shadowed|bruise|wound|injury|hospital|pills|drug|alcohol|drunk|fire|burning|drown|trap|locked|stranger|stalk|stalker)\b",
            "quiet",
            RegexOptions.IgnoreCase);
        return TrimLimit($"{cleaned}. Realistic 35mm Vietnamese cinema film still, warm soft lighting, calm authentic scene, no text, no anime, no cartoon, no watermark.", 1500);
    }

    private static (string? Message, int? Code) TryReadCloudflareError(JsonElement? root)
    {
        if (root is not { } r) return (null, null);
        if (r.TryGetProperty("errors", out var errs) && errs.ValueKind == JsonValueKind.Array && errs.GetArrayLength() > 0)
        {
            var first = errs[0];
            string? msg = first.TryGetProperty("message", out var m) && m.ValueKind == JsonValueKind.String ? TrimLimit(m.GetString(), 240) : null;
            int? code = first.TryGetProperty("code", out var c) && c.TryGetInt32(out var ci) ? ci : null;
            return (msg, code);
        }
        return (null, null);
    }

    private static string ExtractText(JsonElement root)
    {
        if (!root.TryGetProperty("candidates", out var cands) || cands.ValueKind != JsonValueKind.Array || cands.GetArrayLength() == 0)
            return "";
        var first = cands[0];
        if (!first.TryGetProperty("content", out var content) || !content.TryGetProperty("parts", out var parts) || parts.ValueKind != JsonValueKind.Array)
            return "";
        var sb = new StringBuilder();
        foreach (var p in parts.EnumerateArray())
        {
            if (p.TryGetProperty("thought", out var th) && th.ValueKind == JsonValueKind.True) continue;
            if (p.TryGetProperty("text", out var tx) && tx.ValueKind == JsonValueKind.String)
                sb.Append(tx.GetString());
        }
        return sb.ToString();
    }

    private static bool TryExtractInlineData(JsonElement root, out string mimeType, out string dataBase64)
    {
        mimeType = "";
        dataBase64 = "";
        if (!root.TryGetProperty("candidates", out var cands) || cands.ValueKind != JsonValueKind.Array)
            return false;
        foreach (var cand in cands.EnumerateArray())
        {
            if (!cand.TryGetProperty("content", out var content) || !content.TryGetProperty("parts", out var parts) || parts.ValueKind != JsonValueKind.Array)
                continue;
            foreach (var p in parts.EnumerateArray())
            {
                JsonElement inline;
                if (p.TryGetProperty("inlineData", out var camel)) inline = camel;
                else if (p.TryGetProperty("inline_data", out var snake)) inline = snake;
                else continue;

                if (inline.TryGetProperty("data", out var d) && d.ValueKind == JsonValueKind.String && d.GetString() is { Length: > 0 } b64)
                {
                    dataBase64 = b64;
                    if (inline.TryGetProperty("mimeType", out var mt) && mt.ValueKind == JsonValueKind.String) mimeType = mt.GetString() ?? "";
                    else if (inline.TryGetProperty("mime_type", out var mt2) && mt2.ValueKind == JsonValueKind.String) mimeType = mt2.GetString() ?? "";
                    return true;
                }
            }
        }
        return false;
    }

    private static string? TryReadErrorMessage(JsonElement? root)
    {
        if (root is not { } r) return null;
        if (r.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.Object && err.TryGetProperty("message", out var msg))
            return TrimLimit(msg.GetString(), 240);
        return null;
    }

    private static string StripJsonFence(string text)
    {
        var t = text.Trim();
        if (t.StartsWith("```"))
        {
            var firstNl = t.IndexOf('\n');
            if (firstNl >= 0) t = t[(firstNl + 1)..];
            if (t.EndsWith("```")) t = t[..^3];
            t = t.Trim();
        }
        return t;
    }

    private static int ParseSampleRate(string mime)
    {
        if (string.IsNullOrEmpty(mime)) return 24000;
        var idx = mime.IndexOf("rate=", StringComparison.OrdinalIgnoreCase);
        if (idx < 0) return 24000;
        var start = idx + 5;
        var end = start;
        while (end < mime.Length && char.IsDigit(mime[end])) end++;
        return int.TryParse(mime[start..end], out var r) && r is >= 8000 and <= 96000 ? r : 24000;
    }

    public static double ReadWavDurationSec(byte[] wav)
    {
        if (wav.Length < 44) return 0.5;
        var byteRate = BitConverter.ToInt32(wav, 28);
        if (byteRate <= 0)
        {
            var channels = Math.Max(1, (int)BitConverter.ToInt16(wav, 22));
            var sampleRate = BitConverter.ToInt32(wav, 24);
            var bits = Math.Max(8, (int)BitConverter.ToInt16(wav, 34));
            byteRate = sampleRate > 0 ? sampleRate * channels * (bits / 8) : 48000;
        }
        // Walk RIFF subchunks to find exact "data" chunk size
        var offset = 12;
        while (offset + 8 <= wav.Length)
        {
            var id = Encoding.ASCII.GetString(wav, offset, 4);
            var size = BitConverter.ToInt32(wav, offset + 4);
            if (id == "data" && size > 0)
            {
                var actual = Math.Min(size, wav.Length - (offset + 8));
                return Math.Round(Math.Max(0.5, actual / (double)byteRate), 2);
            }
            if (size < 0) break;
            offset += 8 + size + (size % 2);
        }
        return Math.Round(Math.Max(0.5, (wav.Length - 44) / (double)byteRate), 2);
    }

    private static byte[] WrapPcmAsWav(byte[] pcm, int sampleRate, short channels, short bitsPerSample)
    {
        var byteRate = sampleRate * channels * (bitsPerSample / 8);
        var blockAlign = (short)(channels * (bitsPerSample / 8));
        var wav = new byte[44 + pcm.Length];
        using var ms = new MemoryStream(wav);
        using var bw = new BinaryWriter(ms, Encoding.ASCII, leaveOpen: true);
        bw.Write("RIFF"u8);
        bw.Write(36 + pcm.Length);
        bw.Write("WAVE"u8);
        bw.Write("fmt "u8);
        bw.Write(16);
        bw.Write((short)1);
        bw.Write(channels);
        bw.Write(sampleRate);
        bw.Write(byteRate);
        bw.Write(blockAlign);
        bw.Write(bitsPerSample);
        bw.Write("data"u8);
        bw.Write(pcm.Length);
        bw.Write(pcm);
        return wav;
    }

    private static string NormalizeModel(string? value, string fallback)
    {
        var v = value?.Trim() ?? "";
        if (string.IsNullOrEmpty(v)) return fallback;
        return v.StartsWith("models/", StringComparison.OrdinalIgnoreCase) ? v[7..] : v;
    }

    internal static string CleanNarrationForTts(string input)
    {
        var s = Regex.Replace(input, @"\[[^\]]*\]", " ");
        s = Regex.Replace(s, @"^\s*(lời kể|dẫn chuyện|người kể|narration)\s*:\s*", "", RegexOptions.IgnoreCase);
        s = Regex.Replace(s, @"\s+", " ").Trim();
        return s.Trim('"', '“', '”');
    }

    private static string TrimLimit(string? value, int maxLen)
    {
        if (string.IsNullOrWhiteSpace(value)) return "";
        var t = value.Trim();
        return t.Length <= maxLen ? t : t[..maxLen];
    }

    private static string GetStr(JsonElement el, string name) =>
        el.TryGetProperty(name, out var prop) && prop.ValueKind == JsonValueKind.String ? (prop.GetString() ?? "").Trim() : "";

    private static string ShortenSubtitle(string narration)
    {
        var words = narration.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return words.Length <= 18 ? narration : string.Join(' ', words.Take(18)) + "…";
    }
}
