using System.IO;
using System.Windows;
using System.Windows.Media;

namespace YoriPhone;

public partial class PhoneWindow
{
    bool android;
    TaskCompletionSource<bool>? androidConfirm;

    void SetupAndroid()
    {
        using var component = Runtime.Android();
        Status.Text = "安卓手机  ·  USB";
        Heading.Text = "在电脑上操作安卓手机";
        Intro.Text = "一根数据线传画面和键鼠操作，无需蓝牙";
        StepOne.Text = "01    连接手机";
        StepDetail.Text = "用数据线连接一台已解锁的安卓手机，在手机的「开发者选项」中开启「USB 调试」。";
        MainAction.Content = component.Available ? "检测安卓手机" : "下载组件并检测手机";
        Notice.Text = component.Available ? "已找到本机组件，启动前会校验文件。仅连接你信任的电脑。" :
            "首次从 GitHub 下载并校验约 11 MiB 的 scrcpy 组件。仅连接你信任的电脑。";
    }

    async Task StartAndroidAsync()
    {
        using var lifetime = new CancellationTokenSource();
        session = lifetime;
        var token = lifetime.Token;
        using var runtime = Runtime.Android();
        string reason = "";
        bool preparing = true;
        MainAction.Visibility = SourceTabs.Visibility = Help.Visibility = Visibility.Collapsed;
        Stop.Content = "取消";
        Stop.Visibility = Progress.Visibility = Visibility.Visible;
        Progress.IsIndeterminate = true;
        Status.Text = "正在准备安卓投屏…";
        var progress = new Progress<Preparation>(p =>
        {
            if (!preparing || session != lifetime || token.IsCancellationRequested) return;
            Progress.IsIndeterminate = p.Percent < 0;
            if (p.Percent >= 0) Progress.Value = p.Percent;
            Status.Text = p.Percent < 0 ? p.Text : $"{p.Text}   {p.Percent}%";
        });
        try
        {
            var root = await Task.Run(() => runtime.PrepareAsync(true,token,progress),token);
            preparing = false;
            token.ThrowIfCancellationRequested();
            using var connection = new AndroidUsb(root);
            Status.Text = "正在检测安卓手机…";
            Progress.IsIndeterminate = true;
            var target = await connection.DetectAsync(text => Hint(text),token);
            token.ThrowIfCancellationRequested();
            Progress.Visibility = Help.Visibility = Visibility.Collapsed;
            Status.Text = "请核对手机";
            PeerName.Text = target.Name;
            PeerName.Visibility = MainAction.Visibility = Visibility.Visible;
            MainAction.Content = "开始投屏";
            Dot.Fill = Brushes.Turquoise;
            androidConfirm = new(TaskCreationOptions.RunContinuationsAsynchronously);
            await androidConfirm.Task.WaitAsync(token);
            androidConfirm = null;
            MainAction.Visibility = Visibility.Collapsed;
            AndroidModes.IsEnabled = Pin.IsEnabled = false;
            Status.Text = "正在打开安卓画面…";
            var watch = AndroidViewOnly.IsChecked == true;
            var width = (int)(360 * VisualTreeHelper.GetDpi(this).DpiScaleX);
            reason = await connection.RunAsync(target,watch,AndroidSound.IsChecked == true,Topmost,width,() =>
            {
                if (token.IsCancellationRequested) return;
                Stop.Content = "断开";
                Status.Text = watch ? "安卓投屏  ·  仅观看" : "安卓投屏  ·  控制中";
                Hint("关闭安卓画面即可断开。也可以在这里点「断开」。");
                // Keep a single visible phone surface while the native renderer has input focus.
                Hide();
            },token);
        }
        catch (OperationCanceledException) when (token.IsCancellationRequested) { }
        catch (InvalidDataException error) { reason = error.Message; }
        catch (Exception)
        {
            reason = preparing ? "组件准备失败。请检查网络和磁盘空间后重试。" :
                "未能连接安卓手机。请检查 USB 调试授权、数据线和驱动。";
        }
        finally
        {
            preparing = false;
            androidConfirm = null;
            lifetime.Cancel();
            Stop.IsEnabled = MainAction.IsEnabled = false;
            await Task.Run(runtime.Dispose);
            AndroidModes.IsEnabled = Pin.IsEnabled = true;
            PeerName.Visibility = Visibility.Collapsed;
            session = null;
            if (closing) Close();
            else
            {
                Reset(reason);
                if (!IsVisible) Show();
            }
        }
    }
}
