using System.IO;
using System.Text.Json;

namespace YoriPhone;

internal sealed record Preferences(bool PrepareMouse = true, int Speed = 100,
    bool Precision = false, bool Accelerate = false, bool Smooth = true, bool Reverse = false,
    bool UseKeys = false, bool AutoHide = true, bool Sound = false, int Toggle = 8,
    WindowBox? Portrait = null, WindowBox? Landscape = null, int ScaleX = 100, int ScaleY = 100,
    int Size = 300, bool Pin = false, bool Glide = true, bool ReduceResolution = false,
    string? LastPhone = null)
{
    public static Preferences Load(string path)
    {
        try
        {
            var p = JsonSerializer.Deserialize<Preferences>(File.ReadAllText(path));
            if (p != null) return p with { Speed = Math.Clamp(p.Speed, 40, 180),
                ScaleX = Math.Clamp(p.ScaleX, 50,150), ScaleY = Math.Clamp(p.ScaleY,50,150),
                Toggle = Math.Clamp(p.Toggle, 6,10), Size = Math.Clamp(p.Size,240,430) };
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
internal sealed class PointerMotion(int percent, bool precision = false, bool accel = false, bool reverse = false, int scaleX = 100, int scaleY = 100)
{
    int offsetX, offsetY, wheel;
    static int Take(ref int rest, int amount, int units)
    {
        var value = rest + amount;
        rest = value % units;
        return value / units;
    }
    public (int X, int Y) Move(int x, int y)
    {
        var distance = Math.Max(Math.Abs(x),Math.Abs(y));
        var speed = precision ? percent / 2 : accel ? percent * Math.Clamp(distance + 6, 10, 24) / 10 : percent;
        int Axis(ref int rest, int value, int scale) =>
            Take(ref rest, (int)Math.Clamp((long)value * speed * scale,-300000000,300000000),10000);
        return (Axis(ref offsetX,x,scaleX),Axis(ref offsetY,y,scaleY));
    }
    public int Wheel(int delta) => Take(ref wheel, reverse ? -delta : delta, 120);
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

// Windows pairing is still required. This local hint only permits confirming
// the last phone with a click. A new session never gains input from hover alone.
internal static class PhoneIdentity
{
    internal static string? Fingerprint(LinkSnapshot target) =>
        target.State == LinkState.Connected && !string.IsNullOrEmpty(target.Id)
            ? Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
                System.Text.Encoding.UTF8.GetBytes(target.Id)))
            : null;

    internal static bool Matches(string? previous, LinkSnapshot target) =>
        previous != null && previous == Fingerprint(target);
}

// Track movement in the displayed image, excluding black bars. HID is relative:
// retain fractional movement and never send a jump on the first sample.
internal sealed class PointerGlide(double x, double y)
{
    double lastX = x, lastY = y, restX, restY;

    public static bool AllowsEntry(LinkSnapshot? selected, LinkSnapshot? confirmed,
        string? previous, bool clicked, bool blocked)
    {
        if (selected is not { State: LinkState.Connected, Id.Length: > 0 } target) return false;
        if (confirmed == target) return clicked || !blocked;
        return clicked && confirmed == null && PhoneIdentity.Matches(previous, target);
    }

    public static bool Contains(double x, double y, double width, double height,
        int pixelsWide, int pixelsHigh, double header, double footer)
    {
        if (width <= 0 || height <= 0 || pixelsWide <= 0 || pixelsHigh <= 0) return false;
        double scale = Math.Min(width / pixelsWide, height / pixelsHigh);
        double left = Math.Max(0, width - pixelsWide * scale) / 2;
        double top = Math.Max(0, height - pixelsHigh * scale) / 2;
        return x >= left && x < width - left &&
               y >= Math.Max(top, header) && y < height - Math.Max(top, footer);
    }

    public (int X,int Y)? Move(double nextX, double nextY, bool inside, bool dragging)
    {
        // A swipe may cross the edge. Hold capture until the button comes up.
        if (!inside && !dragging) return null;
        restX += nextX - lastX;
        restY += nextY - lastY;
        lastX = nextX;
        lastY = nextY;
        int dx = (int)restX, dy = (int)restY;
        restX -= dx;
        restY -= dy;
        return (dx,dy);
    }
}
