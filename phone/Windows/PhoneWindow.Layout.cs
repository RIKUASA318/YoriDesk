using System.IO;
using System.Net.NetworkInformation;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Threading;

namespace YoriPhone;

public partial class PhoneWindow
{
    readonly bool second;
    readonly DispatcherTimer hide = new() { Interval = TimeSpan.FromSeconds(2.6) };
    Preferences prefs = new();
    PhoneWindow? extra;
    bool usb, fullscreen;
    WindowState beforeFull;

    void InitLayout()
    {
        prefs = Preferences.Load(settingsFile);
        if (second)
        {
            Title = "YoriDesk  ·  另一台 iPhone  ·  仅观看";
            prefs = prefs with { Sound=false, UseKeys=false, PrepareMouse=false, Portrait=null, Landscape=null };
            foreach (var button in new[] { HomeButton, SwitchButton, SearchButton, InputButton, ExtraButton, TextButton })
                button.Visibility = Visibility.Collapsed;
            AutoMouse.IsEnabled = UseKeys.IsEnabled = Notices.IsEnabled = false;
        }
        Precision.IsChecked = prefs.Precision;
        Accel.IsChecked = prefs.Accelerate;
        Smooth.IsChecked = prefs.Smooth;
        Reverse.IsChecked = prefs.Reverse;
        ScaleX.Value = prefs.ScaleX;
        ScaleY.Value = prefs.ScaleY;
        UseKeys.IsChecked = prefs.UseKeys;
        Sound.IsChecked = prefs.Sound;
        AutoHide.IsChecked = prefs.AutoHide;
        Hotkey.SelectedIndex = prefs.Toggle - 6;
        Pin.IsChecked = Topmost = prefs.Pin;
        hide.Tick += (_,_) =>
        {
            if (Tools.IsVisible || Options.IsVisible || selecting ||
                pump == null && (Header.IsMouseOver || Footer.IsMouseOver)) return;
            hide.Stop();
            if (AutoHide.IsChecked == true && Live && !stalled)
                Header.Visibility = Footer.Visibility = Visibility.Collapsed;
        };
        smoothWheel.Tick += (_,_) =>
        {
            int steps = scroll.Take();
            if (steps == 0) smoothWheel.Stop();
            else Report(wheel:steps);
        };
    }

    void SavePrefs()
    {
        if (second) return;
        prefs = new(AutoMouse.IsChecked == true, (int)Speed.Value, Precision.IsChecked == true,
            Accel.IsChecked == true, Smooth.IsChecked == true, Reverse.IsChecked == true,
            UseKeys.IsChecked == true, AutoHide.IsChecked == true, Sound.IsChecked == true,
            Hotkey.SelectedIndex + 6, prefs.Portrait, prefs.Landscape,
            (int)ScaleX.Value, (int)ScaleY.Value, prefs.Size, Topmost);
        try { prefs.Save(settingsFile); }
        catch (Exception) { Hint("本次设置已生效，但未能保存到本机。", true); }
    }

    void SourceClick(object sender, RoutedEventArgs e)
    {
        if (second || session != null) return;
        usb = sender == Cable;
        Reset("");
    }

    void RememberLayout()
    {
        if (!streaming || screen == null || fullscreen || WindowState != WindowState.Normal) return;
        WindowBox box = new(Left,Top,Width,Height);
        if (screen.PixelWidth > screen.PixelHeight) prefs = prefs with { Landscape = box };
        else prefs = prefs with { Portrait = box };
        SavePrefs();
    }

    void FitVideo(double ratio, int? requested = null)
    {
        var area = WorkArea();
        var saved = ratio > 1 ? prefs.Landscape : prefs.Portrait;
        WindowBox current = new(Left,Top,ActualWidth,ActualHeight);
        double dx = Math.Max(0,ActualWidth-Layout.ActualWidth);
        double dy = Math.Max(0,ActualHeight-Layout.ActualHeight);
        var box = WindowBox.Fit(area, current, ratio, requested ?? prefs.Size, dx,dy);
        if (requested == null && saved is { } old && old.Intersects(area) &&
            old.Width >= MinWidth && old.Width <= area.Width && old.Height >= MinHeight && old.Height <= area.Height)
            box = old with { X = Math.Clamp(old.X,area.X,area.X+area.Width-old.Width),
                             Y = Math.Clamp(old.Y,area.Y,area.Y+area.Height-old.Height) };
        Width = box.Width; Height = box.Height;
        Left = box.X; Top = box.Y;
    }

    void SetSize(int size)
    {
        if (screen == null || !Live) return;
        Tools.Visibility = Visibility.Collapsed;
        ReleaseMouse();
        if (fullscreen) FullScreen();
        WindowState = WindowState.Normal;
        prefs = prefs with { Size = Math.Clamp(size,240,430) };
        FitVideo((double)screen.PixelWidth/screen.PixelHeight, prefs.Size);
        RememberLayout();
        ShowBars();
    }

    void FullScreen()
    {
        ReleaseMouse();
        Tools.Visibility = Visibility.Collapsed;
        if (!fullscreen)
        {
            RememberLayout();
            beforeFull = WindowState;
            WindowState = WindowState.Normal;
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.NoResize;
            WindowState = WindowState.Maximized;
        }
        else
        {
            WindowState = WindowState.Normal;
            ResizeMode = ResizeMode.CanResize;
            WindowStyle = WindowStyle.SingleBorderWindow;
            WindowState = beforeFull;
        }
        fullscreen = !fullscreen;
        Full.Content = fullscreen ? "退出全屏" : "全屏";
        ShowBars();
    }

    void ShowBars()
    {
        if (selecting) return;
        hide.Stop();
        Header.Visibility = Footer.Visibility = Visibility.Visible;
        if (Live && AutoHide.IsChecked == true) hide.Start();
    }
    void Reveal(object sender, MouseEventArgs e)
    {
        if (Live && pump == null) ShowBars();
    }
    void Zoom(object sender, MouseWheelEventArgs e)
    {
        if (Live && Keyboard.Modifiers == ModifierKeys.Control && !Options.IsVisible && !selecting)
        {
            e.Handled = true;
            SetSize(prefs.Size + 20*Math.Sign(e.Delta));
        }
    }
    void ToggleTools(object sender,RoutedEventArgs e)
    {
        ReleaseMouse();
        ShowOptions(false);
        VideoInfo.Text = $"{(usb ? "USB" : "无线")}  ·  {screen?.PixelWidth} × {screen?.PixelHeight}  ·  F11 全屏\nCtrl + 滚轮缩放，Ctrl + 0 还原";
        Tools.Visibility = Tools.IsVisible ? Visibility.Collapsed : Visibility.Visible;
        ShowBars();
    }
    void CenterScale(object sender,RoutedEventArgs e) => ScaleX.Value = ScaleY.Value = 100;
    void ExpandClick(object sender,RoutedEventArgs e) => FullScreen();
    void Preset(object sender,RoutedEventArgs e) => SetSize(int.Parse((string)((Button)sender).Tag));
    void NavigateClick(object sender,RoutedEventArgs e)
    {
        Tools.Visibility = Visibility.Collapsed;
        Navigate(int.Parse((string)((Button)sender).Tag));
    }
    void Another(object sender,RoutedEventArgs e)
    {
        if (second) return;
        Tools.Visibility = Visibility.Collapsed;
        if (extra == null)
        {
            extra = new(true);
            extra.Closed += (_,_) => extra = null;
            extra.Show();
        }
        if (extra.WindowState == WindowState.Minimized) extra.WindowState = WindowState.Normal;
        extra.Activate();
    }

    string NetworkInfo()
    {
        using var runtime = new Runtime(second);
        string component = (usb ? File.Exists(UsbFiles.Cache) : runtime.Available) ?
            "组件已就绪，使用前校验。" : "需要下载投屏组件。";
        if (usb) return component + "开始前会检查连接数量和信任状态。";
        var links = NetworkInterface.GetAllNetworkInterfaces()
            .Where(x => x.OperationalStatus == OperationalStatus.Up)
            .Select(x => x.NetworkInterfaceType).ToList();
        return component + (links.Contains(NetworkInterfaceType.Wireless80211) ?
            "Wi-Fi 已连接，请确认 iPhone 在同一局域网。" : links.Contains(NetworkInterfaceType.Ethernet) ?
            "以太网已连接，请确认手机和电脑可互访。" : "未检测到可用的 Wi-Fi 或以太网。");
    }
}
