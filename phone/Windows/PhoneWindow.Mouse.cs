using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using Windows.Devices.Bluetooth;

namespace YoriPhone;

public partial class PhoneWindow
{
    readonly Recovery recovery = new();
    PhoneMouse? mouse;
    BluetoothLEDevice? peer;
    LinkSnapshot? selected, confirmed;
    readonly ScrollFilter scroll = new();
    readonly System.Windows.Threading.DispatcherTimer smoothWheel = new() { Interval = TimeSpan.FromMilliseconds(22) };
    PhoneMouse? preparing, checking;
    bool recovering, pressed, stalled;
    MousePump? pump;
    PointerMotion motion = new(100);
    Task draining = Task.CompletedTask;
    NativePoint? restore;

    void Display(string status, string action, string hint, bool enabled, bool warning = false)
    {
        Dot.Fill = warning ? Brushes.SandyBrown : Brushes.Turquoise;
        liveStatus = status;
        UpdateLiveLayout();
        MainAction.Content = action;
        MainAction.IsEnabled = enabled;
        Hint(hint, warning);
    }

    async void RestartClick(object sender, RoutedEventArgs e)
    {
        ShowOptions(false);
        if (!Live) return;
        ForgetTarget();
        mouse?.Dispose();
        mouse = null;
        recovering = false;
        recovery.Reset();
        await PairAsync();
    }

    async Task PairAsync(bool retry = false)
    {
        if (second || mouse != null || !Live) return;
        if (!retry) recovery.Reset();
        recovering = false;
        var link = new PhoneMouse(UseKeys.IsChecked == true);
        mouse = preparing = link;
        Display("正在投屏", "正在准备鼠标…", "正在检查电脑蓝牙及外设模式。", false);
        try
        {
            await link.StartAsync().WaitAsync(TimeSpan.FromSeconds(15));
            if (!Live || mouse != link) return;
            preparing = null;
            Poll(null, EventArgs.Empty);
        }
        catch (Exception ex)
        {
            link.Dispose();
            if (link != mouse || !Live) return;
            mouse = null;
            recovering = retry && !recovery.Exhausted && ex is not NotSupportedException;
            var hint = ex is InvalidOperationException or NotSupportedException ?
                ex.Message : "蓝牙服务不可用。请检查蓝牙开关和驱动，或稍后再试。";
            Display("正在投屏  ·  仅观看", "重试连接", hint, true, true);
        }
        finally { if (preparing == link) preparing = null; }
    }

    void ForgetTarget()
    {
        ReleaseMouse();
        if (confirmed != null || Notices.IsChecked == true) ForgetNotices();
        selected = confirmed = null;
        PeerName.Text = "";
        PeerName.Visibility = Visibility.Collapsed;
        peer?.Dispose();
        peer = null;
    }

    void Poll(object? sender, EventArgs e)
    {
        if (!streaming)
        {
            long left = Math.Max(0, (deadline - Environment.TickCount64 + 999) / 1000);
            Countdown.Text = $"等待连接  {left / 60}:{left % 60:00}";
            return;
        }
        if (!Live) return;
        if (!HasRecentVideo)
        {
            if (stalled) return;
            stalled = true;
            ForgetTarget();
            EndSelection();
            bool wasRecording = recording != null;
            StopRecording();
            var message = usb ? "请检查 USB 连接。" : "请检查 iPhone 上的屏幕镜像。";
            if (wasRecording) message += Help.Text;
            Display("画面暂停", "等待画面恢复", message, false, true);
            return;
        }
        if (stalled && mouse == null)
            Display("正在投屏  ·  仅观看", "连接鼠标",
                second ? "画面已恢复，此窗口仅观看。" : "画面已恢复，可以连接鼠标。", !second);
        stalled = false;
        var link = mouse;
        if (link == null)
        {
            if (recovering && recovery.Due(Environment.TickCount64)) _ = PairAsync(true);
            return;
        }
        if (preparing == link) return;
        try
        {
            var snapshot = link.Snapshot();
            if (snapshot == selected && peer?.ConnectionStatus == BluetoothConnectionStatus.Connected &&
                peer.DeviceInformation.Pairing.IsPaired)
            {
                if (pump == null) MainAction.IsEnabled = draining.IsCompleted;
                return;
            }
            ForgetTarget();
            switch (snapshot.State)
            {
                case LinkState.Multiple:
                    Display("检测到多台设备", "已暂停控制", "请断开其他蓝牙鼠标连接，只保留正在投屏的手机。", false, true);
                    break;
                case LinkState.Paused:
                    Display("手机暂停了鼠标", "等待手机恢复", "请检查手机的辅助触控。也可在「设置」中重新连接。", false, true);
                    break;
                case LinkState.Offline:
                    Offline(link);
                    break;
                case LinkState.Waiting:
                    Display("等待蓝牙连接", "等待手机配对",
                        $"在 iPhone 辅助触控的「设备 → 蓝牙设备」中选择 {Environment.MachineName}，核对配对提示。", false);
                    break;
                case LinkState.Connected:
                    if (checking != link)
                    {
                        if (MainAction.IsEnabled) Display("确认蓝牙连接", "正在检查…", "正在核对已配对的手机。", false);
                        _ = VerifyAsync(link, snapshot);
                    }
                    break;
            }
        }
        catch (Exception) { Offline(link); }
    }

    void Offline(PhoneMouse link)
    {
        if (link != mouse) return;
        ForgetTarget();
        mouse = null;
        link.Dispose();
        recovering = !recovery.Exhausted;
        Display("蓝牙连接中断", "立即重试", recovering ?
            "画面仍在投屏，正在尝试恢复蓝牙鼠标。" : "请检查 Windows 蓝牙开关，然后重试。", true, true);
    }

    async Task VerifyAsync(PhoneMouse link, LinkSnapshot target)
    {
        checking = link;
        BluetoothLEDevice? device = null;
        try
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            device = await BluetoothLEDevice.FromIdAsync(target.Id!).AsTask(timeout.Token);
            if (mouse != link || !HasRecentVideo || link.Snapshot() != target) return;
            if (device == null || device.ConnectionStatus != BluetoothConnectionStatus.Connected ||
                !device.DeviceInformation.Pairing.IsPaired)
            {
                Display("等待系统确认", "等待配对", "请在 iPhone 和 Windows 上确认配对，并检查辅助触控。", false);
                return;
            }
            var name = string.IsNullOrWhiteSpace(device.Name) ? "已配对的设备" : device.Name;
            selected = target;
            peer = device;
            device = null;
            recovery.Reset();
            PeerName.Text = $"蓝牙设备  ·  {name}";
            PeerName.Visibility = Visibility.Visible;
            Display("蓝牙鼠标就绪", "控制鼠标", "请确认蓝牙设备就是正在投屏的手机。", draining.IsCompleted);
        }
        catch (Exception)
        {
            if (mouse == link && HasRecentVideo)
                Display("正在投屏  ·  仅观看", "等待蓝牙确认", "请检查 Windows 蓝牙配对通知。可在「设置」中重新连接。", false, true);
        }
        finally
        {
            device?.Dispose();
            if (checking == link) checking = null;
        }
    }

    // Input stays local to this foreground window. Never capture the keyboard.
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out NativePoint p);
    [StructLayout(LayoutKind.Sequential)] struct NativePoint { public int X, Y; }

    void CapturePhone(bool confirmTarget = false)
    {
        var link = mouse;
        if (second || link == null || (!confirmTarget && selected != confirmed) || !IsActive || Options.IsVisible || !draining.IsCompleted ||
            !HasRecentVideo || selected is not { } target) return;
        try
        {
            if (target != link.Snapshot() || peer?.ConnectionStatus != BluetoothConnectionStatus.Connected ||
                !peer.DeviceInformation.Pairing.IsPaired) { ForgetTarget(); return; }
            Tools.Visibility = Visibility.Collapsed;
            if (!Surface.Focus() || !GetCursorPos(out var point) || !Surface.CaptureMouse())
            {
                Hint("未能接管鼠标，请激活投屏窗口后重试。",true);
                return;
            }
            confirmed = target;
            PeerName.Visibility = Visibility.Collapsed;
            restore = point;
            pressed = false;
            motion = new((int)Speed.Value, Precision.IsChecked == true, Accel.IsChecked == true,
                Reverse.IsChecked == true, (int)ScaleX.Value, (int)ScaleY.Value);
            pump = new(report => link.SendAsync(target, report), () =>
            {
                if (mouse == link && selected == target)
                {
                    ForgetTarget();
                    Display("蓝牙输入中断", "等待重新连接", "鼠标已释放。正在重新检查蓝牙连接。", false, true);
                }
            });
            pump.Prime();
            StartKeyboard(link, target);
            Surface.Cursor = Cursors.None;
            Display(keyboard == null ? "鼠标控制" : "键鼠控制", "释放  ·  Esc", "左键点按或拖动，滚轮滑动。按 Esc 或点右键退出。", true);
            Center();
        }
        catch (Exception) { ReleaseMouse(); Hint("无法接管鼠标，请检查电脑蓝牙。", true); }
    }

    void ReleaseMouse()
    {
        var current = pump;
        if (current == null) return;
        pump = null;
        smoothWheel.Stop();
        scroll.Reset();
        held.Clear();
        draining = Task.WhenAll(current.Stop(), keyboard?.Stop() ?? Task.CompletedTask);
        keyboard = null;
        typing = false;
        pressed = false;
        Surface.Cursor = Cursors.Arrow;
        Surface.ReleaseMouseCapture();
        if (IsActive && WindowState != WindowState.Minimized && restore is { } p) SetCursorPos(p.X, p.Y);
        restore = null;
        Display("正在投屏  ·  仅观看", "控制鼠标", "鼠标已交还电脑。点「控制鼠标」继续。", draining.IsCompleted);
    }

    void InputFocusLost(object sender, KeyboardFocusChangedEventArgs e) => ReleaseMouse();
    void CaptureLost(object sender, MouseEventArgs e) => ReleaseMouse();
    (int x, int y) Center(NativePoint? current = null)
    {
        var pos = Surface.PointToScreen(new Point(Surface.ActualWidth / 2, Surface.ActualHeight / 2));
        int x = (int)Math.Round(pos.X), y = (int)Math.Round(pos.Y);
        if ((current?.X != x || current?.Y != y) && !SetCursorPos(x, y)) ReleaseMouse();
        return (x, y);
    }
    void MovePointer(object sender, MouseEventArgs e)
    {
        if (pump == null) return;
        if (!IsActive || !GetCursorPos(out var p)) { ReleaseMouse(); return; }
        var (x,y) = Center(p);
        if (typing) return;
        var (dx,dy) = motion.Move(p.X - x, p.Y - y);
        if ((dx | dy) != 0) Report(dx,dy);
    }
    void Press(object sender, MouseButtonEventArgs e)
    {
        if (Tools.IsVisible)
        {
            Tools.Visibility = Visibility.Collapsed;
            ShowBars();
            e.Handled = true;
            return;
        }
        if (pump == null) return;
        if (e.ChangedButton == MouseButton.Right) { e.Handled = true; ReleaseMouse(); return; }
        if (typing) { e.Handled = true; return; }
        if (e.ChangedButton == MouseButton.Left) { pressed = true; Report(); }
    }
    void Lift(object sender, MouseButtonEventArgs e)
    {
        if (pump != null && !typing && e.ChangedButton == MouseButton.Left) { pressed = false; Report(); }
    }
    void Wheel(object sender, MouseWheelEventArgs e)
    {
        if (pump == null) return;
        if (typing) { e.Handled = true; return; }
        int steps = motion.Wheel(e.Delta);
        if (steps != 0 && Smooth.IsChecked == true)
        {
            scroll.Add(steps);
            smoothWheel.Start();
        }
        else if (steps != 0) Report(wheel: steps);
        e.Handled = true;
    }

    void Report(int dx = 0, int dy = 0, int wheel = 0)
    {
        if (pump == null) return;
        if (!IsActive || !Surface.IsMouseCaptured || !HasRecentVideo ||
            !pump.Add(pressed, dx, dy, wheel)) ReleaseMouse();
    }
}
