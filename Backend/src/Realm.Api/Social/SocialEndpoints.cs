using Realm.Api.Common;

namespace Realm.Api.Social;

public sealed record PersonRequest(Guid CharacterId);
public sealed record LetterRequest(string? Text);
public sealed record ReportRequest(Guid CharacterId, string? Category, string? Reason);
public sealed record VerdictRequest(bool Justified);

public static class SocialEndpoints
{
    public static void MapSocial(this RouteGroupBuilder api)
    {
        var me = api.MapGroup("/characters/{id:guid}");
        me.MapGet("/contacts", async (Guid id, SocialService social, HttpContext h) => Reply.Ok(await social.ContactsAsync(h.User.UserId(), id)));
        me.MapGet("/people", async (Guid id, string? name, SocialService social, HttpContext h) => { if (name?.Trim().Length is not (>= 2 and <= 40)) throw AppException.Invalid("Enter the whole name."); return Reply.Ok((await social.FindAsync(h.User.UserId(), id, name)).Select(p => new { p.Id, p.Name })); });
        me.MapPost("/friends", async (Guid id, PersonRequest r, SocialService social, HttpContext h) => Reply.Ok(new { state = await social.BefriendAsync(h.User.UserId(), id, r.CharacterId) }));
        me.MapDelete("/friends/{other:guid}", async (Guid id, Guid other, SocialService social, HttpContext h) => { await social.PartAsync(h.User.UserId(), id, other); return Reply.Ok(null); });
        me.MapPost("/blocks", async (Guid id, PersonRequest r, SocialService social, HttpContext h) => { await social.BlockAsync(h.User.UserId(), id, r.CharacterId); return Reply.Ok(null); });
        me.MapDelete("/blocks/{other:guid}", async (Guid id, Guid other, SocialService social, HttpContext h) => { await social.UnblockAsync(h.User.UserId(), id, other); return Reply.Ok(null); });
        me.MapGet("/messages/{other:guid}", async (Guid id, Guid other, long? before, SocialService social, HttpContext h) => Reply.Ok(await social.LettersAsync(h.User.UserId(), id, other, before)));
        me.MapPost("/messages/{other:guid}", async (Guid id, Guid other, LetterRequest r, SocialService social, HttpContext h) => Reply.Ok(await social.WriteAsync(h.User.UserId(), id, other, r.Text)));
        me.MapPost("/reports", async (Guid id, ReportRequest r, SocialService social, HttpContext h) => { await social.ReportAsync(h.User.UserId(), id, r.CharacterId, r.Category, r.Reason, h.Ip()); return Reply.Ok(null); });
        me.MapPost("/invitations", async (Guid id, PersonRequest r, SocialService social, HttpContext h) => { await social.InviteAsync(h.User.UserId(), id, r.CharacterId); return Reply.Ok(null); });
        me.MapDelete("/invitations", async (Guid id, SocialService social, HttpContext h) => { await social.ShutOutAsync(h.User.UserId()); return Reply.Ok(null); });
        var office = api.MapGroup("/moderation");
        office.MapGet("/reports", async (SocialService social, HttpContext h) => Reply.Ok(await social.ReportsAsync(h.User.UserId())));
        office.MapPost("/reports/{report:guid}", async (Guid report, VerdictRequest r, SocialService social, HttpContext h) => { await social.CloseReportAsync(h.User.UserId(), report, r.Justified, h.Ip()); return Reply.Ok(null); });
    }
}
