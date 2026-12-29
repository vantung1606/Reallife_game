using Realm.Api.Realtime;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Residents;

/// <summary>Someone who lives in the city: has a home, perhaps a job, and goes from one to the other on foot.</summary>
public sealed class Resident(int number, Guid id, Actor actor, Life life)
{
    public int Number { get; } = number;
    public Guid Id { get; } = id;
    public Actor Actor { get; } = actor;
    public Life Life { get; set; } = life;
    /// <summary>The way being walked, in the street, in a park or inside a building.</summary>
    internal Stroll? Stroll;
    /// <summary>The errand being done or being walked to, and the place where the resident is now; -1 in the street.</summary>
    public Errand Errand { get; internal set; } = life.Day[0];
    internal int Lot = -1;
    /// <summary>Has arrived and settled there.</summary>
    public bool AtPlace => Lot >= 0 && Stroll is null;
    /// <summary>How often this person has been spoken to, so that they do not repeat themselves.</summary>
    public int Turns;
    /// <summary>Walks the beat of their ward as a police officer.</summary>
    public bool Patrols => Life.Day.Any(e => e.What == "patrol");
    /// <summary>What this person owns to wear, while they are in uniform.</summary>
    internal string[]? Own;
    /// <summary>The next door on the beat.</summary>
    internal int Beat = -1;
    /// <summary>The perch or park spot taken at this place, or -1.</summary>
    internal int Spot = -1;
    internal bool Leaving, Yard, Working;
    /// <summary>What they are to somebody who talks to them, for people who fill the streets and halls; see WorldServer.Double.</summary>
    internal string? Role;
    internal double Stay, Attention, Speaking;
    /// <summary>Still turned to somebody who talks to them; for people who follow no day.</summary>
    internal bool Minds(double dt) { if (Attention <= 0) return false; Attention -= dt; Speaking -= dt; return Attention > 0; }
    /// <summary>Somebody has struck them, or they saw it: until that is over they do not follow their day.</summary>
    internal Safety.Upset? Upset;
    /// <summary>The place whose counter this resident stands behind.</summary>
    public Lot? Post { get; internal set; }
    public double Speed { get; } = 1.18 + Population.Draw(number, 70) * 0.34;
    /// <summary>How far to the right of the middle of the pavement this person likes to walk.</summary>
    internal double Side { get; } = 0.2 + Population.Draw(number, 71) * 0.4;
    /// <summary>Turns to somebody who talks to them.</summary>
    public void Listen(double yaw, double seconds, double talk) { Actor.Yaw = yaw; (Attention, Speaking) = (seconds, talk); }
}
