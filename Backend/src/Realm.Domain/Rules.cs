using System.Globalization;
using System.Net.Mail;
using System.Text.RegularExpressions;

namespace Realm.Domain;

public sealed record AppearanceLimit(string Key, decimal Min, decimal Max, decimal Default);

public static class AppearanceRules
{
    public const decimal MinBmi = 16m, MaxBmi = 40m;

    /// <summary>Fills in defaults and rejects unknown keys, out-of-range values and impossible body proportions.</summary>
    public static (IReadOnlyDictionary<string, decimal> Values, IReadOnlyList<string> Errors) Resolve(
        IReadOnlyDictionary<string, decimal> requested, IReadOnlyCollection<AppearanceLimit> limits)
    {
        var known = limits.ToDictionary(l => l.Key);
        var errors = requested.Where(r => !known.ContainsKey(r.Key)).Select(r => $"Unknown parameter '{r.Key}'.")
            .Concat(requested.Where(r => known.TryGetValue(r.Key, out var l) && (r.Value < l.Min || r.Value > l.Max))
                .Select(r => $"'{r.Key}' must be between {Format(known[r.Key].Min)} and {Format(known[r.Key].Max)}."))
            .ToList();
        var values = limits.ToDictionary(l => l.Key, l => requested.TryGetValue(l.Key, out var v) ? v : l.Default);
        if (errors.Count == 0 && values.TryGetValue("body.height_cm", out var height) && values.TryGetValue("body.weight_kg", out var weight))
        {
            var bmi = Bmi(height, weight);
            if (bmi is < MinBmi or > MaxBmi)
                errors.Add($"Height and weight give a body mass index of {Format(Math.Round(bmi, 1))}; allowed range is {Format(MinBmi)}-{Format(MaxBmi)}.");
        }
        return (values, errors);
    }

    public static decimal Bmi(decimal heightCm, decimal weightKg) => weightKg / (heightCm / 100m * (heightCm / 100m));
    private static string Format(decimal value) => value.ToString("0.###", CultureInfo.InvariantCulture);
}

public static partial class AccountRules
{
    public const int MinPasswordLength = 10, MaxPasswordLength = 128;
    [GeneratedRegex("^[A-Za-z0-9_]{3,24}$")] private static partial Regex UsernamePattern();
    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+$")] private static partial Regex EmailPattern();

    public static bool IsValidUsername(string? value) => value is not null && UsernamePattern().IsMatch(value) && !value.EndsWith('\n');
    public static bool IsValidEmail(string? value) => value is { Length: >= 5 and <= 254 } && EmailPattern().IsMatch(value)
        && !value.Any(char.IsControl) && MailAddress.TryCreate(value, out var parsed) && parsed.Address == value;

    public static string? PasswordError(string? password, string username)
    {
        if (password is null || password.Length < MinPasswordLength) return $"Password must have at least {MinPasswordLength} characters.";
        if (password.Length > MaxPasswordLength) return $"Password must have at most {MaxPasswordLength} characters.";
        if (password.Contains(username, StringComparison.OrdinalIgnoreCase)) return "Password must not contain the username.";
        return password.Distinct().Count() < 5 ? "Password is too repetitive." : null;
    }
}

public static class PropertyTax
{
    /// <summary>Tax in cents, rounded down, taken out of the seller's proceeds. The city pays no tax to itself.</summary>
    public static long Calculate(long priceCents, int rateBps, bool sellerIsGovernment)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(priceCents);
        if (rateBps is < 0 or > 10_000) throw new ArgumentOutOfRangeException(nameof(rateBps));
        return sellerIsGovernment ? 0 : (long)((Int128)priceCents * rateBps / 10_000);
    }
}

public static class AddressQuery
{
    public const int MaxTokens = 8;

    /// <summary>Words with LIKE wildcards escaped. Accents are removed in SQL by normalize_text, the same function that builds the index.</summary>
    public static string[] ToTokens(string query) => query
        .Split([' ', ',', '\t'], StringSplitOptions.RemoveEmptyEntries).Take(MaxTokens)
        .Select(t => t.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_")).ToArray();
}
