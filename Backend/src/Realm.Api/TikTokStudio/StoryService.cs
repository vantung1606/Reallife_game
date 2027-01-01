using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Realm.Api.TikTokStudio;

public sealed record StoryVoiceInfo(string Id, string Label, string Gender, string Vibe);

public sealed record StoryConfigStatus(
    bool Configured,
    string TextModel,
    string ImageModel,
    string TtsModel,
    StoryVoiceInfo[] Voices,
    string ImageProvider = "gemini");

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
/// Server-side Gemini AI service for TikTok Storytelling Video Studio.
/// Uses a single GEMINI_API_KEY env var for Vietnamese scripts, 9:16 scene images, and Vietnamese narration WAV audio.
/// </summary>
public sealed class StoryService
{
    private const string ApiBase = "https://generativelanguage.googleapis.com/v1beta/models";
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(90) };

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

    private bool HasCloudflareImages => !string.IsNullOrEmpty(_cfAccountId) && !string.IsNullOrEmpty(_cfApiToken);

    public StoryService(IConfiguration configuration, ILogger<StoryService> logger)
    {
        _logger = logger;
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
            HasCloudflareImages ? "cloudflare" : "gemini");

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
                    var narration = GetStr(item, "narration");
                    var subtitle = GetStr(item, "subtitle");
                    var imagePrompt = GetStr(item, "imagePrompt");
                    var motion = GetStr(item, "motion");
                    if (string.IsNullOrWhiteSpace(narration)) continue;
                    if (!AllowedMotions.Contains(motion)) motion = idx % 2 == 1 ? "zoom_in" : "pan_left";
                    if (string.IsNullOrWhiteSpace(subtitle)) subtitle = ShortenSubtitle(narration);
                    if (string.IsNullOrWhiteSpace(imagePrompt)) imagePrompt = "Atmospheric vertical 9:16 cinematic Vietnamese drama scene, warm tungsten lighting, emotional storytelling";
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

        if (HasCloudflareImages)
        {
            return await GenerateCloudflareImageAsync(TrimLimit(combined.ToString(), 1600), ct);
        }

        EnsureConfigured();
        var body = new
        {
            contents = new[]
            {
                new { parts = new[] { new { text = combined.ToString() } } }
            },
            generationConfig = new
            {
                responseModalities = new[] { "IMAGE" },
                imageConfig = new
                {
                    aspectRatio = "9:16"
                }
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
        for (var i = 0; i < attempts.Length; i++)
        {
            HttpContent content;
            if (isFlux2)
            {
                var mp = new MultipartFormDataContent
                {
                    { new StringContent(attempts[i], Encoding.UTF8), "prompt" },
                    { new StringContent("576"), "width" },
                    { new StringContent("1024"), "height" }
                };
                content = mp;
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
                res = await Http.SendAsync(req, ct);
            }
            catch (TaskCanceledException) when (!ct.IsCancellationRequested)
            {
                lastError = new TikTokApiException("Cloudflare Workers AI phản hồi quá chậm (timeout). Hãy thử lại.", 504, "cf_timeout");
                if (i < attempts.Length - 1) { await Task.Delay(800, ct); continue; }
                throw lastError;
            }

            using (res)
            {
                var contentType = res.Content.Headers.ContentType?.MediaType ?? "";
                if (res.IsSuccessStatusCode && contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
                {
                    var imgBytes = await res.Content.ReadAsByteArrayAsync(ct);
                    if (imgBytes.Length > 1000)
                        return new StoryImageResult(contentType, Convert.ToBase64String(imgBytes));
                }

                var raw = await res.Content.ReadAsStringAsync(ct);
                JsonDocument? doc = null;
                try { doc = JsonDocument.Parse(raw); } catch { /* handled below */ }

                if (!res.IsSuccessStatusCode)
                {
                    var (errMsg, errCode) = TryReadCloudflareError(doc?.RootElement);
                    doc?.Dispose();
                    _logger.LogWarning("Cloudflare image attempt {Attempt} model={Model} failed: HTTP {Status} code={Code} msg={Msg}", i + 1, _cfImageModel, (int)res.StatusCode, errCode, errMsg);

                    if (res.StatusCode == HttpStatusCode.TooManyRequests)
                        throw new TikTokApiException($"Cloudflare tạm giới hạn tốc độ (429): {errMsg ?? "rate limit"}. Hãy đợi vài giây rồi thử lại.", 429, "cf_rate_limited");
                    if (res.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
                        throw new TikTokApiException($"CF_API_TOKEN không hợp lệ hoặc thiếu quyền Workers AI ({(int)res.StatusCode}): {errMsg ?? "unauthorized"}", 502, "cf_auth_error");

                    var isSafetyOrBad = errCode == 8007 || res.StatusCode == HttpStatusCode.BadRequest || (errMsg?.Contains("NSFW", StringComparison.OrdinalIgnoreCase) ?? false);
                    var isTransient = (int)res.StatusCode >= 500;
                    lastError = isSafetyOrBad
                        ? new TikTokApiException("Mô tả cảnh bị bộ lọc an toàn ảnh chặn. Hãy sửa nhẹ lời mô tả cảnh rồi thử lại.", 400, "cf_nsfw_blocked")
                        : new TikTokApiException($"Lỗi tạo ảnh Cloudflare ({(int)res.StatusCode}): {errMsg ?? "unknown"}", 502, "cf_image_error");

                    if ((isSafetyOrBad || isTransient) && i < attempts.Length - 1)
                    {
                        if (isTransient) await Task.Delay(900, ct);
                        continue;
                    }
                    throw lastError;
                }

                if (doc is null)
                {
                    lastError = new TikTokApiException("Cloudflare trả về dữ liệu không hợp lệ.", 502, "cf_invalid_json");
                    if (i < attempts.Length - 1) continue;
                    throw lastError;
                }

                using (doc)
                {
                    if (!doc.RootElement.TryGetProperty("result", out var resultEl)
                        || !resultEl.TryGetProperty("image", out var imgEl)
                        || imgEl.ValueKind != JsonValueKind.String
                        || imgEl.GetString() is not { Length: > 0 } b64)
                    {
                        var (errMsg, _) = TryReadCloudflareError(doc.RootElement);
                        lastError = new TikTokApiException($"Cloudflare không trả về ảnh: {errMsg ?? "Không có dữ liệu ảnh"}", 502, "cf_no_image");
                        if (i < attempts.Length - 1) continue;
                        throw lastError;
                    }

                    var mime = b64.StartsWith("iVBOR", StringComparison.Ordinal) ? "image/png" : "image/jpeg";
                    return new StoryImageResult(mime, b64);
                }
            }
        }

        throw lastError ?? new TikTokApiException("Không tạo được ảnh từ Cloudflare.", 502, "cf_image_error");
    }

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

    public async Task<StoryTtsResult> GenerateTtsAsync(StoryTtsRequest req, CancellationToken ct)
    {
        EnsureConfigured();
        // CRITICAL: Gemini TTS reads contents.parts.text VERBATIM — never prepend instructions or style labels!
        var text = CleanNarrationForTts(TrimLimit(req.Text, 1200));
        if (string.IsNullOrWhiteSpace(text))
            throw new TikTokApiException("Thiếu lời kể để tạo giọng đọc.", 400, "missing_text");

        var voice = req.Voice?.Trim() ?? "Aoede";
        if (!AllowedVoices.Contains(voice)) voice = "Aoede";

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
            throw new TikTokApiException("Gemini TTS không trả về âm thanh. Hãy thử lại.", 502, "gemini_no_audio");

        byte[] rawBytes;
        try
        {
            rawBytes = Convert.FromBase64String(b64);
        }
        catch
        {
            throw new TikTokApiException("Dữ liệu âm thanh từ Gemini không hợp lệ.", 502, "gemini_bad_audio");
        }

        if (rawBytes.Length == 0)
            throw new TikTokApiException("Gemini trả về file âm thanh rỗng.", 502, "gemini_empty_audio");

        // Gemini TTS returns raw 24kHz 16-bit mono PCM (audio/L16;codec=pcm;rate=24000). Wrap with RIFF WAV header for browsers.
        var isAlreadyWav = rawBytes.Length > 12
            && rawBytes[0] == (byte)'R' && rawBytes[1] == (byte)'I' && rawBytes[2] == (byte)'F' && rawBytes[3] == (byte)'F';

        if (isAlreadyWav)
        {
            var wavSec = Math.Round(Math.Max(0.5, (rawBytes.Length - 44) / 48000.0), 2);
            return new StoryTtsResult("audio/wav", b64, wavSec);
        }

        var sampleRate = ParseSampleRate(rawMime);
        var wavBytes = WrapPcmAsWav(rawBytes, sampleRate, channels: 1, bitsPerSample: 16);
        var durationSec = Math.Round(Math.Max(0.5, rawBytes.Length / (double)(sampleRate * 2)), 2);
        return new StoryTtsResult("audio/wav", Convert.ToBase64String(wavBytes), durationSec);
    }

    private void EnsureConfigured()
    {
        if (string.IsNullOrEmpty(_apiKey))
            throw new TikTokApiException("Chưa gắn GEMINI_API_KEY trên server Railway. Vui lòng thêm biến môi trường GEMINI_API_KEY để bật tạo kịch bản, ảnh 9:16 và giọng đọc AI.", 503, "gemini_not_configured");
    }

    private async Task<JsonDocument> PostGeminiWithFallbackAsync(string[] models, object payload, CancellationToken ct)
    {
        TikTokApiException? lastRetryable = null;
        foreach (var model in models)
        {
            try
            {
                return await PostGeminiAsync(model, payload, ct);
            }
            catch (TikTokApiException ex) when (ex.StatusCode is 429 or 503 or 504 || ex.Code == "gemini_model_not_found")
            {
                lastRetryable = ex;
            }
        }
        throw lastRetryable is { StatusCode: 429 }
            ? new TikTokApiException("Tất cả model Gemini miễn phí đang chạm giới hạn tốc độ tạm thời (429). Vui lòng đợi 15–30 giây rồi bấm lại nhé.", 429, "gemini_rate_limited")
            : (lastRetryable ?? new TikTokApiException("Không gọi được Gemini lúc này. Hãy thử lại sau vài giây.", 502, "gemini_error"));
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
            res = await Http.SendAsync(req, ct);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new TikTokApiException("Gemini phản hồi quá chậm (timeout). Hãy thử lại.", 504, "gemini_timeout");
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

                if (res.StatusCode == HttpStatusCode.TooManyRequests)
                    throw new TikTokApiException($"Gemini tạm giới hạn tốc độ (429): {errMsg}. Hãy đợi vài giây rồi thử lại.", 429, "gemini_rate_limited");
                if (res.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
                    throw new TikTokApiException($"GEMINI_API_KEY không hợp lệ hoặc chưa bật quyền ({(int)res.StatusCode}): {errMsg}", 502, "gemini_auth_error");
                if (res.StatusCode == HttpStatusCode.NotFound)
                    throw new TikTokApiException($"Không tìm thấy model '{model}' (404). Kiểm tra biến GEMINI_*_MODEL trên Railway.", 502, "gemini_model_not_found");
                if (res.StatusCode == HttpStatusCode.BadRequest)
                    throw new TikTokApiException($"Yêu cầu bị Gemini từ chối: {errMsg}", 400, "gemini_bad_request");

                throw new TikTokApiException($"Lỗi Gemini ({(int)res.StatusCode}): {errMsg}", 502, "gemini_error");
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
        bw.Write(16); // PCM chunk size
        bw.Write((short)1); // PCM format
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

    private static string CleanNarrationForTts(string input)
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

