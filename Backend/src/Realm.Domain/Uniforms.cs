namespace Realm.Domain;

/// <summary>What people wear while they are at work. Everybody changes back into their own clothes afterwards.</summary>
public static class Uniforms
{
    private const string Shoes = "giay_tay-1", Trainers = "giay_the_thao-1", Boots = "ung-1", Trousers = "quan_dai-1";

    /// <summary>The clothes of a job, or null where people work in their own. person: the same one always gets the same.</summary>
    public static string[]? For(string role, bool woman, int person) => role switch
    {
        "police" or "patrol" => ["canh_sat-1", "mu_canh_sat-1", Shoes],
        "fire" => ["cuu_hoa-1", "mu_cuu_hoa-1", Boots],
        "hospital" => woman && person % 2 == 0 ? [person % 4 == 0 ? "y_ta-1" : "y_ta-2", "mu_y_ta-1", Trainers] : ["bac_si-1", Trainers],
        "bank" or "hall" or "land" => woman ? ["ao_so_mi-1", "chan_vay_xep_ly-1", "giay_bup_be-2"] : [$"ao_vest-{1 + person % 3}", Trousers, Shoes],
        "cafe" => woman ? [person % 2 == 0 ? "phuc_vu-1" : "phuc_vu-2", "giay_bup_be-2"] : ["dau_bep-1", "mu_dau_bep-1", Trainers],
        "bar" => woman ? ["phuc_vu-1", "giay_bup_be-2"] : ["ao_vest-1", Trousers, Shoes],
        "factory" => [person % 2 == 0 ? "cong_nhan-1" : "cong_nhan-2", person % 2 == 0 ? "mu_bao_ho-1" : "mu_bao_ho-2", Boots],
        _ => null
    };
}
