namespace Realm.Domain.Billiards;

/// <summary>One ball on the table. Number: 0 = cue ball, 1–7 = solids, 8 = black eight-ball, 9–15 = stripes.</summary>
public sealed class Ball(int id, double x, double z)
{
    public int Id { get; } = id;
    public double X = x, Z = z, Vx, Vz;
    public bool Sunk;
    public bool Solid => Id is >= 1 and <= 7;
    public bool Stripe => Id is >= 9 and <= 15;
    public double SpeedSq => Vx * Vx + Vz * Vz;
}

/// <summary>Compact frame for smooth client playback: [id, x, z] for balls that moved or are on table.</summary>
public readonly record struct PoolFrame(double T, double[] Balls);
public readonly record struct PoolPocket(double T, int Ball, int Pocket);
public readonly record struct ShotPlan(double Angle, double Power, double SpinX, double SpinY, double? PlaceX = null, double? PlaceZ = null);

/// <summary>Result of simulating one complete shot until all balls stop.</summary>
public sealed class ShotReport
{
    public required int Shooter { get; init; }
    public required double Angle { get; init; }
    public required double Power { get; init; }
    public required int FirstHit { get; init; }
    public required int[] Pocketed { get; init; }
    public required bool Scratched { get; init; }
    public required bool Foul { get; init; }
    public required string Note { get; init; }
    public required bool KeptTurn { get; init; }
    public required int Winner { get; init; }
    public required List<PoolFrame> Frames { get; init; }
    public required List<PoolPocket> PockEvents { get; init; }
}

/// <summary>Authoritative 8-ball pool geometry, deterministic physics, rules, and AI.</summary>
public static class PoolTable
{
    /// <summary>Standard 2:1 table coordinates centred at (0, 0). X is length (-HalfW..+HalfW), Z is width (-HalfH..+HalfH).</summary>
    public const double Width = 2.54, Height = 1.27, HalfW = Width / 2, HalfH = Height / 2;
    public const double BallR = 0.036, PocketR = 0.082, SidePocketR = 0.086, HeadLine = -HalfW * 0.5;
    public const double MaxSpeed = 4.9, MinPower = 0.08, FixedDt = 0.01;
    public const int SubSteps = 4;

    /// <summary>Six pocket centres: four corners and two side pockets.</summary>
    public static readonly (double X, double Z, double R)[] Pockets =
    [
        (-HalfW + 0.01, -HalfH + 0.01, PocketR),
        (0, -HalfH - 0.012, SidePocketR),
        (HalfW - 0.01, -HalfH + 0.01, PocketR),
        (-HalfW + 0.01, HalfH - 0.01, PocketR),
        (0, HalfH + 0.012, SidePocketR),
        (HalfW - 0.01, HalfH - 0.01, PocketR)
    ];

    public static Ball[] Rack(Random? rng = null)
    {
        var balls = new Ball[16];
        balls[0] = new(0, HeadLine, 0);
        // Classic triangle rack: 8-ball in centre (row 2 col 1), one solid & one stripe in rear corners.
        int[] order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 6, 13, 14, 7, 15];
        if (rng is not null)
        {
            var others = order.Where(id => id != 8 && id != 1 && id != 15).OrderBy(_ => rng.Next()).ToArray();
            var idx = 0;
            for (var i = 0; i < order.Length; i++)
                if (order[i] != 8 && order[i] != 1 && order[i] != 15) order[i] = others[idx++];
        }
        var gap = BallR * 2.04;
        var rowStep = gap * Math.Sqrt(3) / 2;
        var apexX = HalfW * 0.46;
        var n = 0;
        for (var row = 0; row < 5; row++)
        {
            for (var col = 0; col <= row; col++)
            {
                var bx = apexX + row * rowStep;
                var bz = (col - row * 0.5) * gap;
                var id = order[n++];
                balls[id] = new(id, bx, bz);
            }
        }
        return balls;
    }

    /// <summary>Checks whether the cue ball can sit legally at (x, z).</summary>
    public static bool CanPlace(Ball[] balls, double x, double z, bool behindHead)
    {
        if (!double.IsFinite(x) || !double.IsFinite(z)) return false;
        var maxX = behindHead ? HeadLine : HalfW - BallR - 0.015;
        if (x < -HalfW + BallR + 0.015 || x > maxX || Math.Abs(z) > HalfH - BallR - 0.015) return false;
        var minSq = (BallR * 2.02) * (BallR * 2.02);
        foreach (var b in balls)
        {
            if (b.Id == 0 || b.Sunk) continue;
            var dx = b.X - x; var dz = b.Z - z;
            if (dx * dx + dz * dz < minSq) return false;
        }
        return true;
    }

    /// <summary>Finds a clean legal default cue-ball spot when ball-in-hand begins after a scratch.</summary>
    public static (double X, double Z) SafeSpot(Ball[] balls, bool behindHead)
    {
        if (CanPlace(balls, HeadLine, 0, behindHead)) return (HeadLine, 0);
        var maxX = behindHead ? HeadLine - BallR : HalfW - BallR * 2;
        for (var x = -HalfW + BallR * 2.5; x <= maxX; x += 0.06)
            for (var z = 0.0; z <= HalfH - BallR * 2; z += 0.06)
            {
                if (CanPlace(balls, x, z, behindHead)) return (x, z);
                if (z > 0 && CanPlace(balls, x, -z, behindHead)) return (x, -z);
            }
        return (HeadLine, 0);
    }

    /// <summary>Steps physics forward until balls stop (capped to 10s so no shot can ever stall).</summary>
    public static (int FirstHit, int[] Pocketed, List<PoolFrame> Frames, List<PoolPocket> Events, int RailHits) Simulate(
        Ball[] balls, double angle, double power, double spinX, double spinY, bool record)
    {
        var speed = MinSpeed(power) * MaxSpeed;
        var cue = balls[0];
        cue.Sunk = false;
        cue.Vx = Math.Cos(angle) * speed;
        cue.Vz = Math.Sin(angle) * speed;
        // Follow/draw spin retained as extra cue momentum transferred gently after the first object hit.
        var follow = double.IsFinite(spinY) ? Math.Clamp(spinY, -1, 1) : 0;
        var side = double.IsFinite(spinX) ? Math.Clamp(spinX, -1, 1) : 0;
        var spinReady = true;

        var firstHit = -1;
        var railHits = 0;
        var pocketed = new List<int>(8);
        var events = new List<PoolPocket>(8);
        var frames = record ? new List<PoolFrame>(120) : [];
        if (record) frames.Add(Snapshot(0, balls));

        const double maxTime = 9.0, subDt = FixedDt / SubSteps;
        var sampleEvery = 0.04;
        var nextSample = sampleEvery;
        var t = 0.0;
        var minDist = BallR * 2;
        var minDistSq = minDist * minDist;

        for (var step = 0; t < maxTime; step++)
        {
            for (var s = 0; s < SubSteps; s++)
            {
                // Move & damp
                var drag = Math.Exp(-0.88 * subDt);
                var anyMoving = false;
                foreach (var b in balls)
                {
                    if (b.Sunk) continue;
                    b.X += b.Vx * subDt;
                    b.Z += b.Vz * subDt;
                    b.Vx *= drag;
                    b.Vz *= drag;
                    // Gentle linear cloth resistance helps balls come to a crisp natural stop.
                    var spd = Math.Sqrt(b.SpeedSq);
                    if (spd > 0)
                    {
                        var drop = Math.Min(spd, 0.24 * subDt);
                        var k = (spd - drop) / spd;
                        b.Vx *= k;
                        b.Vz *= k;
                    }
                    if (b.SpeedSq < 0.00025) { b.Vx = 0; b.Vz = 0; }
                    else anyMoving = true;
                }

                // Ball-ball elastic collisions
                for (var i = 0; i < balls.Length; i++)
                {
                    var a = balls[i];
                    if (a.Sunk) continue;
                    for (var j = i + 1; j < balls.Length; j++)
                    {
                        var b = balls[j];
                        if (b.Sunk) continue;
                        var dx = b.X - a.X;
                        var dz = b.Z - a.Z;
                        var dSq = dx * dx + dz * dz;
                        if (dSq >= minDistSq || dSq < 1e-12) continue;
                        var d = Math.Sqrt(dSq);
                        var nx = dx / d;
                        var nz = dz / d;
                        var overlap = (minDist - d) * 0.502;
                        a.X -= nx * overlap; a.Z -= nz * overlap;
                        b.X += nx * overlap; b.Z += nz * overlap;

                        var rvx = b.Vx - a.Vx;
                        var rvz = b.Vz - a.Vz;
                        var relN = rvx * nx + rvz * nz;
                        if (relN < 0)
                        {
                            if (firstHit < 0 && (a.Id == 0 || b.Id == 0))
                            {
                                firstHit = a.Id == 0 ? b.Id : a.Id;
                                // Apply subtle follow/draw and side cue spin on initial contact.
                                if (spinReady)
                                {
                                    spinReady = false;
                                    var tx = -nz; var tz = nx;
                                    var imp = -relN * 0.42;
                                    cue.Vx += (nx * follow * 0.95 + tx * side * 0.35) * imp;
                                    cue.Vz += (nz * follow * 0.95 + tz * side * 0.35) * imp;
                                }
                            }
                            const double e = 0.94;
                            var impulse = -(1 + e) * relN * 0.5;
                            a.Vx -= impulse * nx; a.Vz -= impulse * nz;
                            b.Vx += impulse * nx; b.Vz += impulse * nz;
                        }
                    }
                }

                // Pockets & cushions
                foreach (var b in balls)
                {
                    if (b.Sunk) continue;
                    var sunk = -1;
                    for (var p = 0; p < Pockets.Length; p++)
                    {
                        var pk = Pockets[p];
                        var dx = b.X - pk.X; var dz = b.Z - pk.Z;
                        if (dx * dx + dz * dz <= pk.R * pk.R) { sunk = p; break; }
                    }
                    if (sunk >= 0)
                    {
                        b.Sunk = true; b.Vx = 0; b.Vz = 0;
                        pocketed.Add(b.Id);
                        events.Add(new(Math.Round(t, 3), b.Id, sunk));
                        continue;
                    }
                    var nearPocket = false;
                    for (var p = 0; p < Pockets.Length; p++)
                    {
                        var pk = Pockets[p];
                        if (Math.Abs(b.X - pk.X) < pk.R * 1.15 && Math.Abs(b.Z - pk.Z) < pk.R * 1.15) { nearPocket = true; break; }
                    }
                    if (nearPocket) continue;

                    const double railE = 0.80;
                    if (b.X < -HalfW + BallR) { b.X = -HalfW + BallR; if (b.Vx < 0) { b.Vx = -b.Vx * railE; railHits++; } }
                    else if (b.X > HalfW - BallR) { b.X = HalfW - BallR; if (b.Vx > 0) { b.Vx = -b.Vx * railE; railHits++; } }
                    if (b.Z < -HalfH + BallR) { b.Z = -HalfH + BallR; if (b.Vz < 0) { b.Vz = -b.Vz * railE; railHits++; } }
                    else if (b.Z > HalfH - BallR) { b.Z = HalfH - BallR; if (b.Vz > 0) { b.Vz = -b.Vz * railE; railHits++; } }
                }

                t += subDt;
                if (!anyMoving) goto Done;
            }
            if (record && t >= nextSample)
            {
                frames.Add(Snapshot(t, balls));
                nextSample += sampleEvery;
            }
        }

    Done:
        if (record) frames.Add(Snapshot(t, balls));
        return (firstHit, [.. pocketed], frames, events, railHits);
    }

    private static double MinSpeed(double power) => double.IsFinite(power) ? Math.Clamp(power, MinPower, 1.0) : MinPower;

    private static PoolFrame Snapshot(double t, Ball[] balls)
    {
        var list = new List<double>(balls.Length * 3);
        foreach (var b in balls)
        {
            if (b.Sunk) continue;
            list.Add(b.Id);
            list.Add(Math.Round(b.X, 4));
            list.Add(Math.Round(b.Z, 4));
        }
        return new(Math.Round(t, 3), [.. list]);
    }
}

/// <summary>Full server-authoritative 8-ball match state for two sides (0 or 1).</summary>
public sealed class PoolMatch
{
    public Ball[] Balls { get; private set; }
    /// <summary>null = open table, "solid" = 1–7, "stripe" = 9–15.</summary>
    public string?[] Groups { get; } = [null, null];
    public int Turn { get; private set; }
    public bool IsBreak { get; private set; } = true;
    public bool BallInHand { get; private set; }
    public bool BreakScratch { get; private set; }
    public bool Over { get; private set; }
    public int Winner { get; private set; } = -1;
    public int Shots { get; private set; }
    public string Status { get; private set; } = "Cơ phá bi — chọn hướng và lực bắn!";
    public ShotReport? LastShot { get; private set; }

    public PoolMatch(Random? rng = null, int firstTurn = 0)
    {
        Balls = PoolTable.Rack(rng);
        Turn = firstTurn is 0 or 1 ? firstTurn : 0;
    }

    public int Remaining(int side)
    {
        var g = Groups[side];
        if (g is null) return 7;
        return Balls.Count(b => !b.Sunk && (g == "solid" ? b.Solid : b.Stripe));
    }

    public bool CanTarget(int side, int ballId)
    {
        if (ballId <= 0) return false;
        var g = Groups[side];
        if (g is null) return ballId != 8;
        if (Remaining(side) == 0) return ballId == 8;
        return g == "solid" ? ballId is >= 1 and <= 7 : ballId is >= 9 and <= 15;
    }

    public bool PlaceCue(int side, double x, double z)
    {
        if (Over || side != Turn || !BallInHand) return false;
        if (!PoolTable.CanPlace(Balls, x, z, BreakScratch)) return false;
        Balls[0].X = x; Balls[0].Z = z; Balls[0].Vx = 0; Balls[0].Vz = 0; Balls[0].Sunk = false;
        return true;
    }

    public ShotReport? Shoot(int side, double angle, double power, double spinX = 0, double spinY = 0)
    {
        if (Over || side != Turn) return null;
        if (!double.IsFinite(angle) || !double.IsFinite(power)) return null;
        power = Math.Clamp(power, PoolTable.MinPower, 1.0);
        spinX = double.IsFinite(spinX) ? Math.Clamp(spinX, -1, 1) : 0;
        spinY = double.IsFinite(spinY) ? Math.Clamp(spinY, -1, 1) : 0;

        var wasBreak = IsBreak;
        var myGroup = Groups[side];
        var myLeftBefore = Remaining(side);

        var (firstHit, pocketed, frames, events, railHits) = PoolTable.Simulate(Balls, angle, power, spinX, spinY, true);
        Shots++;
        IsBreak = false;
        BallInHand = false;
        BreakScratch = false;

        var scratched = pocketed.Contains(0);
        var eightSunk = pocketed.Contains(8);
        var foul = false;
        var note = "";
        var kept = false;
        var winner = -1;

        if (firstHit < 0) { foul = true; note = "Lỗi: không chạm bi nào!"; }
        else if (scratched) { foul = true; note = "Lỗi: bi cái lọt lỗ!"; }
        else if (!wasBreak && !CanTarget(side, firstHit))
        {
            foul = true;
            note = firstHit == 8 ? "Lỗi: chạm bi 8 khi chưa dọn hết nhóm!" : "Lỗi: chạm sai nhóm bi!";
        }
        else if (wasBreak && pocketed.Length == 0 && railHits < 4)
        {
            foul = true;
            note = "Lỗi phá bi: bóng chưa đủ lực chạm băng.";
        }

        // Check eight-ball outcome first.
        if (eightSunk)
        {
            if (wasBreak)
            {
                // Friendly rule: early 8 on break spots it back unless scratched!
                if (scratched) { winner = 1 - side; note = "Thua: vào bi 8 kèm bi cái khi phá!"; }
                else
                {
                    var eight = Balls[8];
                    eight.Sunk = false;
                    eight.X = PoolTable.HalfW * 0.46; eight.Z = 0;
                    kept = true;
                    note = "Bi 8 vào khi phá — đặt lại bàn và tiếp tục đánh!";
                }
            }
            else if (myGroup is not null && myLeftBefore == 0 && !foul)
            {
                winner = side;
                note = "Vào bi 8 đẹp mắt — chiến thắng!";
            }
            else
            {
                winner = 1 - side;
                note = myLeftBefore > 0 ? "Thua: vào bi 8 quá sớm!" : "Thua: phạm lỗi khi đánh bi 8!";
            }
        }
        else
        {
            // Assign solids / stripes after first non-break legal pocket.
            var objPockets = pocketed.Where(id => id != 0 && id != 8).ToArray();
            if (!wasBreak && Groups[0] is null && !foul && objPockets.Length > 0)
            {
                var firstObj = Balls[objPockets[0]];
                Groups[side] = firstObj.Solid ? "solid" : "stripe";
                Groups[1 - side] = firstObj.Solid ? "stripe" : "solid";
                note = firstObj.Solid ? "Chọn nhóm bi Trơn (1–7)!" : "Chọn nhóm bi Sọc (9–15)!";
            }

            if (!foul)
            {
                var activeGroup = Groups[side];
                var scoredOwn = objPockets.Any(id => activeGroup is null || (activeGroup == "solid" ? id <= 7 : id >= 9));
                if (scoredOwn)
                {
                    kept = true;
                    if (string.IsNullOrEmpty(note)) note = objPockets.Length > 1 ? $"Quá hay! Vào {objPockets.Length} bi!" : "Đánh tiếp!";
                }
                else
                {
                    note = wasBreak ? "Phá bi tốt! Tới lượt đối thủ." : "Không vào bi — chuyển lượt.";
                }
            }
        }

        if (winner >= 0)
        {
            Over = true;
            Winner = winner;
        }
        else if (foul)
        {
            Turn = 1 - side;
            BallInHand = true;
            BreakScratch = wasBreak && scratched;
            var (sx, sz) = PoolTable.SafeSpot(Balls, BreakScratch);
            Balls[0].Sunk = false; Balls[0].X = sx; Balls[0].Z = sz; Balls[0].Vx = 0; Balls[0].Vz = 0;
        }
        else if (!kept)
        {
            Turn = 1 - side;
        }

        Status = note;
        var report = new ShotReport
        {
            Shooter = side, Angle = angle, Power = power, FirstHit = firstHit,
            Pocketed = pocketed, Scratched = scratched, Foul = foul,
            Note = note, KeptTurn = kept && winner < 0, Winner = winner,
            Frames = frames, PockEvents = events
        };
        LastShot = report;
        return report;
    }

    public void GiveUp(int side)
    {
        if (Over) return;
        Over = true;
        Winner = 1 - side;
        Status = "Trận đấu kết thúc (bỏ cuộc).";
    }
}

/// <summary>Smart 8-ball AI with ghost-ball pocketing, blocking checks, ball-in-hand placement, and human-friendly jitter.</summary>
public static class PoolBot
{
    public static ShotPlan Choose(PoolMatch match, int side, int level, Random rng)
    {
        level = Math.Clamp(level, 0, 2);
        if (match.IsBreak)
        {
            var jitter = (0.04 - level * 0.014) * (rng.NextDouble() * 2 - 1);
            return new(jitter, 0.92 + rng.NextDouble() * 0.08, 0, 0.25);
        }

        var balls = match.Balls;
        var targets = balls.Where(b => !b.Sunk && match.CanTarget(side, b.Id)).ToArray();
        if (targets.Length == 0) return new(0, 0.6, 0, 0);

        double? placeX = null, placeZ = null;
        var cueX = balls[0].X;
        var cueZ = balls[0].Z;

        // If ball-in-hand, test clean positions directly behind the best easy target ball.
        if (match.BallInHand)
        {
            var bestPlace = double.NegativeInfinity;
            foreach (var t in targets)
            {
                foreach (var pk in PoolTable.Pockets)
                {
                    var pdx = pk.X - t.X; var pdz = pk.Z - t.Z;
                    var pLen = Math.Sqrt(pdx * pdx + pdz * pdz);
                    if (pLen < 0.08 || Blocked(balls, t.X, t.Z, pk.X, pk.Z, t.Id, -1)) continue;
                    var gx = t.X - (pdx / pLen) * PoolTable.BallR * 2.0;
                    var gz = t.Z - (pdz / pLen) * PoolTable.BallR * 2.0;
                    var cx = gx - (pdx / pLen) * 0.36;
                    var cz = gz - (pdz / pLen) * 0.36;
                    if (!PoolTable.CanPlace(balls, cx, cz, match.BreakScratch)) continue;
                    var score = 2.0 - pLen * 0.5;
                    if (score > bestPlace) { bestPlace = score; placeX = cx; placeZ = cz; cueX = cx; cueZ = cz; }
                }
            }
            if (placeX is null)
            {
                var (sx, sz) = PoolTable.SafeSpot(balls, match.BreakScratch);
                placeX = sx; placeZ = sz; cueX = sx; cueZ = sz;
            }
        }

        var bestScore = double.NegativeInfinity;
        var bestAngle = 0.0;
        var bestPower = 0.62;
        var foundPocket = false;

        foreach (var t in targets)
        {
            foreach (var pk in PoolTable.Pockets)
            {
                var pdx = pk.X - t.X; var pdz = pk.Z - t.Z;
                var pDist = Math.Sqrt(pdx * pdx + pdz * pdz);
                if (pDist < 0.05) continue;
                var pnx = pdx / pDist; var pnz = pdz / pDist;
                // Ghost-ball position required so object ball travels straight to pocket centre.
                var gx = t.X - pnx * (PoolTable.BallR * 2);
                var gz = t.Z - pnz * (PoolTable.BallR * 2);
                if (Math.Abs(gx) > PoolTable.HalfW - PoolTable.BallR || Math.Abs(gz) > PoolTable.HalfH - PoolTable.BallR) continue;

                var cdx = gx - cueX; var cdz = gz - cueZ;
                var cDist = Math.Sqrt(cdx * cdx + cdz * cdz);
                if (cDist < 0.04) continue;
                var cnx = cdx / cDist; var cnz = cdz / cDist;

                var cut = cnx * pnx + cnz * pnz;
                if (cut < 0.18) continue; // Ignore impossible extreme thin cuts.

                if (Blocked(balls, cueX, cueZ, gx, gz, 0, t.Id)) continue;
                if (Blocked(balls, t.X, t.Z, pk.X, pk.Z, t.Id, -1)) continue;

                var score = cut * 4.5 - (cDist + pDist) * 0.65;
                if (score > bestScore)
                {
                    bestScore = score;
                    bestAngle = Math.Atan2(cdz, cdx);
                    bestPower = Math.Clamp(0.32 + (cDist + pDist) * 0.21 + (1 - cut) * 0.18, 0.34, 0.88);
                    foundPocket = true;
                }
            }
        }

        if (!foundPocket)
        {
            // Fallback safe contact shot toward the nearest legal target ball.
            var nearest = targets.OrderBy(t => Math.Pow(t.X - cueX, 2) + Math.Pow(t.Z - cueZ, 2)).First();
            bestAngle = Math.Atan2(nearest.Z - cueZ, nearest.X - cueX);
            bestPower = 0.56;
        }

        // Level-based human-friendly aim spread (easy = missable, medium = fun, hard = sharp!).
        double spread = level switch { 0 => 0.115, 1 => 0.045, _ => 0.012 };
        var aimErr = (rng.NextDouble() + rng.NextDouble() - 1.0) * spread;
        var pwrErr = (rng.NextDouble() * 2 - 1) * (level == 0 ? 0.14 : level == 1 ? 0.06 : 0.025);
        return new(bestAngle + aimErr, Math.Clamp(bestPower + pwrErr, 0.28, 0.96), 0, 0, placeX, placeZ);
    }

    private static bool Blocked(Ball[] balls, double x0, double z0, double x1, double z1, int skipA, int skipB)
    {
        var dx = x1 - x0; var dz = z1 - z0;
        var lenSq = dx * dx + dz * dz;
        if (lenSq < 1e-9) return false;
        var blockDistSq = (PoolTable.BallR * 2.02) * (PoolTable.BallR * 2.02);
        foreach (var b in balls)
        {
            if (b.Sunk || b.Id == skipA || b.Id == skipB) continue;
            var u = Math.Clamp(((b.X - x0) * dx + (b.Z - z0) * dz) / lenSq, 0, 1);
            var px = x0 + u * dx; var pz = z0 + u * dz;
            var dSq = (b.X - px) * (b.X - px) + (b.Z - pz) * (b.Z - pz);
            if (dSq < blockDistSq) return true;
        }
        return false;
    }
}
