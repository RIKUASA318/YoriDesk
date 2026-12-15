using System.Globalization;
using System.IO;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Runtime.Intrinsics;
using System.Runtime.Intrinsics.X86;
using System.Text;

namespace YoriPhone;

// A local Y4M pipe carries I420. A new header can arrive mid-stream on rotation.
internal sealed class PhoneVideo(Stream source)
{
    readonly byte[] header = new byte[512];
    byte[] planes = [];
    public byte[] Pixels { get; private set; } = [];
    public int Width { get; private set; }
    public int Height { get; private set; }

    internal VideoFrame Exchange(byte[]? spare)
    {
        var frame = new VideoFrame(Width, Height, Pixels, Environment.TickCount64);
        Pixels = spare?.Length == Pixels.Length ? spare : new byte[Pixels.Length];
        return frame;
    }

    string Line()
    {
        for (int i = 0; i < header.Length; i++)
        {
            int b = source.ReadByte();
            if (b == -1) throw new EndOfStreamException();
            if (b == '\n') return Encoding.ASCII.GetString(header, 0, i).TrimEnd('\r');
            header[i] = (byte)b;
        }
        throw new InvalidDataException("投屏数据头过长");
    }

    void Configure(string line)
    {
        string[] parts = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        int Dimension(char key)
        {
            var field = parts.FirstOrDefault(s => s.StartsWith(key));
            return field != null && int.TryParse(field.AsSpan(1), NumberStyles.None,
                CultureInfo.InvariantCulture, out int n) ? n : 0;
        }
        int w = Dimension('W'), h = Dimension('H');
        if (w is < 2 or > 4096 || h is < 2 or > 4096 || (w | h) % 2 != 0 ||
            w * h > 4096 * 2160 ||
            parts.Any(p => p.StartsWith('C') && p is not ("C420" or "C420jpeg" or "C420mpeg2" or "C420paldv")))
            throw new InvalidDataException("不支持的投屏尺寸或色彩格式");
        if (w == Width && h == Height) return;
        Width = w;
        Height = h;
        planes = new byte[w * h * 3 / 2];
        Pixels = new byte[w * h * 4];
    }

    public void ReadFrame()
    {
        string line;
        while ((line = Line()).StartsWith("YUV4MPEG2 ", StringComparison.Ordinal)) Configure(line);
        if (planes.Length == 0 || (line != "FRAME" && !line.StartsWith("FRAME ", StringComparison.Ordinal)))
            throw new InvalidDataException("未收到有效画面");
        source.ReadExactly(planes);
        if (Sse41.IsSupported && Width % 4 == 0)
        {
            ConvertBlocks();
            return;
        }
        int width = Width, size = width * Height;
        var dst = Pixels;
        for (int y = 0; y < Height; y++)
        {
            int chroma = size + (y >> 1) * (width >> 1);
            for (int x = 0; x < width; x += 2)
            {
                int uv = chroma + (x >> 1);
                int u = planes[uv] - 128, v = planes[uv + size / 4] - 128;
                int red = 459 * v, green = -55 * u - 136 * v, blue = 541 * u;
                for (int j = y * width + x, end = j + 2; j < end; j++)
                {
                    int value = 298 * (planes[j] - 16) + 128;
                    dst[j * 4] = Clip(value + blue);
                    dst[j * 4 + 1] = Clip(value + green);
                    dst[j * 4 + 2] = Clip(value + red);
                    dst[j * 4 + 3] = 255;
                }
            }
        }
    }

    // I420 shares chroma across two rows. Convert a 4 x 2 block at a time,
    // using the same BT.709 coefficients and rounding as the scalar path.
    void ConvertBlocks()
    {
        int size = Width * Height, stride = Width / 4;
        var y = MemoryMarshal.Cast<byte, uint>(planes.AsSpan(0, size));
        var u = MemoryMarshal.Cast<byte, ushort>(planes.AsSpan(size, size / 4));
        var v = MemoryMarshal.Cast<byte, ushort>(planes.AsSpan(size + size / 4));
        var dst = MemoryMarshal.Cast<byte, Vector128<int>>(Pixels);
        for (int row = 0, c = 0; row < dst.Length; row += stride * 2)
        {
            for (int i = row; i < row + stride; i++, c++)
            {
                var cb = Chroma(u[c]);
                var cr = Chroma(v[c]);
                var red = cr * 459;
                var green = cb * -55 - cr * 136;
                var blue = cb * 541;
                dst[i] = Bgra(y[i], red, green, blue);
                dst[i + stride] = Bgra(y[i + stride], red, green, blue);
            }
        }
    }

    static Vector128<int> Chroma(ushort packed)
    {
        var pair = Vector128.CreateScalar(packed).AsByte();
        return Sse41.ConvertToVector128Int32(Sse2.UnpackLow(pair, pair)) - Vector128.Create(128);
    }

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    static Vector128<int> Bgra(uint packed, Vector128<int> red, Vector128<int> green, Vector128<int> blue)
    {
        var luma = Sse41.ConvertToVector128Int32(Vector128.CreateScalar(packed).AsByte());
        var value = (luma - Vector128.Create(16)) * 298 + Vector128.Create(128);
        static Vector128<int> Channel(Vector128<int> x) =>
            Vector128.Min(Vector128.Max(x >> 8, Vector128<int>.Zero), Vector128.Create(255));
        return Vector128.Create(unchecked((int)0xff000000)) | (Channel(value + red) << 16) |
            (Channel(value + green) << 8) | Channel(value + blue);
    }

    static byte Clip(int color) => (byte)Math.Clamp(color >> 8, 0, 255);
}

// Merge adjacent movement only. Never coalesce across a click or a release.
internal sealed class PointerQueue
{
    readonly Queue<(bool Down, int X, int Y, int Wheel)> reports = new();
    int x, y;
    bool down;
    public bool Add(bool pressed, int dx, int dy, int wheel)
    {
        if (reports.Count >= 24) return false;
        if (pressed != down || wheel != 0)
        {
            if (reports.Count == 23 && (x | y) != 0) return false;
            FlushMotion();
            reports.Enqueue((pressed, 0, 0, Math.Clamp(wheel, -127, 127)));
            down = pressed;
        }
        x = Math.Clamp(x + dx, -32767, 32767);
        y = Math.Clamp(y + dy, -32767, 32767);
        return true;
    }
    void FlushMotion()
    {
        if ((x | y) != 0) reports.Enqueue((down, x, y, 0));
        x = y = 0;
    }
    public void Release()
    {
        reports.Clear();
        down = false;
        x = y = 0;
        reports.Enqueue((false, 0, 0, 0));
    }
    public byte[]? Next()
    {
        if (reports.Count == 0) FlushMotion();
        if (!reports.TryDequeue(out var r)) return null;
        return [(byte)(r.Down ? 1 : 0), (byte)r.X, (byte)(r.X >> 8),
                (byte)r.Y, (byte)(r.Y >> 8), unchecked((byte)r.Wheel)];
    }
}

internal readonly record struct VideoFrame(int Width, int Height, byte[] Pixels, long Received);

// Two or three buffers rotate between decoder, pending frame and UI. A busy
// window should skip late frames instead of adding latency at the pipe.
internal sealed class LatestFrame
{
    readonly object gate = new();
    VideoFrame? pending;
    byte[]? spare;

    public bool Publish(PhoneVideo video)
    {
        lock (gate)
        {
            bool schedule = pending == null;
            pending = video.Exchange(pending?.Pixels ?? spare);
            if (schedule) spare = null;
            return schedule;
        }
    }

    public void Present(Action<VideoFrame> draw)
    {
        VideoFrame frame;
        lock (gate)
        {
            if (!pending.HasValue) return;
            frame = pending.Value;
            pending = null;
        }
        try { draw(frame); }
        finally { lock (gate) spare = frame.Pixels; }
    }
}
