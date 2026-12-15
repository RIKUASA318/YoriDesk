// Compiled into the Windows installer. Only the public YoriDesk release channel is accepted.
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Drawing = System.Drawing;

internal static partial class ReachUpdate {
    const int Build = BUILD_NUMBER;
    const string ClientVersion = "REACH_VERSION";
    const string Repo = "RIKUASA318/YoriDesk";
    static string Title { get { return Language.Text("Yori 远程 · 在线更新", "YoriDesk · Updates", "YoriDesk · 更新"); } }
    const string Asset = "YoriDesk-Setup.exe";
    static string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly HttpClient Client = new HttpClient { Timeout = TimeSpan.FromMinutes(8) };
    static readonly HttpClient RedirectClient = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(30) };

    [STAThread]
    static int Main(string[] args) {
        if (args.Length == 2 && args[0] == "--tray-startup") return TrayStartup.Run(args[1]);
        if (args.Length == 1 && args[0] == "--uninstall") return Maintenance.Uninstall();
        int rootArg = Array.IndexOf(args, "--root");
        if (rootArg >= 0) {
            if (rootArg + 1 >= args.Length) return 1;
            Root = Path.GetFullPath(args[rootArg + 1]);
        }
        bool quiet = Array.IndexOf(args, "--startup") >= 0;
        bool probe = Array.IndexOf(args, "--verify-channel") >= 0;
        using (var mutex = new Mutex(false, @"Local\YoriDesk.Update")) {
            try {
                if (!mutex.WaitOne(0)) {
                    if (!quiet && !probe) Show(Language.Text("另一个更新窗口正在运行。", "An update window is already open.", "更新画面は既に開いています。"), null, null);
                    return 0;
                }
            } catch (AbandonedMutexException) { /* prior updater terminated */ }
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            Client.DefaultRequestHeaders.UserAgent.ParseAdd("YoriDesk-Updater/" + ClientVersion);
            RedirectClient.DefaultRequestHeaders.UserAgent.ParseAdd("YoriDesk-Updater/" + ClientVersion);
            try { return Run(quiet, probe); }
            catch (OperationCanceledException) {
                if ((!quiet || downloadApproved) && !probe) Show(Language.Text("检查或下载更新超时。请确认网络能够访问 GitHub，然后重新检查更新。", "The update request timed out. Check your connection to GitHub and try again.", "更新がタイムアウトしました。GitHub への接続を確認して再試行してください。"), null, null);
                return 1;
            }
            catch (Exception ex) {
                if ((!quiet || downloadApproved) && !probe) Show(Language.Text("更新未完成。\n", "Update incomplete.\n", "更新が完了しませんでした。\n") + ex.GetBaseException().Message, null, null);
                return 1;
            }
        }
    }

    static void Show(string message, string versionPill, string badgeText) { Prompt(message, false, versionPill, badgeText, false); }
    static bool downloadApproved;

    static string ReminderFile(int build) {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                            "YoriDesk", "remind-" + build + ".txt");
    }

    static bool Deferred(int build) {
        try {
            long until;
            long now = DateTime.UtcNow.Ticks;
            return long.TryParse(File.ReadAllText(ReminderFile(build)), out until)
                && until > now && until - now <= TimeSpan.TicksPerDay;
        } catch (IOException) { return false; }
          catch (UnauthorizedAccessException) { return false; }
    }

    static void Defer(int build) {
        try {
            string path = ReminderFile(build);
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            File.WriteAllText(path, DateTime.UtcNow.AddDays(1).Ticks.ToString());
        } catch (IOException) { }
          catch (UnauthorizedAccessException) { }
    }

    static bool Confirm(string message, string versionPill, string badgeText, bool mintBadge) { return Prompt(message, true, versionPill, badgeText, mintBadge); }

    internal static bool TryParseReleaseTag(string location, out string tagName, out int buildNumber) {
        tagName = null;
        buildNumber = 0;
        if (String.IsNullOrEmpty(location)) return false;
        var match = Regex.Match(location, @"/" + Regex.Escape(Repo) + @"/releases/tag/(preview-([1-9][0-9]{0,8}))(?:[?#].*)?$", RegexOptions.IgnoreCase);
        if (!match.Success) return false;
        tagName = match.Groups[1].Value;
        return Int32.TryParse(match.Groups[2].Value, out buildNumber);
    }

    static string ResolveLatestRelease(out int next) {
        // Resolve the /releases/latest HTTP redirect directly instead of calling api.github.com
        // so shared IPs never hit GitHub's 60 req/hr unauthenticated REST API rate limit.
        string targetLocation = null;
        using (var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(30)))
        using (var request = new HttpRequestMessage(HttpMethod.Head, "https://github.com/" + Repo + "/releases/latest"))
        using (var response = RedirectClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, deadline.Token).GetAwaiter().GetResult()) {
            int status = (int)response.StatusCode;
            if (status >= 300 && status < 400 && response.Headers.Location != null) {
                targetLocation = response.Headers.Location.ToString();
            } else if (response.IsSuccessStatusCode && response.RequestMessage != null && response.RequestMessage.RequestUri != null) {
                targetLocation = response.RequestMessage.RequestUri.AbsoluteUri;
            } else {
                response.EnsureSuccessStatusCode();
            }
        }
        string tagName;
        if (!TryParseReleaseTag(targetLocation, out tagName, out next))
            throw new Exception(Language.Text("发布渠道返回了未知版本。", "Unrecognized release version.", "リリースのバージョンを確認できません。"));
        return tagName;
    }

    static string TryFetchDisplayVersion(string baseUrl) {
        try {
            using (var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(10)))
            using (var response = Client.GetAsync(baseUrl + "yori-version.txt", HttpCompletionOption.ResponseHeadersRead, deadline.Token).GetAwaiter().GetResult()) {
                if (!response.IsSuccessStatusCode) return null;
                string raw = response.Content.ReadAsStringAsync().GetAwaiter().GetResult().Trim();
                return Regex.IsMatch(raw, @"\A[0-9]+\.[0-9]+\.[0-9]+\z") ? raw : null;
            }
        } catch (Exception) {
            return null;
        }
    }

    static int Run(bool quiet, bool probe) {
        int next;
        string tagName = ResolveLatestRelease(out next);
        if (next < Build || (next == Build && !probe)) {
            if (!quiet && !probe) {
                Show(
                    Language.Text("你可以继续使用当前版本。下次有更新时，会在这里显示。", "Keep using this version. New updates will appear here.", "このバージョンを引き続きご利用いただけます。次回の更新はこちらに表示されます。"),
                    null,
                    Language.Text("已是最新", "Up to date", "最新"));
            }
            return 0;
        }
        string baseUrl = "https://github.com/" + Repo + "/releases/download/" + tagName + "/";
        if (quiet && !probe && Deferred(next)) return 0;
        if (quiet && !probe && Execute(Path.Combine(Root, "YoriDesk.exe"), "--reach-update-idle", false) != 0) return 0;
        string nextVersion = probe ? null : TryFetchDisplayVersion(baseUrl);
        string versionPill = nextVersion != null ? ("v" + ClientVersion + "  →  v" + nextVersion) : null;
        string update = nextVersion != null ? ClientVersion + " → " + nextVersion : Language.Text("有新版本可用", "An update is available", "更新があります");
        if (!probe && !Confirm(
            Language.Text("发现 Yori 远程更新：", "YoriDesk update: ", "YoriDeskの更新：") + update + Language.Text("。\n现在下载安装包并验证 Sigstore 发布签名？", ".\nDownload the installer and verify its Sigstore release signature?", "。\nインストーラーをダウンロードし、Sigstore 署名を検証しますか？"),
            versionPill,
            Language.Text("发现新版本", "Update available", "新バージョン"),
            false)) { Defer(next); return 0; }
        downloadApproved = !probe;

        string dir = Path.Combine(Path.GetTempPath(), "YoriUpdate-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        try {
            string manifest = Path.Combine(dir, "yori-update.txt");
            string bundle = Path.Combine(dir, "yori-update.sigstore.json");
            string installer = Path.Combine(dir, Asset);
            Download(baseUrl, manifest, 4096);
            Download(baseUrl, bundle, 262144);
            string identity = "https://github.com/" + Repo + "/.github/workflows/verify.yml@refs/heads/main";
            if (!SigstoreVerifier.Verify(File.ReadAllBytes(manifest), File.ReadAllText(bundle), identity,
                "https://token.actions.githubusercontent.com"))
                throw new Exception(Language.Text("发布签名校验失败，请检查网络后重试。", "Release signature verification failed. Check your connection and retry.", "リリース署名を検証できません。接続を確認して再試行してください。"));
            var match = Regex.Match(File.ReadAllText(manifest),
                @"\A" + Regex.Escape(Asset) + @"\n([0-9]+)\n([0-9]+)\n([a-f0-9]{64})\n\z");
            if (!match.Success || Int32.Parse(match.Groups[1].Value) != next)
                throw new Exception(Language.Text("签名清单与发布版本不匹配。", "The signed manifest does not match this release.", "署名された情報がリリースと一致しません。"));
            long size = Int64.Parse(match.Groups[2].Value);
            if (size <= 0 || size > 512L * 1024 * 1024) throw new Exception(Language.Text("安装包大小异常。", "Unexpected installer size.", "インストーラーのサイズが正しくありません。"));
            if (probe) Download(baseUrl, installer, size);
            else if (!DownloadWithProgress(baseUrl, installer, size, versionPill)) return 0;
            using (var stream = File.Open(installer, FileMode.Open, FileAccess.Read, FileShare.Read))
            using (var sha = SHA256.Create()) {
                string digest = BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
                if (stream.Length != size || digest != match.Groups[3].Value) throw new Exception(Language.Text("安装包校验失败。", "Installer verification failed.", "インストーラーの検証に失敗しました。"));
                if (probe) return 0;
                if (!Confirm(
                    Language.Text("安装包已验证。请保存工作并结束远程会话，再点击“立即安装”。", "Installer verified. Save your work and end remote sessions, then select Install now.", "検証が完了しました。作業を保存し、遠隔セッションを終了してから「今すぐインストール」で更新してください。"),
                    versionPill,
                    Language.Text("安装包已验证", "Installer verified", "インストーラーを検証済み"),
                    true)) { Defer(next); return 0; }
                if (Execute(Path.Combine(Root, "YoriDesk.exe"), "--reach-update-idle", false) != 0)
                    throw new Exception(Language.Text("有正在使用的远程连接，或当前无法确认连接状态。请稍后再试。", "A remote session is active or its status could not be checked. Try again later.", "使用中のセッションがあるか、状態を確認できません。後でもう一度お試しください。"));
                int result;
                try {
                    result = Execute(installer, "/passive /norestart", true);
                } catch (Win32Exception ex) {
                    if (ex.NativeErrorCode == 1223) return 0;
                    throw;
                }
                if (result == 3010) {
                    Show(Language.Text("更新完成。请重启 Windows 以完成文件替换。", "Updated. Restart Windows to finish replacing the files.", "更新しました。Windows を再起動して完了してください。"), versionPill, Language.Text("需要重启", "Restart required", "再起動が必要"));
                    return 0;
                }
                if (result != 0) throw new Exception(Language.Text("Windows 安装程序返回 ", "Windows Installer returned ", "Windows インストーラーの終了コード：") + result + Language.Text("。", ".", "。"));
            }
            Process.Start(Path.Combine(Root, "YoriDesk.exe"));
            return 0;
        } finally { try { Directory.Delete(dir, true); } catch (IOException) {} }
    }

    static int Execute(string exe, string arguments, bool elevate) {
        var info = new ProcessStartInfo(exe, arguments) { UseShellExecute = elevate, CreateNoWindow = !elevate };
        if (elevate) info.Verb = "runas";
        using (var process = Process.Start(info)) { process.WaitForExit(); return process.ExitCode; }
    }

    static string FormatMB(long bytes) {
        return (bytes / (1024.0 * 1024.0)).ToString("0.0") + " MB";
    }

    static bool DownloadWithProgress(string url, string target, long size, string versionPill) {
        Exception failure = null;
        using (var cancel = new CancellationTokenSource()) {
            var content = new StackPanel();
            var win = CreateDialog(content, Language.Text("更新清单已验证", "Manifest verified", "更新情報を検証済み"), true);
            var statusLabel = new TextBlock {
                Text = Language.Text("正在下载安装包…", "Downloading installer…", "インストーラーをダウンロード中…") +
                    (string.IsNullOrEmpty(versionPill) ? "" : ("  (" + versionPill + ")")),
                TextWrapping = TextWrapping.Wrap, FontSize = 13.5,
                FontWeight = FontWeights.SemiBold,
                Foreground = BrushHex("#1A1A2E"),
                Margin = new Thickness(0, 0, 0, 12)
            };
            content.Children.Add(statusLabel);

            const double TrackWidth = BodyWidth;
            var track = new Border {
                Height = 10,
                Width = TrackWidth,
                Background = BrushHex("#E6E8F2"),
                CornerRadius = new CornerRadius(5),
                HorizontalAlignment = HorizontalAlignment.Left,
                ClipToBounds = true
            };
            var fillBrush = new LinearGradientBrush(
                (Color)ColorConverter.ConvertFromString("#5B3FD1"),
                (Color)ColorConverter.ConvertFromString("#08B49C"),
                0);
            fillBrush.Freeze();
            var fill = new Border {
                Height = 10,
                Width = 0,
                Background = fillBrush,
                CornerRadius = new CornerRadius(5),
                HorizontalAlignment = HorizontalAlignment.Left
            };
            track.Child = fill;
            content.Children.Add(track);

            var metaGrid = new Grid { Margin = new Thickness(0, 8, 0, 16) };
            metaGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            metaGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            metaGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

            var bytesText = new TextBlock {
                Text = "0.0 MB / " + FormatMB(size),
                FontSize = 12,
                Foreground = BrushHex("#6B6D85"),
                HorizontalAlignment = HorizontalAlignment.Left
            };
            var speedText = new TextBlock {
                Text = "",
                FontSize = 12,
                Foreground = BrushHex("#6B6D85"),
                HorizontalAlignment = HorizontalAlignment.Center
            };
            var pctText = new TextBlock {
                Text = "0%",
                FontSize = 12.5,
                FontWeight = FontWeights.Bold,
                Foreground = BrushHex("#5B3FD1"),
                HorizontalAlignment = HorizontalAlignment.Right
            };
            Grid.SetColumn(bytesText, 0);
            Grid.SetColumn(speedText, 1);
            Grid.SetColumn(pctText, 2);
            metaGrid.Children.Add(bytesText);
            metaGrid.Children.Add(speedText);
            metaGrid.Children.Add(pctText);
            content.Children.Add(metaGrid);

            var cancelBtn = MakeButton(Language.Text("取消下载", "Cancel", "キャンセル"), false, "CancelButton");
            cancelBtn.HorizontalAlignment = HorizontalAlignment.Right;
            bool finished = false;
            Action triggerCancel = () => {
                if (!finished) {
                    statusLabel.Text = Language.Text("正在取消下载…", "Cancelling download…", "ダウンロードを取り消しています…");
                    cancelBtn.IsEnabled = false;
                    cancel.Cancel();
                }
            };
            cancelBtn.Click += (s, e) => triggerCancel();
            content.Children.Add(cancelBtn);

            win.Closing += (s, args) => {
                if (!finished) {
                    args.Cancel = true;
                    triggerCancel();
                }
            };

            var sw = Stopwatch.StartNew();
            win.ContentRendered += async (s, e) => {
                try {
                    await Task.Run(() => Download(url, target, size, null, cancel.Token, 45000, (done, total) => {
                        int percent = total > 0 ? (int)(done * 100 / total) : 0;
                        double secs = Math.Max(0.2, sw.Elapsed.TotalSeconds);
                        double mbps = (done / (1024.0 * 1024.0)) / secs;
                        win.Dispatcher.BeginInvoke((Action)(() => {
                            fill.Width = TrackWidth * Math.Max(0, Math.Min(100, percent)) / 100.0;
                            bytesText.Text = FormatMB(done) + " / " + FormatMB(total);
                            speedText.Text = mbps.ToString("0.1") + " MB/s";
                            pctText.Text = percent + "%";
                        }));
                    }));
                } catch (Exception ex) { failure = ex; }
                finally {
                    finished = true;
                    win.Close();
                }
            };

            win.ShowDialog();
            if (cancel.IsCancellationRequested) return false;
            if (failure != null) throw failure;
            return true;
        }
    }

    internal static void Download(string baseUrl, string path, long limit, Action<int> progress = null,
                                  CancellationToken token = default(CancellationToken), int idleMillis = 45000,
                                  Action<long, long> bytesProgress = null) {
        using (var deadline = CancellationTokenSource.CreateLinkedTokenSource(token)) {
            deadline.CancelAfter(idleMillis);
            try {
                using (var response = Client.GetAsync(baseUrl + Path.GetFileName(path),
                    HttpCompletionOption.ResponseHeadersRead, deadline.Token).GetAwaiter().GetResult()) {
                    response.EnsureSuccessStatusCode();
                    // Framework network streams can ignore a read token after headers arrive.
                    // Closing the response also wakes a blocked read on cancel or timeout.
                    using (deadline.Token.Register(response.Dispose))
                    using (var input = response.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
                    using (var output = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
                        byte[] buf = new byte[65536];
                        int previous = -1;
                        long lastReportedBytes = 0;
                        while (true) {
                            deadline.CancelAfter(idleMillis);
                            int count = input.ReadAsync(buf, 0, buf.Length, deadline.Token).GetAwaiter().GetResult();
                            deadline.Token.ThrowIfCancellationRequested();
                            if (count == 0) break;
                            if (output.Position + count > limit) throw new IOException(Language.Text("下载文件过大。", "The downloaded file is too large.", "ダウンロードしたファイルが大きすぎます。"));
                            output.Write(buf, 0, count);
                            int percent = (int)(output.Position * 100 / limit);
                            if (progress != null && percent != previous) { previous = percent; progress(percent); }
                            if (bytesProgress != null && (output.Position - lastReportedBytes >= 262144 || output.Position == limit)) {
                                lastReportedBytes = output.Position;
                                bytesProgress(output.Position, limit);
                            }
                        }
                    }
                }
            } catch (Exception) {
                if (!deadline.IsCancellationRequested) throw;
                token.ThrowIfCancellationRequested();
                throw new TimeoutException(Language.Text("更新下载长时间没有收到数据。请检查网络后重新点「检查更新」。", "The download stalled. Check your connection and try again.", "ダウンロードが停止しました。ネットワークを確認して再試行してください。"));
            }
        }
    }
}
