using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;

namespace YoriPhone;

internal readonly record struct Preparation(string Text, int Percent = -1);

// Keep the path Windows uses for firewall rules stable, but never launch a
// previously extracted file. The lease also prevents two listeners competing.
internal sealed class Runtime : IDisposable
{
    public const string Archive = "Mirract-UxPlay-v1.8.5-win-x64.zip";
    const string UxDigest = "046be28e504fc431f38b45bfd4906e3962beafb24e5da53e0cc0f7b9fc90dd2f";
    internal const string AndroidFolder = "scrcpy-win64-v5.1";
    internal const string AndroidArchive = AndroidFolder + ".zip";
    const string AndroidDigest = "c605b06a5875f54dcceecc499dcee0eca0e3102ecfacf738660c12dbcbdc78d4";
    readonly long length;
    readonly string digest, url, fileName;
    const string Url = "https://github.com/RayrenSX/iPhoneMirror/releases/download/v1.8.5/" + Archive;
    public static readonly string Storage = Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.LocalApplicationData), "YoriDesk", "Phone");
    readonly string storage, local, cache, root, leasePath;
    FileStream? lease;
    bool ownsRoot;

    public Runtime(bool second = false) : this(Storage, AppContext.BaseDirectory,second) { }
    internal Runtime(string storage, string offline, bool second = false, bool android = false)
    {
        fileName = android ? AndroidArchive : Archive;
        length = android ? 11573911 : 74118439;
        digest = android ? AndroidDigest : UxDigest;
        url = android ? "https://github.com/Genymobile/scrcpy/releases/download/v5.1/" + AndroidArchive : Url;
        this.storage = storage;
        local = Path.Combine(offline, fileName);
        cache = Path.Combine(storage, fileName);
        root = Path.Combine(storage, android ? AndroidFolder + ".run" : second ? "receiver-1.8.5.extra" : "receiver-1.8.5.run");
        leasePath = Path.Combine(storage, android ? "android.lock" : second ? "receiver.extra.lock" : "receiver.lock");
    }
    public static Runtime Android() => new(Storage, AppContext.BaseDirectory, android: true);
    public bool Available => File.Exists(cache) || File.Exists(local);

    public async Task<string> PrepareAsync(bool mayDownload, CancellationToken cancel,
        IProgress<Preparation>? progress = null)
    {
        cancel.ThrowIfCancellationRequested();
        Directory.CreateDirectory(storage);
        try
        {
            lease = new FileStream(leasePath, FileMode.OpenOrCreate,
                                   FileAccess.ReadWrite, FileShare.None);
        }
        catch (IOException ex) when ((ex.HResult & 0xffff) is 32 or 33 or 11)
        {
            throw new InvalidDataException("已有一个反控窗口在使用投屏组件，请回到原窗口。", ex);
        }
        string path = File.Exists(local) ? local : cache;
        bool download = !File.Exists(path);
        string temp = Path.Combine(storage, $"{Guid.NewGuid():N}.part");
        try
        {
            if (download)
            {
                if (!mayDownload) throw new InvalidDataException("本机缺少投屏组件，请重新下载。");
                progress?.Report(new("正在连接 GitHub…"));
                await DownloadAsync(temp, cancel, progress);
                path = temp;
            }
            progress?.Report(new("正在校验投屏组件…"));
            using (var zip = File.OpenRead(path))
            {
                if (zip.Length != length || !digest.Equals(Convert.ToHexString(
                    await SHA256.HashDataAsync(zip, cancel)), StringComparison.OrdinalIgnoreCase))
                {
                    if (download) throw new InvalidDataException("下载文件不完整，请重试。");
                    if (path == local) throw new InvalidDataException(
                        $"客户端组件目录中的 {fileName} 校验失败。请移走这个 ZIP 后重试。");
                    zip.Dispose();
                    File.Delete(cache);
                    throw new InvalidDataException("本机的组件缓存已损坏，已清除。请重新下载。");
                }
                cancel.ThrowIfCancellationRequested();
                if (Directory.Exists(root))
                {
                    if ((File.GetAttributes(root) & FileAttributes.ReparsePoint) != 0 ||
                        !File.Exists(Path.Combine(root, ".yoriphone")))
                        throw new InvalidDataException("组件目录异常，请检查本机 YoriDesk 反控缓存。");
                    Directory.Delete(root, true);
                }
                Directory.CreateDirectory(root);
                File.WriteAllText(Path.Combine(root, ".yoriphone"), digest);
                ownsRoot = true;
                zip.Position = 0;
                using var files = new ZipArchive(zip, ZipArchiveMode.Read, leaveOpen: true);
                // Entry names are from the pinned archive. Bound extraction to this session.
                int count = 0;
                foreach (var entry in files.Entries)
                {
                    cancel.ThrowIfCancellationRequested();
                    string dest = Path.GetFullPath(Path.Combine(root, entry.FullName));
                    if (!dest.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal))
                        throw new InvalidDataException("组件路径无效。");
                    Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
                    if (entry.Name.Length != 0) entry.ExtractToFile(dest);
                    progress?.Report(new("正在准备投屏组件…", ++count * 100 / files.Entries.Count));
                }
            }
            cancel.ThrowIfCancellationRequested();
            if (download && !File.Exists(cache)) File.Move(temp, cache, false);
            return root;
        }
        catch
        {
            Dispose();
            throw;
        }
        finally { if (File.Exists(temp)) File.Delete(temp); }
    }

    async Task DownloadAsync(string temp, CancellationToken cancel, IProgress<Preparation>? progress)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        timeout.CancelAfter(TimeSpan.FromMinutes(4));
        using var client = new HttpClient();
        client.DefaultRequestHeaders.UserAgent.ParseAdd("YoriPhone/0.2");
        await using var input = await client.GetStreamAsync(url, timeout.Token);
        await using var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None);
        var buf = new byte[81920];
        int n, last = -1;
        while ((n = await input.ReadAsync(buf, timeout.Token)) > 0)
        {
            if (output.Length + n > length) throw new InvalidDataException("下载文件大小异常，已停止。");
            await output.WriteAsync(buf.AsMemory(0, n), timeout.Token);
            int percent = (int)(output.Length * 100 / length);
            if (percent != last) progress?.Report(new("正在下载投屏组件", percent));
            last = percent;
        }
    }

    public void Dispose()
    {
        try
        {
            if (ownsRoot && Directory.Exists(root) &&
                (File.GetAttributes(root) & FileAttributes.ReparsePoint) == 0)
                Directory.Delete(root, true);
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        finally { ownsRoot = false; lease?.Dispose(); lease = null; }
    }
}
