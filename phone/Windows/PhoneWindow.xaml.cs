using System.ComponentModel;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace YoriPhone;

public partial class PhoneWindow : Window
{
    static readonly string settingsFile = Path.Combine(Runtime.Storage, "preferences.json");
    readonly DispatcherTimer poll = new() { Interval = TimeSpan.FromMilliseconds(450) };
    WriteableBitmap? screen;
    CancellationTokenSource? session;
    bool streaming, closing;
    long lastFrame, deadline;
    bool Live => streaming && session is { IsCancellationRequested: false };
    bool HasRecentVideo => Live && Environment.TickCount64 - lastFrame < 8000;

    public PhoneWindow()
    {
        InitializeComponent();
        var prefs = Preferences.Load(settingsFile);
        Speed.Value = prefs.Speed;
        AutoMouse.IsChecked = prefs.PrepareMouse;
        Height = Math.Min(Height, SystemParameters.WorkArea.Height - 28);
        PcName.Text = Environment.MachineName;
        poll.Tick += Poll;
        StateChanged += (_, _) => ReleaseMouse();
        SizeChanged += (_, _) => ReleaseMouse();
        LocationChanged += (_, _) => ReleaseMouse();
        Reset("");
    }

    void Reset(string reason)
    {
        stalled = false;
        using var runtime = new Runtime();
        var available = runtime.Available;
        Status.Text = "附近的 iPhone";
        Heading.Text = "在电脑上操作 iPhone";
        Intro.Text = "同一 Wi-Fi 传画面，蓝牙传鼠标操作";
        Steps.Visibility = Visibility.Visible;
        PairCard.Visibility = Progress.Visibility = Visibility.Collapsed;
        Notice.Text = available ? "已找到本机组件，每次启动前会校验文件。" :
            "首次从 GitHub 下载约 71 MB 的 Mirract UxPlay 组件。iPhone 无需安装 App。";
        Stop.Visibility = Surface.Visibility = Visibility.Collapsed;
        Setup.Visibility = MainAction.Visibility = Visibility.Visible;
        MainAction.Content = available ? "开始投屏" : "下载组件并开始投屏";
        Stop.IsEnabled = MainAction.IsEnabled = true;
        Dot.Fill = Brushes.MediumPurple;
        Setup.ScrollToHome();
        if (reason.Length == 0) Help.Visibility = Visibility.Collapsed;
        else Hint(reason, true);
    }

    void Hint(string text, bool warning = false)
    {
        Help.Visibility = Visibility.Visible;
        Help.Foreground = warning ? Brushes.PeachPuff : (Brush)FindResource("Accent");
        Help.Text = text;
    }

    async void MainClick(object sender, RoutedEventArgs e)
    {
        if (session == null) { await StartAsync(); return; }
        if (!HasRecentVideo) return;
        if (pump != null) { ReleaseMouse(); return; }
        if (mouse == null) { await PairAsync(); return; }
        CapturePhone();
    }

    async Task StartAsync()
    {
        using var lifetime = new CancellationTokenSource();
        session = lifetime;
        var token = lifetime.Token;
        var receiver = new Receiver();
        var runtime = new Runtime();
        var frames = new LatestFrame();
        bool download = !runtime.Available;
        string reason = "";
        string? component = null;
        deadline = 0;
        Help.Visibility = MainAction.Visibility = Visibility.Collapsed;
        Stop.Content = "取消";
        Stop.Visibility = Progress.Visibility = Visibility.Visible;
        Progress.IsIndeterminate = true;
        Status.Text = "正在准备投屏…";
        var progress = new Progress<Preparation>(p =>
        {
            if (session != lifetime || token.IsCancellationRequested || component != null) return;
            Progress.IsIndeterminate = p.Percent < 0;
            if (p.Percent >= 0) Progress.Value = p.Percent;
            Status.Text = p.Percent < 0 ? p.Text : $"{p.Text}   {p.Percent}%";
        });
        try
        {
            component = await Task.Run(() => runtime.PrepareAsync(download, token, progress), token);
            token.ThrowIfCancellationRequested();
            await Task.Run(() => receiver.RunAsync(component, () => Dispatcher.Invoke(() =>
            {
                if (token.IsCancellationRequested) return;
                Status.Text = "等待 iPhone 连接";
                Heading.Text = "打开「屏幕镜像」";
                Intro.Text = "从 iPhone 右上角下滑打开控制中心";
                Steps.Visibility = Progress.Visibility = Visibility.Collapsed;
                PairCard.Visibility = Visibility.Visible;
                ReceiverName.Text = receiver.Name;
                Code.Text = receiver.Code;
                Notice.Text = "在自己的 iPhone 上输入投屏码。找不到设备时，请检查两台设备是否能在局域网内互访，或查看 Windows 专用网络防火墙提示。";
                deadline = Environment.TickCount64 + 180000;
                Countdown.Text = "等待连接  3:00";
                poll.Start();
                Setup.ScrollToHome();
                if (Setup.ViewportHeight < 400) Code.BringIntoView();
            }), frame =>
            {
                if (!frames.Publish(frame)) return;
                Dispatcher.InvokeAsync(() =>
                {
                    if (session != lifetime || token.IsCancellationRequested) return;
                    try { frames.Present(Draw); }
                    catch (Exception) { reason = "画面显示失败，请重新连接。"; CancelSession(); }
                }, DispatcherPriority.Background);
            }, token), token);
            if (!token.IsCancellationRequested)
                reason = streaming ? "投屏已断开，鼠标已释放。" : "未收到画面，请重新连接。";
        }
        catch (Exception) when (token.IsCancellationRequested) { }
        catch (Exception) when (streaming) { reason = "投屏已断开，鼠标已释放。点「开始投屏」可重新连接。"; }
        catch (InvalidDataException ex) { reason = ex.Message; }
        catch (Exception ex) when (component == null && ex is HttpRequestException or OperationCanceledException)
        {
            reason = "下载未完成。请重试，或按使用说明将原始组件 ZIP 放在程序旁边。";
        }
        catch (Exception) when (component == null)
        {
            reason = "组件准备失败，请检查磁盘空间和缓存目录的写入权限。";
        }
        catch (Exception)
        {
            reason = deadline > 0 && Environment.TickCount64 >= deadline - 500 ?
                "等待投屏超时。请检查同一 Wi-Fi 和专用网络权限后重试。" :
                "未收到画面。请退出其他投屏接收程序，检查 Windows 专用网络防火墙。";
        }
        finally
        {
            lifetime.Cancel();
            streaming = false;
            poll.Stop();
            ReleaseMouse();
            ForgetTarget();
            if (mouse != null) await Task.WhenAny(draining, Task.Delay(1250));
            mouse?.Dispose();
            mouse = null;
            recovery.Reset();
            recovering = false;
            Video.Source = screen = null;
            Code.Text = "";
            ShowOptions(false);
            Stop.IsEnabled = MainAction.IsEnabled = false;
            await Task.Run(runtime.Dispose);
            session = null;
            if (closing) Close();
            else
            {
                Reset(reason);
                if (WindowState == WindowState.Normal && Width > 600)
                {
                    double center = Left + Width / 2;
                    Width = 398;
                    Left = center - Width / 2;
                }
            }
        }
    }

    void Draw(VideoFrame frame)
    {
        if (screen?.PixelWidth != frame.Width || screen.PixelHeight != frame.Height)
        {
            ReleaseMouse();
            screen = new(frame.Width, frame.Height, 96, 96, PixelFormats.Bgr32, null);
            Video.Source = screen;
            if (WindowState == WindowState.Normal) FitVideo((double)frame.Width / frame.Height);
        }
        lastFrame = frame.Received;
        screen.WritePixels(new Int32Rect(0, 0, frame.Width, frame.Height), frame.Pixels, frame.Width * 4, 0);
        if (streaming) return;
        streaming = true;
        Stop.Content = "停止";
        ShowOptions(false);
        Setup.Visibility = Visibility.Collapsed;
        Surface.Visibility = MainAction.Visibility = Visibility.Visible;
        Display("正在投屏  ·  仅观看", "连接鼠标", "开启 iPhone 辅助触控，然后点「连接鼠标」。", true);
        if (AutoMouse.IsChecked == true) _ = PairAsync();
    }

    [StructLayout(LayoutKind.Sequential)] struct Bounds { public int Left,Top,Right,Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct MonitorInfo { public int Size; public Bounds Monitor,Work; public int Flags; }
    [DllImport("user32.dll")] static extern nint MonitorFromWindow(nint hwnd, int flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(nint monitor, ref MonitorInfo info);

    void FitVideo(double ratio)
    {
        var info = new MonitorInfo { Size = Marshal.SizeOf<MonitorInfo>() };
        var area = SystemParameters.WorkArea;
        if (GetMonitorInfo(MonitorFromWindow(new WindowInteropHelper(this).Handle, 2), ref info))
        {
            var dpi = VisualTreeHelper.GetDpi(this);
            var b = info.Work;
            area = new Rect(b.Left / dpi.DpiScaleX, b.Top / dpi.DpiScaleY,
                (b.Right - b.Left) / dpi.DpiScaleX, (b.Bottom - b.Top) / dpi.DpiScaleY);
        }
        // Keep the preview on its current monitor even when it rotates.
        double centerX = Left + ActualWidth / 2, centerY = Top + ActualHeight / 2;
        double h = Math.Min(660, Math.Min(area.Height - 222, (area.Width - 48) / ratio));
        Width = Math.Max(MinWidth, h * ratio + 18);
        Height = Math.Max(MinHeight, h + 198);
        if (double.IsFinite(centerX) && double.IsFinite(centerY))
        {
            Left = Math.Max(area.Left, Math.Min(centerX - Width / 2, area.Right - Width));
            Top = Math.Max(area.Top, Math.Min(centerY - Height / 2, area.Bottom - Height));
        }
    }

    void SpeedChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
    {
        if (SpeedLabel != null) SpeedLabel.Text = $"{e.NewValue / 100:0.0}×";
    }
    void ToggleOptions(object sender, RoutedEventArgs e) => ShowOptions(!Options.IsVisible);
    void ShowOptions(bool show)
    {
        if (show)
        {
            ReleaseMouse();
            RestartMouse.Visibility = Live ? Visibility.Visible : Visibility.Collapsed;
            _ = CheckRadioAsync();
        }
        else if (Options.Visibility == Visibility.Visible)
        {
            try { new Preferences(AutoMouse.IsChecked == true, (int)Speed.Value).Save(settingsFile); }
            catch (Exception) { Hint("本次设置已生效，但未能保存到本机。", true); }
        }
        OptionsButton.Content = show ? "返回" : "鼠标设置";
        Options.Visibility = show ? Visibility.Visible : Visibility.Collapsed;
    }
    async void CheckClick(object sender, RoutedEventArgs e) => await CheckRadioAsync();
    async Task CheckRadioAsync()
    {
        if (!CheckButton.IsEnabled) return;
        CheckButton.IsEnabled = false;
        OpenRadio.Visibility = Visibility.Collapsed;
        RadioState.Text = "正在检测蓝牙外设模式…";
        try
        {
            await PhoneMouse.CheckAsync().WaitAsync(TimeSpan.FromSeconds(6));
            RadioState.Text = "驱动支持低功耗蓝牙外设模式。首次连接请在 iPhone 辅助触控中选择这台电脑。";
        }
        catch (Exception ex)
        {
            RadioState.Text = ex is InvalidOperationException or NotSupportedException ?
                ex.Message : "暂时无法读取蓝牙状态，请检查蓝牙驱动和系统权限。";
            OpenRadio.Visibility = Visibility.Visible;
        }
        finally { CheckButton.IsEnabled = true; }
    }

    void OpenBluetooth(object sender, RoutedEventArgs e)
    {
        try
        {
            using var settings = System.Diagnostics.Process.Start(
                new System.Diagnostics.ProcessStartInfo("ms-settings:bluetooth") { UseShellExecute = true });
        }
        catch (Exception) { RadioState.Text = "请从 Windows「设置」中打开「蓝牙和设备」。"; }
    }

    void CancelSession()
    {
        ReleaseMouse();
        Stop.IsEnabled = MainAction.IsEnabled = false;
        session?.Cancel();
    }
    void StopClick(object sender, RoutedEventArgs e) => CancelSession();
    void PinWindow(object sender, RoutedEventArgs e) => Topmost = Pin.IsChecked == true;
    void ClosingHandler(object? sender, CancelEventArgs e)
    {
        if (session == null) { ShowOptions(false); return; }
        e.Cancel = true;
        closing = true;
        CancelSession();
    }
    void KeyDownHandler(object sender, KeyEventArgs e)
    {
        if (e.Key != Key.Escape) return;
        if (Options.IsVisible) ShowOptions(false);
        else ReleaseMouse();
        e.Handled = true;
    }
    void DeactivatedHandler(object? sender, EventArgs e) => ReleaseMouse();
}
