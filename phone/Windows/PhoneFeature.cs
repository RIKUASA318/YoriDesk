using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Threading;

namespace YoriPhone;

// Loaded on the first local click. Flutter keeps the main message loop.
// A single STA serves all sessions, with no WPF Application or second app.
public static class PhoneFeature
{
    static readonly Lazy<Task<Dispatcher>> ui = new(StartDispatcher);
    static PhoneWindow? window;

    static Task<Dispatcher> StartDispatcher()
    {
        var ready = new TaskCompletionSource<Dispatcher>(TaskCreationOptions.RunContinuationsAsynchronously);
        var thread = new Thread(() =>
        {
            try
            {
                Application.ResourceAssembly ??= typeof(PhoneFeature).Assembly;
                ready.SetResult(Dispatcher.CurrentDispatcher);
                Dispatcher.Run();
            }
            catch (Exception ex)
            {
                ready.TrySetException(ex);
                Console.Error.WriteLine(ex);
            }
        }) { IsBackground = true, Name = "YoriDesk iPhone" };
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        return ready.Task;
    }

    [DllImport("user32.dll")]
    static extern nint GetForegroundWindow();

    [DllImport("user32.dll")]
    static extern uint GetWindowThreadProcessId(nint window, out uint pid);

    // The host calls on a worker isolate so Flutter can still pump owner messages.
    [UnmanagedCallersOnly]
    public static nint Open()
    {
        try
        {
            var dispatcher = ui.Value.WaitAsync(TimeSpan.FromSeconds(15)).GetAwaiter().GetResult();
            return dispatcher.Invoke(Show, DispatcherPriority.Normal, CancellationToken.None,
                                     TimeSpan.FromSeconds(15));
        }
        catch (Exception ex)
        {
            // Exceptions must never cross the unmanaged boundary into Flutter.
            Console.Error.WriteLine(ex);
            return 0;
        }
    }

    static nint Show()
    {
        if (window == null)
        {
            var next = new PhoneWindow();
            var owner = GetForegroundWindow();
            if (owner != 0 && GetWindowThreadProcessId(owner, out uint pid) != 0 &&
                pid == Environment.ProcessId)
            {
                new WindowInteropHelper(next).Owner = owner;
                next.WindowStartupLocation = WindowStartupLocation.CenterOwner;
                next.ShowInTaskbar = false;
            }
            next.Closed += (_, _) => window = null;
            next.Show();
            window = next;
        }
        if (!window.IsVisible) window.Show();
        if (window.WindowState == WindowState.Minimized) window.WindowState = WindowState.Normal;
        window.Activate();
        return new WindowInteropHelper(window).Handle;
    }
}
