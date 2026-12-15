using System.IO;
using System.Reflection;
using System.Windows;
using System.Windows.Controls;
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
            Click("Cable");
            Check(Get<TextBlock>("Intro").Text.Contains("USB"),"USB instructions");
            Click("Wireless");
            Check(!Get<TextBlock>("Intro").Text.Contains("USB"),"Wi-Fi instructions");
            type.GetField("session",Private)!.SetValue(window,session);
            Frame(360,780);
            Check(Get<Border>("Surface").IsVisible && Get<Button>("ToolsButton").IsVisible,"portrait video");
            Click("ToolsButton");
            Check(Get<Border>("Tools").IsVisible && Get<Button>("Record").ActualWidth > 0,"tool menu");
            Call("SetSize",240);
            window.UpdateLayout();
            Check(!Get<Border>("Tools").IsVisible && window.Width<350,"mini view");
            Call("SelectText",window,new RoutedEventArgs());
            Check(Get<Canvas>("Selection").IsVisible,"selection appears");
            Frame(780,360);
            Check(!Get<Canvas>("Selection").IsVisible && window.Width>window.Height,"rotation and crop cancellation");
            Call("FullScreen");
            Check(window.WindowStyle==WindowStyle.None,"full screen");
            Call("FullScreen");
            Check(window.WindowStyle!=WindowStyle.None,"leave full screen");
            Call("Another",window,new RoutedEventArgs());
            var other = (PhoneWindow)type.GetField("extra",Private)!.GetValue(window)!;
            Check(!((CheckBox)other.FindName("UseKeys")).IsEnabled &&
                !((CheckBox)other.FindName("AutoMouse")).IsEnabled,"second display has no input");
            other.Close();
            var dialog = (Window)Activator.CreateInstance(typeof(TextDialog),Private,null,new object[]{"你好 YoriDesk",false},null)!;
            dialog.Show();
            dialog.UpdateLayout();
            typeof(TextDialog).GetMethod("MakeCode",Private)!.Invoke(dialog,new object[]{dialog,new RoutedEventArgs()});
            Check(((Image)dialog.FindName("Code")).Source!=null,"offline Unicode QR code");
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
