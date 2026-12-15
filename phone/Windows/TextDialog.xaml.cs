using System.IO;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media.Imaging;
using QRCoder;

namespace YoriPhone;

public partial class TextDialog : Window
{
    internal string Value => Editor.Text;

    internal TextDialog(string? recognized, bool canType)
    {
        InitializeComponent();
        Editor.Text = recognized ?? "";
        if (recognized != null) Title = "识别结果";
        Description.Text = recognized != null ? "在本机识别的文字，请核对后复制。" :
            "在这里输入或粘贴文字。二维码由本机生成，请用自己的 iPhone 扫描，避免向他人展示敏感内容。";
        TypeButton.IsEnabled = canType;
        Note.Text = canType ? "请先在手机上选中输入框并切到英文键盘。键盘输入仅发送单行英文、数字和符号，Esc 可停止。" :
            "如需直接输入，请在设置中启用蓝牙键盘，连接并确认手机后再试。";
        Loaded += (_,_) => Editor.Focus();
    }

    void CopyText(object sender,RoutedEventArgs e)
    {
        if (Value.Length == 0) { Note.Text = "请先输入或粘贴文字。"; Editor.Focus(); return; }
        try { Clipboard.SetText(Value); Note.Text = "已复制到 Windows 剪贴板。"; }
        catch (Exception) { Note.Text = "剪贴板暂时不可用。"; }
    }
    void TypeText(object sender,RoutedEventArgs e)
    {
        if (Value.Length is 0 or > 256 || Value.Any(c => KeyboardReport.Printable(c) == null))
        {
            Note.Text = "键盘输入支持 1 到 256 个可打印英文字符。中文和多行文字请使用二维码。";
            return;
        }
        DialogResult = true;
    }

    void MakeCode(object sender,RoutedEventArgs e)
    {
        if (Code.IsVisible) { Edit(); return; }
        if (Value.Length == 0) { Note.Text = "请先输入或粘贴文字。"; Editor.Focus(); return; }
        try
        {
            if (System.Text.Encoding.UTF8.GetByteCount(Value) > 1200)
            { Note.Text = "文字过长，请分段生成二维码。"; return; }
            using var data = QRCodeGenerator.GenerateQrCode(Value,QRCodeGenerator.ECCLevel.M,forceUtf8:true,eciMode:QRCodeGenerator.EciMode.Utf8);
            using var qr = new PngByteQRCode(data);
            var bytes = qr.GetGraphic(6);
            using var stream = new MemoryStream(bytes);
            var image = new BitmapImage();
            image.BeginInit();
            image.CacheOption = BitmapCacheOption.OnLoad;
            image.StreamSource = stream;
            image.EndInit();
            Code.Source = image;
            Editor.Visibility = Visibility.Collapsed;
            Code.Visibility = Visibility.Visible;
            QrButton.Content = "返回文字";
            Note.Text = "用 iPhone 相机扫码。点二维码返回文字。";
        }
        catch (Exception) { Note.Text = "生成失败，请缩短文字后重试。"; }
    }
    void GoBack(object sender,MouseButtonEventArgs e) => Edit();
    void Edit()
    {
        Code.Visibility = Visibility.Collapsed;
        Code.Source = null;
        QrButton.Content = "二维码";
        Editor.Visibility = Visibility.Visible;
        Editor.Focus();
        Note.Text = "二维码仅在本机生成，关闭后清除。";
    }
}

public partial class PhoneWindow
{
    void Transfer(object sender,RoutedEventArgs e)
    {
        Tools.Visibility = Visibility.Collapsed;
        ReleaseMouse();
        ShowText(null);
    }

    async void ShowText(string? recognized)
    {
        var original = session;
        var target = confirmed;
        try
        {
            bool canType = !second && UseKeys.IsChecked == true && target is { } current &&
                mouse?.KeyboardReady(current) == true;
            var dialog = new TextDialog(recognized,canType) { Owner = this };
            if (dialog.ShowDialog() != true || !canType || !Live || session != original ||
                confirmed != target || !IsActive) return;
            CapturePhone();
            var writer = keyboard;
            if (writer == null) { ReleaseMouse(); Hint("请检查键盘连接。",true); return; }
            typing = true;
            Hint("正在输入文字，按 Esc 或点右键停止。");
            foreach (char c in dialog.Value)
            {
                if (!CanSend || keyboard != writer || session != original || confirmed != target ||
                    !writer.Tap(KeyboardReport.Printable(c)!)) break;
                await writer.Flush();
                await Task.Delay(35);
            }
            if (keyboard == writer) ReleaseMouse();
        }
        catch (Exception) { ReleaseMouse(); Hint("文字传递已中断，请检查手机和键盘状态。",true); }
    }
}
