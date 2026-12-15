using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Security.Cryptography;

namespace YoriPhone;

// Optional Windows USB preview. Public ABI of Mirract v1.8.5 (GPLv3):
// https://github.com/RayrenSX/iPhoneMirror/blob/v1.8.5/src/Core/include/iPhoneMirror/CoreApi.h
// Never run an installer, modify drivers or start the companion application.
internal static class UsbFiles
{
    public const string Archive = "Mirract-v1.8.5-win-x64.zip";
    const string Digest = "581d6f45488d045598c1a69dd63cf8e777e683d637116d1e33e28cd1d6691666";
    const int Bytes = 318759611;
    public static string Cache => Path.Combine(Runtime.Storage, Archive);
    static readonly string[] Libraries = ["iPhoneMirror.Core.dll", "libusb-1.0.dll", "libusb0.dll"];

    internal static async Task Extract(string path, string root, CancellationToken token)
    {
        using var input = File.OpenRead(path);
        if (input.Length != Bytes || !Digest.Equals(Convert.ToHexString(
            await SHA256.HashDataAsync(input, token)), StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("USB 组件校验失败，请重新下载或替换本机缓存。");
        input.Position = 0;
        using var zip = new ZipArchive(input,ZipArchiveMode.Read);
        Directory.CreateDirectory(root);
        foreach (var name in Libraries)
        {
            token.ThrowIfCancellationRequested();
            var file = zip.GetEntry("Mirract-v1.8.5-win-x64/" + name) ??
                throw new InvalidDataException("USB 组件不完整。");
            file.ExtractToFile(Path.Combine(root,name));
        }
    }

    internal static async Task<string> Prepare(bool allowDownload, IProgress<Preparation> progress, CancellationToken token)
    {
        Directory.CreateDirectory(Runtime.Storage);
        string root = Path.Combine(Runtime.Storage, "usb-" + Guid.NewGuid().ToString("N"));
        string temp = root + ".part";
        try
        {
            bool download = !File.Exists(Cache);
            if (download)
            {
                if (!allowDownload) throw new InvalidDataException("请重新点击下载 USB 组件。");
                using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
                timeout.CancelAfter(TimeSpan.FromMinutes(10));
                using var http = new HttpClient();
                await using var source = await http.GetStreamAsync(
                    "https://github.com/RayrenSX/iPhoneMirror/releases/download/v1.8.5/" + Archive, timeout.Token);
                await using var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None);
                var buffer = new byte[131072];
                int n, last = -1;
                while ((n = await source.ReadAsync(buffer,timeout.Token)) != 0)
                {
                    if (output.Length + n > Bytes) throw new InvalidDataException("USB 组件大小异常。");
                    await output.WriteAsync(buffer.AsMemory(0,n),timeout.Token);
                    int percent = (int)(output.Length * 100 / Bytes);
                    if (percent != last) progress.Report(new("正在下载 USB 组件",last = percent));
                }
            }
            progress.Report(new("正在校验 USB 组件…"));
            await Extract(download ? temp : Cache,root,token);
            if (download) File.Move(temp,Cache,true);
            return root;
        }
        catch
        {
            if (Directory.Exists(root)) Directory.Delete(root,true);
            throw;
        }
        finally { if (File.Exists(temp)) File.Delete(temp); }
    }
}

internal sealed class UsbReceiver
{
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct Device
    {
        public uint Size, Version, Id, Port;
        public int State, Usb, Paired, Accessible;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)] public string Serial;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)] public string Name;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=64)] public string Product;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string OS;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string Connection;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=192)] public string Status;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Settings
    {
        public uint Size, Version, Width, Height, Fps;
        public int Audio;
        public float Volume;
        public uint UsbWidth, UsbHeight, Mode, Decoder, Color;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Info
    {
        public uint Size, Version, Width, Height, Stride, Format;
        public long Time;
    }
    // win-x64 only. Bind exports to the checked DLL handle, not the DLL search path.
    delegate int Init();
    delegate void Shutdown();
    delegate int ListDevices([In,Out] Device[]? list, ref uint count, int refresh);
    delegate int Create([MarshalAs(UnmanagedType.LPWStr)] string serial,ref Settings options,out ulong handle);
    delegate int ReadVideo(ulong handle, ref Info info, [Out] byte[] buffer, ref uint bytes,uint width,uint height);
    delegate int Stop(ulong handle);
    delegate void Destroy(ulong handle);

    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    static extern nint LoadLibraryExW(string path,nint file,uint flags);
    static readonly SemaphoreSlim lease = new(1,1);

    public async Task RunAsync(bool download,bool audio,IProgress<Preparation> progress,
        Func<string, bool> confirm,Action<VideoFrame> draw,CancellationToken token)
    {
        if (!await lease.WaitAsync(0,token)) throw new InvalidDataException("另一扇窗口正在使用 USB 投屏。");
        string? root = null;
        nint module = 0;
        try
        {
            root = await UsbFiles.Prepare(download,progress,token);
            token.ThrowIfCancellationRequested();
            module = LoadLibraryExW(Path.Combine(root,"iPhoneMirror.Core.dll"),0,0x900);
            if (module == 0) throw new InvalidDataException("USB 组件加载失败，请检查 Windows 媒体功能和驱动支持。");
            T Bind<T>(string name) where T:Delegate =>
                Marshal.GetDelegateForFunctionPointer<T>(NativeLibrary.GetExport(module,name));
            if (Bind<Init>("im_api_version")() != 18) throw new InvalidDataException("USB 组件版本不匹配。");
            var shutdown = Bind<Shutdown>("im_shutdown");
            var list = Bind<ListDevices>("im_refresh_devices_ex");
            var create = Bind<Create>("im_session_create");
            var read = Bind<ReadVideo>("im_session_copy_latest_video_frame");
            var stop = Bind<Stop>("im_session_stop");
            var destroy = Bind<Destroy>("im_session_destroy");
            if (Bind<Init>("im_initialize")() != 0) throw new InvalidDataException("USB 组件初始化失败。");
            try
            {
                progress.Report(new("正在查找已信任的 iPhone…"));
                uint count = 0;
                var listed = list(null,ref count,1);
                if (listed is not (0 or -3) || count is 0 or > 32)
                    throw new InvalidDataException("未找到 iPhone。请检查数据线和 Apple 设备驱动，并解锁手机。");
                var all = new Device[count];
                for (int i=0;i<all.Length;i++) all[i].Size = (uint)Marshal.SizeOf<Device>();
                if (list(all,ref count,1) != 0 || count > all.Length)
                    throw new InvalidDataException("USB 设备已变化，请重试。");
                var connected = all.Take((int)count).Where(d => d.Usb == 1).ToArray();
                if (connected.Length != 1) throw new InvalidDataException("请只接入一台要投屏的 USB 设备。");
                var phone = connected[0];
                if (phone.Paired != 1 || phone.Accessible != 1 || phone.State != 4 ||
                    string.IsNullOrWhiteSpace(phone.Serial))
                    throw new InvalidDataException("请在 iPhone 上解锁并信任这台电脑，再重新连接。");
                token.ThrowIfCancellationRequested();
                if (!confirm(phone.Name)) return;
                token.ThrowIfCancellationRequested();
                progress.Report(new("正在打开 USB 画面…"));
                Settings config = new() { Size=(uint)Marshal.SizeOf<Settings>(),Version=18,
                    Width=1280,Height=720,Fps=30,Audio=audio?1:0,Volume=1 };
                if (create(phone.Serial,ref config,out ulong handle) != 0 || handle == 0)
                    throw new InvalidDataException("无法启动 USB 投屏。请检查兼容的 USB 采集驱动，或改用无线投屏。");
                try
                {
                    var buffer = new byte[1280*720*4];
                    var pixels = Array.Empty<byte>();
                    long last = Environment.TickCount64;
                    long? previous = null;
                    while (!token.IsCancellationRequested)
                    {
                        Info frame = new() { Size=(uint)Marshal.SizeOf<Info>() };
                        uint size=(uint)buffer.Length;
                        int code=read(handle,ref frame,buffer,ref size,1280,1280);
                        if (code == -3 && size > buffer.Length && size <= 4096*2160*4)
                            buffer=new byte[size];
                        if (code==0 && frame.Time != previous && frame.Width>0 && frame.Height>0)
                        {
                            int w = checked((int)frame.Width), h = checked((int)frame.Height);
                            if (frame.Format!=1 || w>4096 || h>4096 || frame.Stride<w*4 || (ulong)frame.Stride*(uint)h > size || size>buffer.Length)
                                throw new InvalidDataException("USB 画面格式错误。");
                            if (pixels.Length!=w*h*4) pixels=new byte[w*h*4];
                            for (int y=0;y<h;y++)
                                Buffer.BlockCopy(buffer,(int)frame.Stride*y,pixels,w*4*y,w*4);
                            previous = frame.Time;
                            last=Environment.TickCount64;
                            draw(new VideoFrame(w,h,pixels,last));
                        }
                        if (Environment.TickCount64-last>20000)
                            throw new InvalidDataException("未收到 USB 画面，请检查驱动、信任状态和数据线。");
                        await Task.Delay(33,token);
                    }
                }
                finally
                {
                    int result;
                    try { result=stop(handle); }
                    finally { destroy(handle); }
                    if (result != 0) throw new InvalidDataException("请拔下并重新连接数据线，确认手机已恢复正常 USB 模式。");
                }
            }
            finally { shutdown(); }
        }
        finally
        {
            try
            {
                if (module!=0) NativeLibrary.Free(module);
                if (root!=null) Directory.Delete(root,true);
            }
            finally { lease.Release(); }
        }
    }
}
