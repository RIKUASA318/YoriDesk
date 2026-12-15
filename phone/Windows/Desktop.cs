namespace YoriPhone;

internal readonly record struct WindowBox(double X, double Y, double Width, double Height)
{
    internal bool Intersects(WindowBox area) =>
        X + Width > area.X + 40 && X < area.X + area.Width - 40 &&
        Y >= area.Y && Y < area.Y + area.Height - 50;

    // The chosen size refers to the short edge of the image. Keep a phone
    // on the current display, including monitors left of the primary one.
    internal static WindowBox Fit(WindowBox area, WindowBox current, double ratio,
        double size, double borderX, double borderY)
    {
        var maxHeight = Math.Max(1, Math.Min(area.Height - borderY - 12, (area.Width - borderX - 12) / ratio));
        double h = Math.Min(maxHeight, size / Math.Min(1,ratio));
        double width = Math.Max(252, Math.Round(h * ratio + borderX));
        double height = Math.Max(210, Math.Round(h + borderY));
        var x = current.X + (current.Width - width) / 2;
        var y = current.Y + (current.Height - height) / 2;
        return new(Math.Max(area.X, Math.Min(x,area.X + area.Width - width)),
                   Math.Max(area.Y, Math.Min(y,area.Y + area.Height - height)),width,height);
    }
}

internal sealed class ScrollFilter
{
    int pending;
    public void Add(int delta) => pending = Math.Clamp(pending + delta, -24, 24);
    public int Take()
    {
        if (pending == 0) return 0;
        int next = Math.Sign(pending) * (1 + Math.Abs(pending) / 5);
        pending -= next;
        return next;
    }
    public void Reset() => pending = 0;
}

internal static class NotificationSummary
{
    static readonly string[] categories = ["其他","来电","未接来电","语音信箱","社交","日程",
        "邮件","新闻","健康","商务","位置","娱乐"];
    internal static string? Decode(byte[] data)
    {
        // Drop historical, silent, removed, modified and malformed events.
        if (data.Length != 8 || data[0] != 0 || (data[1] & 5) != 0 ||
            data[2] >= categories.Length || data[3] == 0) return null;
        return $"iPhone  ·  {categories[data[2]]}通知  {data[3]} 条";
    }
}
