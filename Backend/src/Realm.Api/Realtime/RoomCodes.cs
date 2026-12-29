using System.Security.Cryptography;

namespace Realm.Api.Realtime;

/// <summary>The number that lets somebody into a room without an invitation. Whoever knows it may come in, also when the room is locked; guessing is slowed down.</summary>
public sealed class RoomCodes
{
    private const int Tries = 8; private readonly Dictionary<Guid, (DateTimeOffset Since, int Wrong)> wrong = [];
    /// <summary>Five digits that no other room has.</summary>
    public static string New(IEnumerable<string> taken) { var used = taken.ToHashSet(); for (; ; ) { var code = RandomNumberGenerator.GetInt32(10000, 100000).ToString(); if (used.Add(code)) return code; } }
    /// <summary>The room with this number. Why it was not found is told to the player.</summary>
    public T? Find<T>(Guid who, string text, IEnumerable<T> rooms, Func<T, string> code, out string why) where T : class
    {
        why = ""; var now = DateTimeOffset.UtcNow; var past = wrong.GetValueOrDefault(who); if (now - past.Since > TimeSpan.FromMinutes(1)) past = (now, 0); if (past.Wrong >= Tries) { why = "Bạn nhập sai nhiều lần quá. Đợi một phút rồi thử lại nhé."; return null; }
        var asked = new string([.. text.Where(char.IsAsciiDigit)]); if (rooms.FirstOrDefault(r => code(r) == asked) is { } room) { wrong.Remove(who); return room; } if (wrong.Count > 5000) wrong.Clear(); wrong[who] = (past.Since, past.Wrong + 1); why = "Không có phòng nào mang mã này."; return null;
    }
}
