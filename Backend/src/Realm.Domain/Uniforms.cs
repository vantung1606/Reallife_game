namespace Realm.Domain;

/// <summary>What people wear while they are at work. Everybody changes back into their own clothes afterwards.</summary>
public static class Uniforms
{
    /// <summary>The code of the outfit, or null where people work in their own clothes. person: the same one always gets the same.</summary>
    public static string? For(string role, bool woman, int person) => role switch
    {
        "police" or "patrol" => woman ? "fit_f18" : "fit_m24",
        "fire" => woman ? "fit_f18" : person % 2 == 0 ? "fit_m17" : "fit_m18",
        "hospital" => woman ? person % 2 == 0 ? "fit_f15" : "fit_f16" : "fit_m19",
        "bank" => woman ? person % 2 == 0 ? "fit_f13" : "fit_f14" : person % 2 == 0 ? "fit_m02" : "fit_m10",
        "hall" or "land" => woman ? "fit_f12" : "fit_m16",
        "cafe" => woman ? "fit_f17" : null,
        "factory" => woman ? null : person % 2 == 0 ? "fit_m17" : "fit_m18",
        _ => null
    };
}
