using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using Microsoft.Win32.SafeHandles;

namespace YoriPhone;

internal sealed class Receiver(bool sound = false, bool second = false, bool reduceResolution = false)
{
    public string Name { get; } = "YoriDesk-" + RandomNumberGenerator.GetString("ABCDEFGHJKLMNPQRSTUVWXYZ", 3);
    public string Code { get; } = RandomNumberGenerator.GetInt32(1000,10000).ToString();
    readonly string audioName = "YoriAudio-" + Guid.NewGuid().ToString("N");
    public Action? SoundFailed { get; init; }
    readonly string pipeName = "YoriVideo-" + Guid.NewGuid().ToString("N");

    internal ProcessStartInfo StartInfo(string root)
    {
        var psi = new ProcessStartInfo(Path.Combine(root, "uxplay.exe"))
        {
            UseShellExecute = false, WorkingDirectory = root, CreateNoWindow = true,
        };
        var plugins = Path.Combine(root, "lib", "gstreamer-1.0");
        psi.Environment["PATH"] = string.Join(';', root, Path.Combine(root, "bin"), Environment.SystemDirectory);
        foreach (string key in new[] { "GST_PLUGIN_PATH", "GST_PLUGIN_SYSTEM_PATH" })
            psi.Environment[key] = psi.Environment[key + "_1_0"] = plugins;
        psi.Environment["GST_REGISTRY"] = Path.Combine(root, "registry.bin");
        // Avoid picking up user-wide UxPlay options (e.g. a different sink or credentials).
        File.WriteAllText(Path.Combine(root, "yori.rc"), "");
        string sink = @"videoconvert ! video/x-raw,format=I420 ! y4menc name=iphone_mirror_y4m ! filesink sync=false buffer-mode=unbuffered location=""\\\\.\\pipe\\" + pipeName + "\"";
        string audio = @"audioconvert ! audio/x-raw,format=S16LE,rate=44100,channels=2 ! filesink sync=false buffer-mode=unbuffered location=""\\\\.\\pipe\\" + audioName + "\"";
        foreach (string arg in new[] {
            "-rc", "yori.rc", "-n", Name, "-nh", "-m", "-pin", Code,
            "-p", "tcp", second ? "7102,7002,7003" : "7100,7000,7001", "-p", "udp", second ? "6002,6003,7012" : "6000,6001,7011",
            // AirPlay negotiates the actual frame size. Keep the viewing-only
            // auxiliary stream small when two decoders are active.
            "-s", second || reduceResolution ? "1280x720@30" : "1920x1080@30", "-fps", "30",
            "-vp", "h264parse config-interval=-1 disable-passthrough=true",
            "-vd", "avdec_h264 output-corrupt=false discard-corrupted-frames=true",
            "-vc", "videoconvert ! video/x-raw,format=I420", "-vs", sink,
            "-as", sound ? audio : "0", "-vsync", "no", "-nofreeze"
        }) psi.ArgumentList.Add(arg);
        return psi;
    }

    public async Task RunAsync(string root, Action listening, Action<PhoneVideo> render, CancellationToken cancel)
    {
        using var pipe = new NamedPipeServerStream(pipeName, PipeDirection.In, 1,
            PipeTransmissionMode.Byte, PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly, 1048576, 0);
        using var audioPipe = sound ? new NamedPipeServerStream(audioName, PipeDirection.In, 1,
            PipeTransmissionMode.Byte, PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly, 65536, 0) : null;
        using var job = new ReceiverJob();
        using var process = Process.Start(StartInfo(root)) ?? throw new IOException("无法打开投屏组件。");
        Task audio = Task.CompletedTask;
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        try
        {
            job.Attach(process);
            if (audioPipe != null)
                audio = AudioOutput.PlayAsync(audioPipe,process.Id,SoundFailed,stop.Token);
            using var close = stop.Token.Register(() =>
            {
                // A synchronous read on a silent writer also has to be unblocked.
                job.Dispose();
                pipe.Dispose();
            });
            _ = process.WaitForExitAsync().ContinueWith(_ => {
                try { stop.Cancel(); } catch (ObjectDisposedException) { }
            }, TaskScheduler.Default);
            stop.CancelAfter(TimeSpan.FromMinutes(3));
            listening();
            await pipe.WaitForConnectionAsync(stop.Token);
            if (!GetNamedPipeClientProcessId(pipe.SafePipeHandle, out uint pid) || pid != process.Id)
                throw new IOException("画面来源不匹配。");
            using var stream = new BufferedStream(pipe, 65536);
            var video = new PhoneVideo(stream);
            while (!stop.IsCancellationRequested)
            {
                video.ReadFrame();
                stop.CancelAfter(TimeSpan.FromSeconds(45));
                render(video);
            }
        }
        finally
        {
            stop.Cancel();
            audioPipe?.Dispose();
            await audio;
            try { if (!process.HasExited) process.Kill(true); }
            catch (InvalidOperationException) when (process.HasExited) { }
            await process.WaitForExitAsync();
        }
    }
    [DllImport("kernel32.dll")]
    static extern bool GetNamedPipeClientProcessId(SafePipeHandle pipe, out uint pid);
}

// Also end the local AirPlay listener if the window process crashes.
internal sealed class ReceiverJob : IDisposable
{
    readonly SafeFileHandle handle = CreateJobObject(IntPtr.Zero, null);
    public void Attach(Process child)
    {
        // Windows x64 JOBOBJECT_EXTENDED_LIMIT_INFORMATION, BasicLimitInformation.LimitFlags.
        var limits = new byte[144];
        BitConverter.GetBytes(0x2000).CopyTo(limits, 16); // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if (handle.IsInvalid || !SetInformationJobObject(handle, 9, limits, (uint)limits.Length) ||
            !AssignProcessToJobObject(handle, child.SafeHandle))
            throw new IOException("无法安全管理投屏进程。");
    }
    public void Dispose() => handle.Dispose();
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern SafeFileHandle CreateJobObject(IntPtr attributes, string? name);
    [DllImport("kernel32.dll")]
    static extern bool SetInformationJobObject(SafeFileHandle job, int kind, byte[] info, uint length);
    [DllImport("kernel32.dll")]
    static extern bool AssignProcessToJobObject(SafeFileHandle job, SafeProcessHandle process);
}
