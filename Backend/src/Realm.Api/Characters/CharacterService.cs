using System.Text.Json;
using Dapper;
using Npgsql;
using Realm.Api.Common;
using Realm.Api.Homes;
using Realm.Domain;

namespace Realm.Api.Characters;

/// <param name="Items">What the newcomer has on. They own every free piece from the first moment.</param>
public sealed record CreateCharacterRequest(string? Name, int Age, string? DisplayGender, Dictionary<string, decimal>? Appearance, string[]? Items = null);
public sealed record LookRequest(string? DisplayGender, Dictionary<string, decimal>? Appearance, string[]? Items);
public sealed record CharacterSummary { public Guid Id { get; init; } public string Name { get; init; } = ""; public int Age { get; init; } public string DisplayGender { get; init; } = ""; public DateTime CreatedAt { get; init; } }
public sealed record StatValue { public string Key { get; init; } = ""; public string Category { get; init; } = ""; public string Name { get; init; } = ""; public string Unit { get; init; } = ""; public decimal Value { get; init; } public decimal Min { get; init; } public decimal? Max { get; init; } }

public sealed class CharacterService(NpgsqlDataSource source, HomeService homes)
{
    private sealed record LimitRow { public string Key { get; init; } = ""; public decimal Min { get; init; } public decimal Max { get; init; } public decimal Default { get; init; } }
    private sealed record OutfitRow { public Guid Id { get; init; } public string Name { get; init; } = ""; public bool IsEquipped { get; init; } public string[] Items { get; init; } = []; }

    /// <summary>Someone else's character is reported as missing, so IDs cannot be probed.</summary>
    public static async Task EnsureOwnedAsync(NpgsqlConnection db, Guid userId, Guid characterId)
    {
        if (!await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM characters WHERE id = @characterId AND user_id = @userId AND deleted_at IS NULL)", new { userId, characterId }))
            throw AppException.NotFound("Character");
    }

    public async Task<object> CreateAsync(Guid userId, CreateCharacterRequest request, string? ip)
    {
        var name = request.Name?.Trim() ?? "";
        if (name.Length is < 2 or > 40 || !name.All(c => char.IsLetter(c) || char.GetUnicodeCategory(c) == System.Globalization.UnicodeCategory.NonSpacingMark || c is ' ' or '\'' or '-')) throw AppException.Invalid("Name must be 2-40 letters.");
        if (request.Age is < 18 or > 100) throw AppException.Invalid("Age must be between 18 and 100.");
        EnsureGender(request.DisplayGender);
        // The connection is returned to the pool before GetAsync asks for one; holding both could exhaust it.
        var id = await InsertAsync(userId, request, name, ip);
        return await GetAsync(userId, id);
    }

    private async Task<Guid> InsertAsync(Guid userId, CreateCharacterRequest request, string name, string? ip)
    {
        await using var db = await source.OpenConnectionAsync();
        await using var tx = await db.BeginTransactionAsync();
        var appearance = await ResolveAppearanceAsync(db, request.Appearance);
        // The profile row lock serialises creation, so parallel requests cannot exceed the limit.
        var max = await db.ExecuteScalarAsync<int>("SELECT max_characters FROM player_profiles WHERE user_id = @userId FOR UPDATE", new { userId });
        if (await db.ExecuteScalarAsync<int>("SELECT count(*) FROM characters WHERE user_id = @userId AND deleted_at IS NULL", new { userId }) >= max)
            throw AppException.Conflict("character_limit", $"An account can have at most {max} characters.");
        Guid id;
        try
        {
            id = await db.ExecuteScalarAsync<Guid>("INSERT INTO characters(user_id, name, age, display_gender) VALUES (@userId, normalize(@name, NFC)::citext, @Age, @DisplayGender) RETURNING id", new { userId, name, request.Age, request.DisplayGender });
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation) { throw AppException.Conflict("name_taken", "This character name is already taken."); }
        await db.ExecuteAsync("""
            INSERT INTO character_appearances(character_id, parameters) VALUES (@id, @appearance::jsonb);
            INSERT INTO character_stats(character_id, stat_key, value) SELECT @id, key, default_value FROM stat_definitions WHERE storage = 'stored';
            INSERT INTO character_clothing(character_id, item_code) SELECT @id, code FROM clothing_items WHERE is_starter;
            WITH a AS (INSERT INTO ledger_accounts(kind, character_id) VALUES ('wallet', @id) RETURNING id)
            INSERT INTO wallets(character_id, ledger_account_id) SELECT @id, id FROM a;
            """, new { id, appearance });
        if (request.Items is { Length: > 0 } items) await WearAsync(db, id, items);
        await GrantStartingMoneyAsync(db, userId, id);
        await HomeService.OpenBankAccountAsync(db, id);
        var home = await homes.GrantAsync(db, userId, id);
        await Audit.WriteAsync(db, userId, "character.create", "character", id.ToString(), ip);
        await tx.CommitAsync();
        homes.Announce(home);
        return id;
    }

    // Once per account, not per character: creating more characters cannot mint more money.
    private static Task GrantStartingMoneyAsync(NpgsqlConnection db, Guid userId, Guid characterId) => db.ExecuteAsync("""
        WITH t AS (INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, actor_user_id, description)
                   VALUES ('starting_grant', 'starting_grant', @userId::text, @userId, 'Tiền khởi đầu')
                   ON CONFLICT (idempotency_scope, idempotency_key) DO NOTHING RETURNING id),
             c AS (SELECT (value #>> '{}')::bigint AS amount FROM system_configs WHERE key = 'newcomer_grant_cents')
        INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after)
        SELECT t.id, a.id, CASE WHEN a.code = 'ISSUANCE' THEN -c.amount ELSE c.amount END, 0
        FROM t, c, ledger_accounts a WHERE a.code = 'ISSUANCE' OR a.id = (SELECT ledger_account_id FROM wallets WHERE character_id = @characterId)
        ORDER BY a.id
        """, new { userId, characterId });

    internal static void EnsureGender(string? gender) { if (gender is not ("female" or "male" or "unspecified")) throw AppException.Invalid("Display gender must be female, male or unspecified."); }

    /// <summary>Checks an appearance and fills in what is missing. The answer is what the database keeps.</summary>
    internal static async Task<string> ResolveAppearanceAsync(NpgsqlConnection db, Dictionary<string, decimal>? requested)
    {
        var limits = (await db.QueryAsync<LimitRow>("SELECT key, min_value AS min, max_value AS max, default_value AS default FROM appearance_parameters"))
            .Select(l => new AppearanceLimit(l.Key, l.Min, l.Max, l.Default)).ToArray();
        var (values, errors) = AppearanceRules.Resolve(requested ?? [], limits);
        return errors.Count == 0 ? JsonSerializer.Serialize(values) : throw AppException.Invalid("Appearance is not valid.", errors);
    }

    public async Task<IEnumerable<CharacterSummary>> ListAsync(Guid userId)
    {
        await using var db = await source.OpenConnectionAsync();
        return await db.QueryAsync<CharacterSummary>("SELECT id, name::text, age::int, display_gender, created_at FROM characters WHERE user_id = @userId AND deleted_at IS NULL ORDER BY created_at", new { userId });
    }

    public async Task<object> GetAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync();
        await EnsureOwnedAsync(db, userId, id);
        var summary = await db.QuerySingleAsync<CharacterSummary>("SELECT id, name::text, age::int, display_gender, created_at FROM characters WHERE id = @id", new { id });
        var appearance = await db.ExecuteScalarAsync<string>("SELECT parameters::text FROM character_appearances WHERE character_id = @id", new { id });
        var stats = await db.QueryAsync<StatValue>("""
            SELECT d.key, d.category, d.name_vi AS name, d.unit, d.min_value AS min, d.max_value AS max,
              CASE d.key
                WHEN 'cash' THEN (SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = @id)
                WHEN 'debt' THEN (SELECT coalesce(sum(outstanding), 0) FROM loans WHERE borrower_character_id = @id)
                WHEN 'unpaid_fines' THEN (SELECT coalesce(sum(amount), 0) FROM fines WHERE character_id = @id AND status = 'unpaid')
                WHEN 'convictions' THEN (SELECT count(*) FROM violations WHERE suspect_character_id = @id AND status = 'convicted')
                ELSE s.value END AS value
            FROM stat_definitions d LEFT JOIN character_stats s ON s.stat_key = d.key AND s.character_id = @id ORDER BY d.category, d.key
            """, new { id });
        return new { character = summary, appearance = JsonSerializer.Deserialize<Dictionary<string, decimal>>(appearance!), stats };
    }

    /// <summary>A new look out of the dressing room: body, face, hair and clothes change together or not at all.</summary>
    public async Task<object> ChangeLookAsync(Guid userId, Guid id, LookRequest request)
    {
        EnsureGender(request.DisplayGender);
        await using (var db = await source.OpenConnectionAsync())
        {
            await EnsureOwnedAsync(db, userId, id);
            await using var tx = await db.BeginTransactionAsync();
            await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR UPDATE", new { id });
            var parameters = await ResolveAppearanceAsync(db, request.Appearance);
            await db.ExecuteAsync("UPDATE characters SET display_gender = @DisplayGender WHERE id = @id AND display_gender <> @DisplayGender; UPDATE character_appearances SET parameters = @parameters::jsonb WHERE character_id = @id", new { id, request.DisplayGender, parameters });
            await WearAsync(db, id, request.Items ?? []);
            await tx.CommitAsync();
        }
        return await GetAsync(userId, id);
    }

    public async Task<object> GetWardrobeAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync();
        await EnsureOwnedAsync(db, userId, id);
        var items = await db.QueryAsync<string>("SELECT o.item_code FROM character_clothing o JOIN clothing_items i ON i.code = o.item_code WHERE o.character_id = @id AND i.asset_status = 'final' ORDER BY o.item_code", new { id });
        var outfits = await db.QueryAsync<OutfitRow>("""
            SELECT o.id, o.name, o.is_equipped, coalesce(array_agg(i.item_code ORDER BY i.item_code) FILTER (WHERE i.item_code IS NOT NULL), '{}') AS items
            FROM character_outfits o LEFT JOIN character_outfit_items i ON i.outfit_id = o.id WHERE o.character_id = @id GROUP BY o.id ORDER BY o.name
            """, new { id });
        return new { items, outfits };
    }

    private const string Everyday = "Mặc hằng ngày";
    private const int MostItems = 10;

    /// <summary>Puts clothes on. Only what the character owns, one thing for every part of the body, and nobody without a top and a bottom.</summary>
    private static async Task WearAsync(NpgsqlConnection db, Guid id, string[] requested)
    {
        var items = requested.Distinct().ToArray();
        if (items.Length is 0 or > MostItems) throw AppException.Invalid($"Between 1 and {MostItems} things can be worn.");
        var slots = (await db.QueryAsync<string>("SELECT c.slot FROM character_clothing o JOIN clothing_items c ON c.code = o.item_code WHERE o.character_id = @id AND o.item_code = ANY(@items) AND c.asset_status = 'final'", new { id, items })).ToArray();
        if (slots.Length != items.Length) throw AppException.Invalid("The character does not own every item.");
        if (slots.Distinct().Count() != slots.Length || (slots.Contains("dress") && (slots.Contains("top") || slots.Contains("bottom")))) throw AppException.Invalid("Two items use the same body slot.");
        if (!slots.Contains("dress") && !(slots.Contains("top") && slots.Contains("bottom"))) throw AppException.Invalid("Something for the upper and the lower body is missing.");
        await db.ExecuteAsync("""
            UPDATE character_outfits SET is_equipped = false WHERE character_id = @id AND is_equipped AND name <> @Everyday;
            INSERT INTO character_outfits(character_id, name, is_equipped) VALUES (@id, @Everyday, true) ON CONFLICT (character_id, name) DO UPDATE SET is_equipped = true;
            DELETE FROM character_outfit_items i USING character_outfits o WHERE o.id = i.outfit_id AND o.character_id = @id AND o.name = @Everyday;
            INSERT INTO character_outfit_items(outfit_id, character_id, item_code) SELECT o.id, @id, i FROM character_outfits o CROSS JOIN unnest(@items) i WHERE o.character_id = @id AND o.name = @Everyday;
            """, new { id, items, Everyday });
    }
}
