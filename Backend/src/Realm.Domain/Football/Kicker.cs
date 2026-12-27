using System.Numerics;

namespace Realm.Domain.Football;

public enum Role { Keeper, Back, Left, Right, Front }
/// <summary>What a footballer is doing; the client has a movement for each.</summary>
public enum Act { Run, Pass, Shoot, Header, Slide, Dive, Hold, Throw, Fallen, Cheer, Sad, Trap, Tackle, Feint }
public enum Order { Pass, Long, Shoot, Skill, Switch }

/// <summary>What somebody did in a match. Only the match itself writes it.</summary>
public sealed class Tally
{
    public int Goals, Own, Assists, Shots, OnTarget, Passes, Accurate, Tackles, Blocks, Saves, Fouls;
    public double Worth => Goals * 3 + Assists * 2 + OnTarget * 0.4 + Accurate * 0.08 + Tackles * 0.35 + Blocks * 0.3 + Saves * 0.9 - Own * 2 - Fouls * 0.3;
}

/// <summary>One of the ten on the pitch.</summary>
public sealed class Kicker(int index, int team, Role role, string name)
{
    public const float Body = 0.32f, Tall = 1.3f, Jog = 4.4f, Sprint = 6.5f, Gain = 15, Brake = 21;
    public int Index { get; } = index; public int Team { get; } = team; public Role Role { get; } = role; public string Name { get; set; } = name;
    /// <summary>The character whose footballer this is, or null.</summary>
    public Guid? Owner { get; set; }
    /// <summary>The character that steers it now.</summary>
    public Guid? Driver { get; set; }
    public Vector2 At, Speed, Aim; public float Yaw, Breath = 1, ActTime, Rest; public bool Fast; public Act Act; public int DiveSide;
    public Tally Tally { get; } = new();
    public bool Keeper => Role == Role.Keeper;
    /// <summary>Free to run and to kick.</summary>
    public bool Free => Act is not (Act.Slide or Act.Dive or Act.Fallen or Act.Cheer or Act.Sad);
    internal Thought Mind { get; } = new();

    public void Do(Act act, float seconds) { Act = act; ActTime = seconds; }

    /// <summary>The speed the controls ask for.</summary>
    public Vector2 Wanted(float pace = 1, bool carrying = false) => Aim * ((Fast && Breath > 0.05f && Aim.LengthSquared() > 0.2f ? Sprint : Jog) * pace * (carrying ? 0.9f : 1));
    /// <summary>One step of running. 'pace' is a share of the best speed. WebClient/src/football/running.ts does the same for the own player.</summary>
    public void Run(float dt, float pace = 1, bool carrying = false)
    {
        var fast = Fast && Breath > 0.05f && Aim.LengthSquared() > 0.2f; Breath = Math.Clamp(Breath + (fast ? -0.085f : 0.06f) * dt, 0, 1);
        var want = Aim * ((fast ? Sprint : Jog) * pace * (carrying ? 0.9f : 1)); var gap = want - Speed; var most = (Vector2.Dot(want, Speed) < 0 || want.LengthSquared() < Speed.LengthSquared() ? Brake : Gain) * dt; var l = gap.Length();
        Speed = l <= most ? want : Speed + gap / l * most; At += Speed * dt; if (Aim.LengthSquared() > 0.01f) Yaw += Math.Clamp(Pitch.Turn(Yaw, Aim.Yaw()), -11 * dt, 11 * dt);
    }
    public void Face(Vector2 to, float dt) { var d = to - At; if (d.LengthSquared() > 0.01f) Yaw += Math.Clamp(Pitch.Turn(Yaw, d.Yaw()), -11 * dt, 11 * dt); }
}

/// <summary>What the computer keeps in mind about one of its players.</summary>
internal sealed class Thought { public float Next, Held, Seen; public Vector2 Goal; public bool Hurry; public int Mark = -1; public float Asked; }
