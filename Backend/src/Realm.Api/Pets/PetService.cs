using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.Realtime;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Pets;

public sealed record AdoptRequest(string? Breed, string? Name);
public sealed record NamePetRequest(string? Name);
public sealed record CareRequest(string? Care);

/// <summary>Adopting, naming and caring for pets. What a pet needs goes on in real time and is reckoned up whenever somebody looks.</summary>
public sealed class PetService(NpgsqlDataSource source, WorldServer world, Garage garage, Walks walks, WorldMap map)
{
    /// <summary>Pets one person can look after, and minutes until the same care brings the two closer again.</summary>
    public const int Most = 10; private const double Closer = 8;
    private sealed record Row { public Guid Id { get; init; } public string Breed { get; init; } = ""; public string Name { get; init; } = ""; public decimal Food { get; init; } public decimal Water { get; init; } public decimal Clean { get; init; } public decimal Rest { get; init; } public decimal Mood { get; init; } public decimal Bond { get; init; } public DateTime SeenAt { get; init; } public DateTime[] CaredAt { get; init; } = []; public bool Companion { get; init; } public int WalkedM { get; init; } public DateTime AdoptedAt { get; init; } }
    private static PetNeeds Now(Row r) => new PetNeeds((double)r.Food, (double)r.Water, (double)r.Clean, (double)r.Rest, (double)r.Mood, (double)r.Bond).After((DateTime.UtcNow - DateTime.SpecifyKind(r.SeenAt, DateTimeKind.Utc)).TotalHours);
    private const string Columns = "SELECT id, breed, name, food, water, clean, rest, mood, bond, seen_at, cared_at, companion, walked_m, adopted_at FROM pets ";
    private Lot? Center => map.Lots.FirstOrDefault(l => l.Kind == "pet_center");
    private bool Here(Guid id) => Center is { } l && world.LotOf(id) == map.IndexOf(l.ParcelId);

    public async Task<object> ViewAsync(Guid userId, Guid id)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var rows = (await db.QueryAsync<Row>(Columns + "WHERE character_id = @id ORDER BY adopted_at", new { id })).ToArray(); var out_ = await garage.Ask(() => world.Playing(id)?.Pet is { } p ? (p.Key, p.Needs, p.Order) : ((Guid, PetNeeds, string)?)null);
        var l = Center; var b = l?.Building; return new
        {
            breeds = Breed.All.Select(q => new { q.Code, q.Kind, q.Name, q.About, q.Price }), most = Most, here = Here(id), prices = PetNeeds.Cares.ToDictionary(c => c, PetNeeds.Price), center = b is null ? null : new { name = l!.Name, x = (b.Footprint.X0 + b.Footprint.X1) / 2, z = b.Facing > 0 ? b.Footprint.Z1 + 1.5 : b.Footprint.Z0 - 1.5 },
            pets = rows.Select(r => { var walking = out_?.Item1 == r.Id; var n = walking ? out_!.Value.Item2 : Now(r); return new { r.Id, r.Breed, r.Name, needs = n.Values.Select(v => Math.Round(v)), n.State, r.Companion, walking, order = walking ? out_!.Value.Item3 : null, walked = r.WalkedM, adoptedAt = DateTime.SpecifyKind(r.AdoptedAt, DateTimeKind.Utc) }; })
        };
    }
    /// <summary>Letters, digits and single spaces, up to twenty.</summary>
    public static string Clean(string? name) { var n = string.Join(' ', (name ?? "").Normalize().Split(' ', StringSplitOptions.RemoveEmptyEntries)); return n.Length is >= 1 and <= 20 && n.All(c => char.IsLetterOrDigit(c) || c is ' ' or '-' or '\'') ? n : throw AppException.Invalid("Tên từ 1 đến 20 ký tự, chỉ gồm chữ, số và dấu cách."); }

    public async Task AdoptAsync(Guid userId, Guid id, AdoptRequest r, string key, string? ip)
    {
        if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); var breed = Breed.Of(r.Breed) ?? throw AppException.NotFound("Breed"); var name = Clean(r.Name); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id);
        await using var tx = await db.BeginTransactionAsync(); await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @id FOR NO KEY UPDATE", new { id }); if (await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM ledger_transactions WHERE idempotency_scope = @scope AND idempotency_key = @key)", new { scope = $"user:{userId}", key })) return;
        if (!Here(id)) throw AppException.Conflict("not_here", "Hãy tới Trung tâm Thú cưng để nhận nuôi."); await Safety.PoliceDesk.EnsureCleanAsync(db, id); if (await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM pets WHERE character_id = @id", new { id }) >= Most) throw AppException.Conflict("too_many", $"Bạn đang nuôi {Most} bạn nhỏ rồi, chăm không xuể đâu.");
        if (await JobService.TransferAsync(db, userId, id, -breed.Price, "purchase", key, $"Nhận nuôi {breed.Name}") is not { } ledger) return; var n = PetNeeds.Fresh; var first = !await db.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM pets WHERE character_id = @id AND companion)", new { id });
        var pet = await db.ExecuteScalarAsync<Guid>("INSERT INTO pets(character_id, breed, name, food, water, clean, rest, mood, bond, companion, price, ledger_transaction_id) VALUES (@id, @Code, @name, @Food, @Water, @Clean, @Rest, @Mood, @Bond, @first, @Price, @ledger) RETURNING id", new { id, breed.Code, name, n.Food, n.Water, n.Clean, n.Rest, n.Mood, n.Bond, first, breed.Price, ledger });
        await Audit.WriteAsync(db, userId, "pet.adopt", "pet", pet.ToString(), ip, new { breed.Code, breed.Price }); await tx.CommitAsync();
    }
    private static async Task<Row> OwnAsync(NpgsqlConnection db, Guid id, Guid pet, bool hold = false) => await db.QuerySingleOrDefaultAsync<Row>(Columns + "WHERE id = @pet AND character_id = @id" + (hold ? " FOR UPDATE" : ""), new { id, pet }) ?? throw AppException.NotFound("Pet");
    public async Task NameAsync(Guid userId, Guid id, Guid pet, string? name)
    {
        var to = Clean(name); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await OwnAsync(db, id, pet); await db.ExecuteAsync("UPDATE pets SET name = @to WHERE id = @pet", new { to, pet }); await garage.Ask(() => { if (world.Playing(id) is { Pet: { } p } c && p.Key == pet) { p.Name = to; Walks.Tell(c); } return true; });
    }
    public async Task CompanionAsync(Guid userId, Guid id, Guid pet)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync(); await OwnAsync(db, id, pet, true); await db.ExecuteAsync("UPDATE pets SET companion = false WHERE character_id = @id AND companion AND id <> @pet", new { id, pet }); await db.ExecuteAsync("UPDATE pets SET companion = true WHERE id = @pet", new { pet }); await tx.CommitAsync();
    }
    /// <summary>Food, water, a bath, a game, a stroke or a nap.</summary>
    public async Task<string> CareAsync(Guid userId, Guid id, Guid pet, string? care, string key)
    {
        if (!PetNeeds.Cares.Contains(care)) throw AppException.Invalid("Unknown care."); if (key.Length is < 8 or > 90) throw AppException.Invalid("Header 'Idempotency-Key' must have 8-90 characters."); await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await using var tx = await db.BeginTransactionAsync();
        var r = await OwnAsync(db, id, pet, true); var live = await garage.Ask(() => world.Playing(id)?.Pet is { } p && p.Key == pet ? p.Needs : (PetNeeds?)null); var n = live ?? Now(r); if (n.Refuses(care!) is { } no) throw AppException.Conflict("refuses", $"{r.Name} {no}");
        if (PetNeeds.Price(care!) is > 0 and var price && await JobService.TransferAsync(db, userId, id, -price, "purchase", key, care == "feed" ? $"Thức ăn cho {r.Name}" : $"Tắm cho {r.Name}") is null) return "";
        var at = Array.IndexOf(PetNeeds.Cares, care); var closer = (DateTime.UtcNow - DateTime.SpecifyKind(r.CaredAt[at], DateTimeKind.Utc)).TotalMinutes >= Closer; var next = n.Cared(care!, Breed.Of(r.Breed)!.Play, closer);
        await db.ExecuteAsync("UPDATE pets SET food = @Food, water = @Water, clean = @Clean, rest = @Rest, mood = @Mood, bond = @Bond, seen_at = now(), cared_at[@place] = CASE WHEN @closer THEN now() ELSE cared_at[@place] END WHERE id = @pet", new { next.Food, next.Water, next.Clean, next.Rest, next.Mood, next.Bond, place = at + 1, closer, pet }); await tx.CommitAsync();
        await garage.Ask(() => { if (world.Playing(id) is { Pet: { } p } c && p.Key == pet) { p.Needs = next; walks.Cheer(c, care!); } return true; });
        return care switch { "feed" => $"{r.Name} ăn ngon lành.", "water" => $"{r.Name} uống ừng ực.", "wash" => $"{r.Name} thơm tho rồi.", "play" => $"{r.Name} chơi rất vui!", "stroke" => $"{r.Name} thích lắm.", _ => $"{r.Name} ngủ một giấc ngon." };
    }
    public async Task WalkAsync(Guid userId, Guid id, Guid pet)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); var r = await OwnAsync(db, id, pet); var n = Now(r); if (n.Rest < 12) throw AppException.Conflict("tired", $"{r.Name} mệt quá, cho nghỉ đã nhé.");
        await garage.Ask(() => { var c = world.Playing(id) ?? throw AppException.Conflict("not_playing", "Bạn cần đang ở trong thành phố."); if (c.Held is not null || c.Cuffed) throw AppException.Conflict("held", "Bạn đang bị tạm giữ."); if (c.Pet?.Key != pet) walks.Begin(c, pet, Breed.Of(r.Breed)!, r.Name, n); return true; });
    }
    public async Task BackAsync(Guid userId, Guid id) { await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, userId, id); await garage.Ask(() => { if (world.Playing(id) is { } c) walks.End(c); return true; }); }
}

public static class PetEndpoints
{
    public static void MapPets(this RouteGroupBuilder api)
    {
        static string Key(HttpContext h) => h.Request.Headers["Idempotency-Key"].ToString(); var me = api.MapGroup("/characters/{id:guid}/pets");
        me.MapGet("", async (Guid id, PetService s, HttpContext h) => Reply.Ok(await s.ViewAsync(h.User.UserId(), id)));
        me.MapPost("", async (Guid id, AdoptRequest r, PetService s, HttpContext h) => { await s.AdoptAsync(h.User.UserId(), id, r, Key(h), h.Ip()); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        me.MapPost("/{pet:guid}/name", async (Guid id, Guid pet, NamePetRequest r, PetService s, HttpContext h) => { await s.NameAsync(h.User.UserId(), id, pet, r.Name); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        me.MapPost("/{pet:guid}/companion", async (Guid id, Guid pet, PetService s, HttpContext h) => { await s.CompanionAsync(h.User.UserId(), id, pet); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        me.MapPost("/{pet:guid}/care", async (Guid id, Guid pet, CareRequest r, PetService s, HttpContext h) => { var text = await s.CareAsync(h.User.UserId(), id, pet, r.Care, Key(h)); return Reply.Ok(new { text, view = await s.ViewAsync(h.User.UserId(), id) }); });
        me.MapPost("/{pet:guid}/walk", async (Guid id, Guid pet, PetService s, HttpContext h) => { await s.WalkAsync(h.User.UserId(), id, pet); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
        me.MapDelete("/walk", async (Guid id, PetService s, HttpContext h) => { await s.BackAsync(h.User.UserId(), id); return Reply.Ok(await s.ViewAsync(h.User.UserId(), id)); });
    }
}
