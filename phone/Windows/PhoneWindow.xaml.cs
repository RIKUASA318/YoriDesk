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
    readonly string settingsFile;
    readonly DispatcherTimer poll = new() { Interval = TimeSpan.FromMilliseconds(450) };
    WriteableBitmap? screen;
    CancellationTokenSource? session;
    bool streaming, closing;
    long lastFrame, deadline;
    bool Live => streaming && session is { IsCancellationRequested: false };
    bool HasRecentVideo => Live && Environment.TickCount64 - lastFrame < 8000;

    public PhoneWindow() : this(false) { }

    internal PhoneWindow(bool second, string? storage = null)
    {
        settingsFile = Path.Combine(storage ?? Runtime.Storage, "preferences.json");
        InitializeComponent();
        this.second = second;
        InitLayout();
        Speed.Value = prefs.Speed;
        AutoMouse.IsChecked = prefs.PrepareMouse;
        Height = Math.Min(Height, SystemParameters.WorkArea.Height - 28);
        PcName.Text = "蓝牙设备名  ·  " + Environment.MachineName;
        poll.Tick += Poll;
        StateChanged += (_, _) =>
        {
            ReleaseMouse();
            if (fitPending && !fullscreen && WindowState == WindowState.Normal)
                Dispatcher.InvokeAsync(RestoreVideoLayout, DispatcherPriority.Loaded);
        };
        SizeChanged += (_, _) => ReleaseMouse();
        LocationChanged += (_, _) => ReleaseMouse();
        Reset("");
    }

    void Reset(string reason)
    {
        stalled = fitPending = false;
        Status.ToolTip = null;
        Status.FontSize = 13;
        MainAction.ClearValue(FontSizeProperty);
        MainAction.ClearValue(System.Windows.Controls.Control.PaddingProperty);
        using var runtime = new Runtime();
        var available = usb ? File.Exists(UsbFiles.Cache) : runtime.Available;
        Header.Visibility = Footer.Visibility = Visibility.Visible;
        ToolsButton.Visibility = Tools.Visibility = Visibility.Collapsed;
        SourceTabs.Visibility = second ? Visibility.Collapsed : Visibility.Visible;
        Sound.IsEnabled = true;
        QualityOptions.Visibility = usb || second || android ? Visibility.Collapsed : Visibility.Visible;
        WatchOnly.Visibility = Visibility.Collapsed;
        AndroidSteps.Visibility = android ? Visibility.Visible : Visibility.Collapsed;
        MouseSteps.Visibility = android || second ? Visibility.Collapsed : Visibility.Visible;
        OptionsButton.Visibility = android ? Visibility.Collapsed : Visibility.Visible;
        AndroidTab.Background = android ? Brushes.SlateBlue : Brushes.Transparent;
        Wireless.Background = usb || android ? Brushes.Transparent : Brushes.SlateBlue;
        Cable.Background = usb ? Brushes.SlateBlue : Brushes.Transparent;
        StepOne.Text = usb ? "01    连接数据线" : "01    无线投屏";
        StepDetail.Text = usb ? "连接一台已解锁的 iPhone，确认信任这台电脑。需要 Apple 移动设备支持和兼容的 USB 采集驱动。不会自动安装驱动。" :
            "两台设备接入同一可信局域网。在 iPhone 控制中心轻点「屏幕镜像」，选择窗口显示的名称。";
        Status.Text = "附近的 iPhone";
        Heading.Text = "在电脑上操作 iPhone";
        Intro.Text = "同一 Wi-Fi 传画面，蓝牙传鼠标操作";
        Steps.Visibility = Visibility.Visible;
        PairCard.Visibility = Progress.Visibility = Visibility.Collapsed;
        Notice.Text = available ? "已找到本机组件，每次启动前会校验文件。" :
            "首次从 GitHub 下载约 71 MB 的 Mirract UxPlay 组件。iPhone 无需安装 App。";
        if (usb)
        {
            Intro.Text = "USB 实验性投屏，操作仍需蓝牙";
            if (!available) Notice.Text = "首次从 GitHub 下载约 304 MiB 的 Mirract 组件，仅提取投屏所需的库。";
        }
        if (second)
        {
            Heading.Text = "另一台 iPhone";
            Intro.Text = "此窗口只投屏，不发送键鼠操作";
            MouseSteps.Visibility = Visibility.Collapsed;
        }
        Stop.Visibility = Surface.Visibility = Visibility.Collapsed;
        Setup.Visibility = MainAction.Visibility = Visibility.Visible;
        MainAction.Content = available ? "开始投屏" : "下载组件并开始投屏";
        if (android) SetupAndroid();
        Stop.IsEnabled = MainAction.IsEnabled = true;
        Dot.Fill = Brushes.MediumPurple;
        Setup.ScrollToHome();
        if (reason.Length == 0) Help.Visibility = Visibility.Collapsed;
        else Hint(reason, true);
    }

    void Hint(string text, bool warning = false)
    {
        if (Live && Help.Text != text) ShowBars();
        Help.Visibility = Visibility.Visible;
        Help.Foreground = warning ? Brushes.PeachPuff : (Brush)FindResource("Accent");
        Help.Text = text;
    }

    async void MainClick(object sender, RoutedEventArgs e)
    {
        if (android)
        {
            if (session == null) await StartAndroidAsync();
            else androidConfirm?.TrySetResult(true);
            return;
        }
        if (session == null) { await StartAsync(); return; }
        if (second) return;
        if (!HasRecentVideo) return;
        if (pump != null) { ReleaseMouse(); return; }
        if (mouse == null) { await PairAsync(); return; }
        if (selected == null) { RestartClick(sender, e); return; }
        CapturePhone(confirmTarget:true);
    }

    async Task StartAsync()
    {
        using var lifetime = new CancellationTokenSource();
        session = lifetime;
        var token = lifetime.Token;
        bool sound = Sound.IsChecked == true;
        SourceTabs.Visibility = Visibility.Collapsed;
        Sound.IsEnabled = false;
        var receiver = new Receiver(sound, second, ReduceResolution.IsChecked == true) {
            SoundFailed = () => Dispatcher.InvokeAsync(() => {
                if (session == lifetime && !token.IsCancellationRequested)
                    Hint("声音播放中断，画面仍可使用。请检查音频输出设备。",true);
            })
        };
        var runtime = new Runtime(second);
        var frames = new LatestFrame();
        bool download = usb ? !File.Exists(UsbFiles.Cache) : !runtime.Available;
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
            if (usb)
            {
                await Task.Run(() => new UsbReceiver().RunAsync(download, sound, progress,
                    name => Dispatcher.Invoke(() => !token.IsCancellationRequested &&
                        MessageBox.Show(this, $"允许通过 USB 显示「{name}」的屏幕？请确认是你连接的手机。", "确认 iPhone",
                            MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No) == MessageBoxResult.Yes),
                    frame => Dispatcher.Invoke(() => { if (!token.IsCancellationRequested) Draw(frame); },
                        DispatcherPriority.Background), token), token);
                return;
            }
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
        catch (InvalidDataException ex) { reason = ex.Message; }
        catch (Exception) when (token.IsCancellationRequested) { }
        catch (Exception) when (streaming) { reason = "投屏已断开，鼠标已释放。点「开始投屏」可重新连接。"; }
        catch (Exception ex) when (component == null && ex is HttpRequestException or OperationCanceledException)
        {
            reason = "下载未完成。请重试，或查看官网的反控指南。";
        }
        catch (Exception) when (component == null)
        {
            reason = usb ? "USB 投屏未启动，请检查数据线、信任状态和驱动。也可以改用无线投屏。" : "组件准备失败，请检查磁盘空间和缓存目录的写入权限。";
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
            RememberLayout();
            StopRecording();
            EndSelection();
            if (fullscreen) FullScreen();
            streaming = false;
            hide.Stop();
            MinWidth = 330;
            MinHeight = 400;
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
                if (WindowState == WindowState.Normal)
                {
                    double center = Left + Width / 2;
                    Width = 398;
                    var area = WorkArea();
                    Height = Math.Min(720, area.Height - 28);
                    Left = Math.Clamp(center - Width / 2, area.X, Math.Max(area.X, area.X + area.Width - Width));
                    Top = Math.Max(area.Y, Math.Min(Top, area.Y + area.Height - Height));
                }
            }
        }
    }

    void Draw(VideoFrame frame)
    {
        if (screen?.PixelWidth != frame.Width || screen.PixelHeight != frame.Height)
        {
            ReleaseMouse();
            RememberLayout();
            StopRecording();
            EndSelection();
            MinWidth = 252;
            MinHeight = 210;
            screen = new(frame.Width, frame.Height, 96, 96, PixelFormats.Bgr32, null);
            Video.Source = screen;
            fitPending = fullscreen || WindowState != WindowState.Normal;
            if (!fitPending) FitVideo((double)frame.Width / frame.Height);
            UpdateLiveLayout();
        }
        lastFrame = frame.Received;
        screen.WritePixels(new Int32Rect(0, 0, frame.Width, frame.Height), frame.Pixels, frame.Width * 4, 0);
        CaptureFrame();
        if (streaming) return;
        streaming = true;
        poll.Start();
        ShowBars();
        Progress.Visibility = Visibility.Collapsed;
        ToolsButton.Visibility = Visibility.Visible;
        Stop.Content = "停止";
        ShowOptions(false);
        Setup.Visibility = Visibility.Collapsed;
        Surface.Visibility = MainAction.Visibility = Visibility.Visible;
        Display("正在投屏  ·  仅观看", "连接鼠标", "点「连接鼠标」，再用 iPhone 的辅助触控搜索电脑。", true);
        if (second)
        {
            MainAction.Visibility = Visibility.Collapsed;
            Hint("此窗口仅观看。键鼠始终留在第一台手机。");
        }
        else if (AutoMouse.IsChecked == true) _ = PairAsync();
    }

    [StructLayout(LayoutKind.Sequential)] struct Bounds { public int Left,Top,Right,Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct MonitorInfo { public int Size; public Bounds Monitor,Work; public int Flags; }
    [DllImport("user32.dll")] static extern nint MonitorFromWindow(nint hwnd, int flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(nint monitor, ref MonitorInfo info);

    WindowBox WorkArea()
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
        return new(area.X,area.Y,area.Width,area.Height);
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
            Tools.Visibility = Visibility.Collapsed;
            RestartMouse.Visibility = Live && !second ? Visibility.Visible : Visibility.Collapsed;
            ForgetMouse.Visibility = !second && prefs.LastPhone != null ? Visibility.Visible : Visibility.Collapsed;
            _ = CheckRadioAsync();
        }
        else if (Options.Visibility == Visibility.Visible)
        {
            SavePrefs();
            ShowBars();
        }
        OptionsButton.Content = show ? "返回" : "设置";
        Options.Visibility = show ? Visibility.Visible : Visibility.Collapsed;
    }
    async void CheckClick(object sender, RoutedEventArgs e) => await CheckRadioAsync();
    async Task CheckRadioAsync()
    {
        if (!CheckButton.IsEnabled) return;
        CheckButton.IsEnabled = false;
        OpenRadio.Visibility = Visibility.Collapsed;
        NetworkState.Visibility = Visibility.Collapsed;
        RadioState.Text = "正在检测蓝牙外设模式…";
        try
        {
            NetworkState.Text = await Task.Run(NetworkInfo);
            NetworkState.Visibility = Visibility.Visible;
            await PhoneMouse.CheckAsync().WaitAsync(TimeSpan.FromSeconds(6));
            RadioState.Text = selected is { } target && mouse != null ?
                "蓝牙鼠标已配对并订阅。" + (mouse.KeyboardReady(target) ? "键盘已订阅。" : "键盘未订阅。") :
                "蓝牙支持外设模式。" + (mouse == null ? "尚未连接鼠标。" : "等待配对和订阅。");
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
        extra?.Close();
        if (session == null) { hide.Stop(); ShowOptions(false); SavePrefs(); return; }
        e.Cancel = true;
        closing = true;
        CancelSession();
    }
    void DeactivatedHandler(object? sender, EventArgs e)
    {
        ReleaseMouse();
        EndSelection();
    }
}
