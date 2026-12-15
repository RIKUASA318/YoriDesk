namespace YoriPhone;

// Boot-keyboard shape in GATT report mode. The report ID lives in the
// Report Reference descriptor, never in the 8-byte notification itself.
internal static class KeyboardReport
{
    public static readonly byte[] Map = [
        0x05,1,0x09,6,0xa1,1,0x85,2,
        0x05,7,0x19,0xe0,0x29,0xe7,0x15,0,0x25,1,0x75,1,0x95,8,0x81,2,
        0x95,1,0x75,8,0x81,3,
        0x95,6,0x75,8,0x15,0,0x25,0x65,0x19,0,0x29,0x65,0x81,0,0xc0
    ];
    public static byte Key(int vk) => (byte)(vk switch
    {
        >= 65 and <= 90 => vk - 65 + 4,
        >= 49 and <= 57 => vk - 49 + 30, 48 => 39,
        13 => 40, 27 => 41, 8 => 42, 9 => 43, 32 => 44,
        189 => 45, 187 => 46, 219 => 47, 221 => 48, 220 => 49,
        186 => 51, 222 => 52, 192 => 53, 188 => 54, 190 => 55, 191 => 56,
        36 => 74, 33 => 75, 46 => 76, 35 => 77, 34 => 78,
        39 => 79, 37 => 80, 40 => 81, 38 => 82,
        >= 112 and <= 123 => vk - 112 + 58,
        >= 97 and <= 105 => vk - 97 + 89, 96 => 98,
        111 => 84, 106 => 85, 109 => 86, 107 => 87, 110 => 99,
        _ => 0
    });

    public static byte[] Chord(byte code, int mods) => [(byte)mods,0,code,0,0,0,0,0];
    public static byte[] Shortcut(int index) => index switch {
        1 => Chord(Key(72),8), // Command-H
        2 => Chord(43,8),      // Command-Tab
        3 => Chord(44,8),      // Command-Space
        4 => Chord(44,1),      // Control-Space
        _ => throw new ArgumentOutOfRangeException(nameof(index))
    };
    // Text injection is deliberately limited to printable US characters.
    // Never convert a pasted newline into an implicit submit.
    public static byte[]? Printable(char c)
    {
        const string plain = "abcdefghijklmnopqrstuvwxyz1234567890 -=[]\\;'`,./";
        const string upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ!@#$%^&*() _+{}|:\"~<>?";
        int i = plain.IndexOf(c);
        bool shift = i < 0;
        if (shift) i = upper.IndexOf(c);
        if (i < 0) return null;
        return Chord((byte)(i < 36 ? i + 4 : i == 36 ? 44 : i <= 41 ? i+8 : i+9),shift ? 2 : 0);
    }
}

// Single writer. On focus loss discard all queued presses and always send
// key-up to the *original* peer before any new capture can start.
internal sealed class KeyPump(Func<byte[],Task<bool>> send, Action failed)
{
    readonly Queue<byte[]> pending = new();
    bool running, closed;
    Task drain = Task.CompletedTask;
    public bool Add(byte[] state)
    {
        if (closed || state.Length != 8 || pending.Count >= 64) return false;
        pending.Enqueue(state);
        Start();
        return true;
    }
    public bool Tap(byte[] state) => Add(state) && Add(new byte[8]);
    public Task Flush() => drain;
    public Task Stop()
    {
        if (!closed)
        {
            closed = true;
            pending.Clear();
            pending.Enqueue(new byte[8]);
            Start();
        }
        return drain;
    }
    void Start()
    {
        if (running) return;
        running = true;
        drain = SendAll();
    }
    async Task SendAll()
    {
        await Task.Yield();
        try
        {
            while (pending.TryDequeue(out var state))
                if (!await send(state).WaitAsync(TimeSpan.FromMilliseconds(900)))
                    throw new InvalidOperationException();
        }
        catch (Exception)
        {
            pending.Clear();
            bool notify = !closed;
            closed = true;
            if (notify) failed();
            try { await send(new byte[8]).WaitAsync(TimeSpan.FromMilliseconds(300)); }
            catch (Exception) { }
        }
        finally { running = false; }
    }
}
