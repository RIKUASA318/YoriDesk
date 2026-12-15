using System.IO;
using System.Reflection;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using YoriPhone;

// Smoke test compiled WPF resources and the actual video view without
// downloading components, broadcasting or connecting to a physical phone.
static class Program
{
    const BindingFlags Private = BindingFlags.NonPublic | BindingFlags.Instance;
    static void Check(bool value,string message)
    {
        if (!value) throw new Exception(message);
        Console.WriteLine(message);
    }

    // Only render this synthetic UI. Do not capture the Windows desktop.
    static void Snapshot(Window window, string name)
    {
        if (Environment.GetEnvironmentVariable("YORI_REVIEW_UI") != "1") return;
        window.UpdateLayout();
        var content = (FrameworkElement)window.Content;
        var image = new RenderTargetBitmap((int)Math.Ceiling(content.ActualWidth),
            (int)Math.Ceiling(content.ActualHeight),96,96,PixelFormats.Pbgra32);
        image.Render(content);
        var png = new PngBitmapEncoder();
        png.Frames.Add(BitmapFrame.Create(image));
        Directory.CreateDirectory("ui-review");
        using var file = File.Create(Path.Combine("ui-review",name+".png"));
        png.Save(file);
    }

    [STAThread]
    static void Main()
    {
        var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        var temp = Directory.CreateTempSubdirectory("Phone-UI-");
        var window = (PhoneWindow)Activator.CreateInstance(typeof(PhoneWindow),Private,null,new object[]{false,temp.FullName},null)!;
        var type = window.GetType();
        object? Call(string name,params object[] args) => type.GetMethod(name,Private)!.Invoke(window,args);
        T Get<T>(string name) where T:FrameworkElement => (T)window.FindName(name);
        void Click(string name)
        {
            Get<Button>(name).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            window.UpdateLayout();
        }
        using var session = new CancellationTokenSource();
        void Frame(int w,int h)
        {
            var bytes = new byte[w*h*4];
            Array.Fill(bytes,(byte)130);
            var frame = Activator.CreateInstance(type.Assembly.GetType("YoriPhone.VideoFrame")!,
                w,h,bytes,Environment.TickCount64)!;
            Call("Draw",frame);
            window.UpdateLayout();
        }
        try
        {
            window.Show();
            window.UpdateLayout();
            Snapshot(window,"01-wireless");
            Check(Get<CheckBox>("PrepareOnStart").IsChecked == true && Get<CheckBox>("Glide").IsChecked == true &&
                Get<StackPanel>("QualityOptions").Visibility == Visibility.Visible, "wireless mouse and quality defaults");
            // These UI checks never publish Bluetooth services on the runner.
            Get<CheckBox>("PrepareOnStart").SetCurrentValue(ToggleButton.IsCheckedProperty,false);
            window.UpdateLayout();
            Check(Get<CheckBox>("AutoMouse").IsChecked == false, "view only selection reaches preferences");
            Click("Cable");
            Check(Get<StackPanel>("QualityOptions").Visibility == Visibility.Collapsed, "wireless quality hidden on USB");
            Snapshot(window,"02-usb");
            Check(Get<TextBlock>("Intro").Text.Contains("USB"),"USB instructions");
            Click("AndroidTab");
            Snapshot(window,"02-android");
            Check(Get<TextBlock>("Heading").Text.Contains("安卓") && !Get<Button>("OptionsButton").IsVisible &&
                Get<CheckBox>("AndroidViewOnly").IsVisible && Get<Button>("MainAction").Content.ToString()!.Contains("检测"),
                "Android USB access and mode controls");
            Click("Wireless");
            Check(Get<Button>("OptionsButton").IsVisible && !Get<CheckBox>("AndroidViewOnly").IsVisible,
                "restore iPhone options after Android");
            Check(!Get<TextBlock>("Intro").Text.Contains("USB"),"Wi-Fi instructions");
            type.GetField("session",Private)!.SetValue(window,session);
            Frame(360,780);
            Check(Get<Border>("Surface").IsVisible && Get<Button>("ToolsButton").IsVisible,"portrait video");
            Snapshot(window,"03-portrait");
            Check(RenderOptions.GetBitmapScalingMode(Get<Image>("Video"))==BitmapScalingMode.HighQuality,
                "high quality downscaling");
            var mouse = type.GetField("mouse",Private)!;
            // A dormant provider is sufficient to render waiting/only-view states.
            // No radio is opened, and no paired device is queried.
            mouse.SetValue(window,Activator.CreateInstance(mouse.FieldType,new object[]{false}));
            Call("ShowPairing",false);
            Snapshot(window,"03-pair");
            window.UpdateLayout();
            Check(Get<TextBlock>("PeerName").Text.Contains(Environment.MachineName) &&
                Get<TextBlock>("Help").Text.Contains("辅助触控") && !Get<Button>("MainAction").IsEnabled,
                "show the computer name and iPhone pairing instructions");
            Call("SetSize",240);
            window.UpdateLayout();
            Call("ShowPairing",true);
            Snapshot(window,"03-pair-small");
            Check(Get<Button>("WatchOnly").IsVisible && Get<Button>("MainAction").ActualWidth>=70,
                "pairing actions fit the compact window");
            Check(Get<Button>("MainAction").IsEnabled && Get<Button>("MainAction").Content.ToString()!.Contains("重试"),
                "retry stays available without stopping the video");
            Call("WatchOnlyClick",window,new RoutedEventArgs());
            Check(Get<Button>("MainAction").Content.ToString()=="连接鼠标" && Get<Border>("Surface").IsVisible,
                "stop mouse without stopping the video");
            Call("SetSize",300);
            Click("ToolsButton");
            Snapshot(window,"04-tools");
            Check(Get<Border>("Tools").IsVisible && Get<Button>("Record").ActualWidth > 0,"tool menu");
            Call("SetSize",240);
            window.UpdateLayout();
            Check(!Get<Border>("Tools").IsVisible && window.Width<350,"mini view");
            Snapshot(window,"05-mini");
            Check(Get<TextBlock>("Status").Text=="仅观看" && Get<TextBlock>("Status").ActualWidth >= 36,"compact status fits");
            Click("OptionsButton");
            Snapshot(window,"05-mini-settings");
            var settings = Get<ScrollViewer>("OptionsScroll");
            var bar = (ScrollBar)settings.Template.FindName("PART_VerticalScrollBar",settings);
            var track = (Track)bar.Template.FindName("PART_Track",bar);
            var grip = (Border)track.Thumb.Template.FindName("Grip",track.Thumb);
            Check(bar.IsVisible && bar.ActualWidth >= 12 && grip.ActualWidth == 4 &&
                track.DecreaseRepeatButton.Command == ScrollBar.PageUpCommand &&
                track.IncreaseRepeatButton.Command == ScrollBar.PageDownCommand,
                "compact vertical track keeps the thumb and page commands");
            var keys = Get<ListBox>("Hotkey");
            keys.SelectedIndex = 4;
            keys.UnselectAll();
            Check(keys.SelectedIndex == 4,"shortcut always has a selection");
            keys.SelectedIndex = 2;
            keys.BringIntoView();
            window.UpdateLayout();
            Check(keys.ActualWidth >= 140 && keys.SelectedIndex == 2,"five visible shortcut choices");
            Snapshot(window,"05-mini-shortcut");
            settings.ScrollToBottom();
            window.UpdateLayout();
            Check(settings.VerticalOffset > 0 && bar.Value > 0,"settings scroll to final controls");
            Snapshot(window,"05-mini-pointer");
            Click("OptionsButton");
            Click("ToolsButton");
            Snapshot(window,"06-mini-tools");
            Check(!Get<Border>("Footer").IsEnabled,"tool overlay prevents click-through");
            Click("ToolsButton");
            Call("SelectText",window,new RoutedEventArgs());
            Check(Get<Canvas>("Selection").IsVisible,"selection appears");
            Frame(780,360);
            Check(!Get<Canvas>("Selection").IsVisible && window.Width>window.Height,"rotation and crop cancellation");
            Snapshot(window,"07-landscape");
            Click("ToolsButton");
            Snapshot(window,"08-landscape-tools");
            var menu = Get<ScrollViewer>("ToolScroll");
            Check(menu.ScrollableHeight < 1,"landscape presets and actions fit without scrolling");
            Click("ToolsButton");
            Call("FullScreen");
            Check(window.WindowStyle==WindowStyle.None,"full screen");
            Frame(360,780);
            Call("FullScreen");
            window.UpdateLayout();
            Check(window.WindowStyle!=WindowStyle.None && window.Width < window.Height,"restore portrait after fullscreen rotation");
            var recording = type.GetField("recording",Private)!;
            var clip = Path.Combine(temp.FullName,"interrupted.avi");
            recording.SetValue(window,Activator.CreateInstance(recording.FieldType,clip,360,780,Environment.TickCount64));
            Frame(360,780);
            type.GetField("lastFrame",Private)!.SetValue(window,Environment.TickCount64-9000);
            Call("Poll",window,EventArgs.Empty);
            Check(recording.GetValue(window)==null && new FileInfo(clip).Length>256 &&
                !Get<Button>("MainAction").IsEnabled && Get<TextBlock>("Status").Text=="画面暂停",
                "stalled video finalizes recording and suspends input");
            Frame(360,780);
            Call("Poll",window,EventArgs.Empty);
            Check(Get<Button>("MainAction").IsEnabled && Get<Border>("Footer").IsEnabled,"resume video");
            Call("Another",window,new RoutedEventArgs());
            var other = (PhoneWindow)type.GetField("extra",Private)!.GetValue(window)!;
            Check(!((CheckBox)other.FindName("UseKeys")).IsEnabled &&
                !((CheckBox)other.FindName("AutoMouse")).IsEnabled,"second display has no input");
            Snapshot(other,"09-viewer");
            other.Close();
            var dialog = (Window)Activator.CreateInstance(typeof(TextDialog),Private,null,new object[]{"你好 YoriDesk",false},null)!;
            dialog.Show();
            dialog.UpdateLayout();
            typeof(TextDialog).GetMethod("MakeCode",Private)!.Invoke(dialog,new object[]{dialog,new RoutedEventArgs()});
            Check(((Image)dialog.FindName("Code")).Source!=null,"offline Unicode QR code");
            Snapshot(dialog,"10-text");
            ((Button)dialog.FindName("QrButton")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            Check(((Image)dialog.FindName("Code")).Source==null &&
                ((TextBox)dialog.FindName("Editor")).Text=="你好 YoriDesk","QR returns to original text");
            Snapshot(dialog,"11-editor");
            var editor = (TextBox)dialog.FindName("Editor");
            editor.Text = string.Join("\n",Enumerable.Repeat("一行文字",30));
            editor.ScrollToEnd();
            dialog.UpdateLayout();
            Check(editor.LineCount >= 30 && editor.ExtentHeight > editor.ViewportHeight,
                "multiline text can scroll in the editor");
            Snapshot(dialog,"12-editor-scroll");
            dialog.Close();
        }
        finally
        {
            session.Cancel();
            type.GetField("session",Private)!.SetValue(window,null);
            window.Close();
            app.Shutdown();
            temp.Delete(true);
        }
    }
}
