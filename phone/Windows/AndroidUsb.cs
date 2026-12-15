using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text.RegularExpressions;

namespace YoriPhone;

// Only a single, physically connected and authorized device may be selected.
// The serial is passed as one argument, never through a command interpreter.
internal sealed record AndroidDevice(string Serial, string Name)
{
    internal static AndroidDevice? Read(string list, out string hint)
    {
        hint = "请用数据线连接一台已解锁的安卓手机，开启 USB 调试。";
        AndroidDevice? target = null;
        int count = 0;
        foreach (var line in list.Split('\n'))
        {
            var fields = line.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
            if (fields.Length < 2 || line.StartsWith("List of devices",StringComparison.Ordinal)) continue;
            string serial = fields[0];
            // Reject emulators, TCP endpoints, wireless debugging service names and placeholders.
            if (serial.StartsWith("emulator-", StringComparison.OrdinalIgnoreCase) ||
                !Regex.IsMatch(serial, @"\A[A-Za-z0-9][A-Za-z0-9_-]{0,127}\z")) continue;
            if (++count > 1)
                throw new InvalidDataException("检测到多台安卓设备。请只连接要操作的那一台。");
            if (fields[1] != "device")
            {
                hint = fields[1] == "unauthorized" ? "请在手机上核对并允许这台电脑进行 USB 调试。" :
                    "设备尚未就绪。请解锁手机，检查 USB 驱动并重新插拔数据线。";
                continue;
            }
            string? model = fields.FirstOrDefault(s => s.StartsWith("model:",StringComparison.Ordinal))?[6..];
            string label = model is { Length: > 0 and <= 52 } ? model.Replace('_',' ') : "Android";
            target = new(serial, label + "  ·  " + serial[Math.Max(0, serial.Length-4)..]);
        }
        return target;
    }
}

// The bundled adb daemon and the mirror are owned by this session's job.
// Use an isolated loopback socket instead of changing or stopping the user's adb server.
internal sealed class AndroidUsb : IDisposable
{
    readonly ReceiverJob job = new();
    readonly string bin;
    internal int Port { get; }

    internal AndroidUsb(string root)
    {
        bin = Path.Combine(root, Runtime.AndroidFolder);
        using var local = new TcpListener(IPAddress.Loopback, 0);
        local.Start();
        Port = ((IPEndPoint)local.LocalEndpoint).Port;
    }

    internal static ProcessStartInfo Command(string bin, int port, string tool)
    {
        var info = new ProcessStartInfo(Path.Combine(bin, tool)) {
            WorkingDirectory = bin, UseShellExecute = false, CreateNoWindow = true
        };
        var env = info.Environment;
        env["PATH"] = bin + ";" + Environment.SystemDirectory;
        env["ADB"] = Path.Combine(bin, "adb.exe");
        env["SCRCPY_SERVER_PATH"] = Path.Combine(bin, "scrcpy-server");
        env.Remove("ANDROID_SERIAL");
        env.Remove("ANDROID_ADB_SERVER_ADDRESS");
        env["ADB_MDNS_AUTO_CONNECT"] = "0";
        env["ANDROID_ADB_SERVER_PORT"] = port.ToString();
        env["ADB_SERVER_SOCKET"] = "tcp:" + port;
        return info;
    }

    internal static ProcessStartInfo Mirror(string bin, int port, AndroidDevice device,
        bool watch, bool sound, bool pin, int width)
    {
        var info = Command(bin,port,"scrcpy.exe");
        var args = info.ArgumentList;
        args.Add("--serial=" + device.Serial);
        args.Add("--window-title=YoriDesk  ·  Android" + (watch ? "  ·  仅观看" : ""));
        args.Add("--window-width=" + Math.Clamp(width,240,1200));
        args.Add("--no-clipboard-autosync");
        args.Add("--no-power-on");
        if (watch) args.Add("--no-control");
        if (!sound) args.Add("--no-audio");
        if (pin) args.Add("--always-on-top");
        return info;
    }

    Process Start(ProcessStartInfo info)
    {
        var process = Process.Start(info) ?? throw new IOException("安卓组件启动失败。");
        try { job.Attach(process); return process; }
        catch
        {
            try { if (!process.HasExited) process.Kill(true); }
            finally { process.Dispose(); }
            throw;
        }
    }

    async Task<AndroidDevice?> ScanAsync(Action<string> hint, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        var info = Command(bin,Port,"adb.exe");
        info.ArgumentList.Add("devices");
        info.ArgumentList.Add("-l");
        info.RedirectStandardOutput = true;
        using var query = Start(info);
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
        timeout.CancelAfter(TimeSpan.FromSeconds(12));
        var lines = await query.StandardOutput.ReadToEndAsync(timeout.Token);
        await query.WaitForExitAsync(timeout.Token);
        if (query.ExitCode != 0 || lines.Length > 65536)
            throw new InvalidDataException("无法检测安卓设备。请检查数据线、USB 驱动及其他正在使用手机的程序。");
        var result = AndroidDevice.Read(lines,out var message);
        if (result == null) hint(message);
        return result;
    }

    public async Task<AndroidDevice> DetectAsync(Action<string> hint, CancellationToken token)
    {
        // Keep adb in the foreground so it cannot outlive the local job.
        var info = Command(bin,Port,"adb.exe");
        info.ArgumentList.Add("-L");
        info.ArgumentList.Add("tcp:" + Port);
        info.ArgumentList.Add("nodaemon");
        info.ArgumentList.Add("server");
        token.ThrowIfCancellationRequested();
        using var server = Start(info);
        var startup = Environment.TickCount64 + 15000;
        var network = System.Net.NetworkInformation.IPGlobalProperties.GetIPGlobalProperties();
        while (!network.GetActiveTcpListeners().Any(e => e.Port == Port && IPAddress.IsLoopback(e.Address)))
        {
            if (server.HasExited || Environment.TickCount64 >= startup)
                throw new InvalidDataException("安卓 USB 服务未能在本机启动，请检查是否有其他连接工具占用。");
            await Task.Delay(200, token);
        }
        var end = Environment.TickCount64 + 90000;
        string message = "请检查 USB 连接。";
        while (Environment.TickCount64 < end)
        {
            await Task.Delay(900,token);
            if (server.HasExited)
                throw new InvalidDataException("USB 服务未能启动。请关闭占用手机的连接工具后重试。");
            var found = await ScanAsync(text => { message = text; hint(text); },token);
            if (found != null) return found;
        }
        throw new InvalidDataException("等待超时。" + message);
    }

    public async Task<string> RunAsync(AndroidDevice target, bool watch, bool sound, bool pin,
        int width, Action ready, CancellationToken token)
    {
        if (await ScanAsync(_ => {},token) != target)
            throw new InvalidDataException("已连接的手机发生变化，请重新检测。");
        token.ThrowIfCancellationRequested();
        using var mirror = Start(Mirror(bin,Port,target,watch,sound,pin,width));
        try
        {
            long end = Environment.TickCount64 + 30000;
            while (!mirror.HasExited)
            {
                mirror.Refresh();
                if (mirror.MainWindowHandle != 0)
                {
                    ready();
                    await mirror.WaitForExitAsync(token);
                    break;
                }
                if (Environment.TickCount64 > end)
                    throw new InvalidDataException("等待安卓画面超时，请解锁手机并检查 USB 调试授权。");
                await Task.Delay(150,token);
            }
            return mirror.ExitCode switch {
                0 => "",
                2 => "安卓手机已断开。重新连接数据线后可再次投屏。",
                _ => "安卓投屏未启动，请检查手机授权和 USB 驱动，或关闭声音后重试。"
            };
        }
        finally
        {
            if (!mirror.HasExited && mirror.CloseMainWindow())
                await Task.WhenAny(mirror.WaitForExitAsync(),Task.Delay(1400));
        }
    }

    public void Dispose() => job.Dispose();
}
