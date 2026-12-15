using System.IO;
using System.Text.Json;

namespace YoriPhone;

internal sealed record Preferences(bool PrepareMouse = false, int Speed = 100)
{
    public static Preferences Load(string path)
    {
        try
        {
            var p = JsonSerializer.Deserialize<Preferences>(File.ReadAllText(path));
            if (p != null) return p with { Speed = Math.Clamp(p.Speed, 40, 180) };
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException) { }
        return new();
    }

    public void Save(string path)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var tmp = path + "." + Guid.NewGuid().ToString("N");
        try
        {
            File.WriteAllText(tmp, JsonSerializer.Serialize(this));
            File.Move(tmp, path, true);
        }
        finally { if (File.Exists(tmp)) File.Delete(tmp); }
    }
}

// Carry fractional movement between Windows events instead of losing slow
// motion or treating each precision-wheel event as a complete wheel step.
internal sealed class PointerMotion(int percent)
{
    int offsetX, offsetY, wheel;
    static int Take(ref int rest, int amount, int units)
    {
        var value = rest + amount;
        rest = value % units;
        return value / units;
    }
    public (int X, int Y) Move(int x, int y) =>
        (Take(ref offsetX, x * percent, 100), Take(ref offsetY, y * percent, 100));
    public int Wheel(int delta) => Take(ref wheel, delta, 120);
}

// One pump per capture. An old asynchronous write can never drain a new
// session's queue or redirect a release to a different phone.
internal sealed class MousePump(Func<byte[], Task<bool>> write, Action failed)
{
    readonly PointerQueue queue = new();
    bool busy, stopped;
    Task drain = Task.CompletedTask;
    // Clear a button the phone might still consider pressed after a radio loss.
    public void Prime()
    {
        if (stopped || busy) return;
        queue.Release();
        Start();
    }
    public bool Add(bool down, int dx = 0, int dy = 0, int wheel = 0)
    {
        if (stopped || !queue.Add(down, dx, dy, wheel)) return false;
        Start();
        return !stopped;
    }

    public Task Stop()
    {
        if (!stopped)
        {
            stopped = true;
            queue.Release();
            Start();
        }
        return drain;
    }

    void Start()
    {
        if (busy) return;
        busy = true;
        drain = FlushAsync();
    }
    async Task FlushAsync()
    {
        // Keep the task assigned before a synchronous transport failure can
        // invoke the caller's release handler.
        await Task.Yield();
        try
        {
            while (queue.Next() is { } report)
            {
                if (!await write(report).WaitAsync(TimeSpan.FromMilliseconds(900)))
                    throw new IOException("蓝牙鼠标连接已断开。");
            }
        }
        catch (Exception)
        {
            bool notify = !stopped;
            stopped = true;
            if (notify) failed();
            try { await write(new byte[6]).WaitAsync(TimeSpan.FromMilliseconds(300)); }
            catch (Exception) { /* device is no longer reachable */ }
        }
        finally { busy = false; }
    }
}

internal enum LinkState { Waiting, Multiple, Paused, Offline, Connected }
internal readonly record struct LinkSnapshot(LinkState State, string? Id = null, int Epoch = 0)
{
    public static LinkSnapshot Inspect(int clients, bool ready, bool suspended, string? id, int epoch)
    {
        if (!ready) return new(LinkState.Offline);
        if (clients > 1) return new(LinkState.Multiple);
        if (clients == 0 || string.IsNullOrEmpty(id)) return new(LinkState.Waiting);
        if (suspended) return new(LinkState.Paused);
        return new(LinkState.Connected, id, epoch);
    }
}

// Limit radio re-advertising. The user can still manually retry afterwards.
internal sealed class Recovery
{
    int attempts;
    long next;
    public bool Exhausted => attempts >= 3;
    public bool Due(long now)
    {
        if (Exhausted) return false;
        if (next == 0) next = now + (attempts switch { 0 => 1500, 1 => 4000, _ => 10000 });
        if (now < next) return false;
        attempts++;
        next = 0;
        return true;
    }
    public void Reset() { next = attempts = 0; }
}
