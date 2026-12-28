using Realm.Domain;

namespace Realm.UnitTests;

public sealed class WorkTaskTests
{
    private static readonly (string, string)[] Streets = [("Đường Sen", "Phường 1"), ("Đường Lúa", "Phường 2"), ("Đường Tre", "Phường 3"), ("Đường Cau", "Phường 4"), ("Đường Mai", "Phường 4")];
    public static TheoryData<string> Trades => ["barista", "bartender", "stocker", "packer", "mail_sorter", "clerk", "tutor", "nurse_aide", "office"];

    [Theory, MemberData(nameof(Trades))]
    public void Every_task_can_be_solved_and_offers_no_choice_twice(string job)
    {
        var random = new Random(7);
        for (var i = 0; i < 400; i++)
        {
            var t = WorkTasks.For(job, random, Streets); Assert.NotEmpty(t.Answer); Assert.True(t.Options.Length is > 2 and <= 9, t.Text); Assert.Equal(t.Options.Length, t.Options.Distinct().Count()); Assert.Equal(t.Answer.Length, t.Answer.Distinct().Count());
            Assert.All(t.Answer, a => Assert.InRange(a, 0, t.Options.Length - 1)); Assert.True(t.Judge(t.Answer).Done); Assert.False(t.Judge([]).Done); Assert.False(t.Judge([.. Enumerable.Range(0, t.Options.Length)]).Done && t.Options.Length > t.Answer.Length);
        }
    }

    [Fact]
    public void Order_counts_only_where_it_is_asked_for_and_right_choices_are_kept()
    {
        var ordered = new WorkTask("", "", ["a", "b", "c", "d"], [2, 0, 1], true); Assert.False(ordered.Judge([2, 1, 0]).Done); Assert.Equal([2], ordered.Judge([2, 1, 0]).Right); Assert.True(ordered.Judge([2, 0, 1]).Done);
        var loose = new WorkTask("", "", ["a", "b", "c", "d"], [2, 0], false); Assert.True(loose.Judge([0, 2]).Done); Assert.Equal([0], loose.Judge([0, 3]).Right); Assert.False(loose.Judge([0, 0]).Done); Assert.False(loose.Judge([99, -1]).Done);
    }

    [Fact]
    public void Wrong_sums_are_wrong_and_right_sums_are_right()
    {
        var random = new Random(3);
        for (var i = 0; i < 300; i++)
        {
            var t = WorkTasks.For("tutor", random, Streets);
            for (var k = 0; k < t.Options.Length; k++) { var w = t.Options[k].Split(' '); var (a, b, c) = (int.Parse(w[0]), int.Parse(w[2]), int.Parse(w[4])); var value = w[1] switch { "+" => a + b, "×" => a * b, _ => a - b }; Assert.Equal(value != c, t.Answer.Contains(k)); }
        }
    }

    [Fact]
    public void Needs_fall_slowly_never_to_nothing_and_change_the_pay_a_little()
    {
        var day = Needs.Fresh.After(24); Assert.All(day.Values, v => Assert.InRange(v, 5, 10)); Assert.InRange(Needs.Fresh.After(1).Satiety, 40, 45);
        Assert.Equal(0, Needs.Fresh.PayPercent); Assert.Equal(5, Needs.Fresh.Plus(mood: 20).PayPercent); Assert.Equal(-20, day.PayPercent); Assert.Equal(100, Needs.Fresh.Plus(satiety: 500).Satiety);
        Assert.Equal((12_000L, 1_200L), ShiftPay.For(10_000, 4, 4, false, 1000, ShiftPay.Care)); Assert.Equal((8_500L, 850L), ShiftPay.For(10_000, 4, 4, false, 1000, -15));
    }
}
