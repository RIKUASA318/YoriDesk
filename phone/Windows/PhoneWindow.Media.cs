using BitmapFrame = System.Windows.Media.Imaging.BitmapFrame;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media.Imaging;
using Microsoft.Win32;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Security.Cryptography;

namespace YoriPhone;

public partial class PhoneWindow
{
    Recording? recording;
    bool encoding, selecting;
    Point start;
    BitmapSource? still;

    string? SaveLocation(string ext,string description)
    {
        var dialog = new SaveFileDialog {
            FileName = $"iPhone-{DateTime.Now:yyyyMMdd-HHmmss}.{ext}",
            Filter = $"{description}|*.{ext}", AddExtension = true, DefaultExt = "." + ext,
            InitialDirectory = Environment.GetFolderPath(ext == "png" ?
                Environment.SpecialFolder.MyPictures : Environment.SpecialFolder.MyVideos),
            OverwritePrompt = false
        };
        if (dialog.ShowDialog(this) != true) return null;
        if (File.Exists(dialog.FileName))
        {
            Hint("文件已存在，请换一个名称。",true);
            return null;
        }
        return dialog.FileName;
    }

    void Shot(object sender,RoutedEventArgs e)
    {
        Tools.Visibility = Visibility.Collapsed;
        if (screen == null || !HasRecentVideo) return;
        try
        {
            var png = new PngBitmapEncoder();
            png.Frames.Add(BitmapFrame.Create(screen.Clone()));
            string? name = SaveLocation("png","手机截图");
            if (name == null) return;
            using (var file = File.Open(name,FileMode.CreateNew,FileAccess.Write)) png.Save(file);
            Hint("截图已保存。");
        }
        catch (Exception) { Hint("截图保存失败，请检查文件权限和剩余空间。",true); }
    }

    void RecordClick(object sender,RoutedEventArgs e)
    {
        Tools.Visibility = Visibility.Collapsed;
        if (recording != null) { StopRecording(); return; }
        if (!HasRecentVideo) return;
        var original = session;
        try
        {
            string? name = SaveLocation("avi","录制画面（无声 AVI）");
            if (name == null || original != session || screen == null || !HasRecentVideo) return;
            recording = new(name,screen.PixelWidth,screen.PixelHeight,Environment.TickCount64);
            RecordFlag.Visibility = Visibility.Visible;
            Record.Content = "停止录制";
            Hint("正在录制无声视频，旋转屏幕或断开时自动保存。");
            CaptureFrame();
        }
        catch (Exception) { Hint("录制未开始，请检查文件权限和剩余空间。",true); }
    }

    // Bound work to one immutable snapshot. The writer stays on the UI
    // dispatcher so rotation, an in-flight encode and close cannot race.
    async void CaptureFrame()
    {
        var file = recording;
        long now = Environment.TickCount64;
        if (file == null || screen == null || encoding || !file.Due(now)) return;
        encoding = true;
        try
        {
            var image = screen.Clone();
            image.Freeze();
            byte[] Encode()
            {
                var encoder = new JpegBitmapEncoder { QualityLevel=83 };
                encoder.Frames.Add(BitmapFrame.Create(image));
                using var result = new MemoryStream();
                encoder.Save(result);
                return result.ToArray();
            }
            var jpeg = file.Empty ? Encode() : await Task.Run(Encode);
            if (recording != file) return;
            file.Write(jpeg, now);
            if (file.Full) StopRecording();
        }
        catch (Exception)
        {
            if (recording == file)
            {
                StopRecording();
                Hint("录制中断，请检查磁盘空间和文件。",true);
            }
        }
        finally { encoding = false; }
    }

    void StopRecording()
    {
        if (recording == null) return;
        var file = recording;
        recording = null;
        RecordFlag.Visibility = Visibility.Collapsed;
        Record.Content = "录屏";
        try { file.Dispose(); Hint("已结束录制，视频已保存。"); }
        catch (Exception) { Hint("录制未能完整保存，请检查磁盘空间。",true); }
    }

    void SelectText(object sender,RoutedEventArgs e)
    {
        Tools.Visibility = Visibility.Collapsed;
        if (screen == null || !HasRecentVideo) return;
        ReleaseMouse();
        still = screen.Clone();
        still.Freeze();
        Video.Source = still;
        selecting = true;
        Header.Visibility = Footer.Visibility = Visibility.Collapsed;
        Selection.Visibility = Visibility.Visible;
        Region.Visibility = Visibility.Collapsed;
    }

    void EndSelection()
    {
        if (!selecting) return;
        selecting = false;
        still = null;
        Selection.ReleaseMouseCapture();
        Selection.Visibility = Visibility.Collapsed;
        Video.Source = screen;
        ShowBars();
    }

    void BeginRect(object sender,MouseButtonEventArgs e)
    {
        if (!Selection.CaptureMouse()) return;
        start = e.GetPosition(Selection);
        Region.Visibility = Visibility.Visible;
        DragRect(sender,e);
    }
    void DragRect(object sender, MouseEventArgs e)
    {
        if (!Selection.IsMouseCaptured) return;
        Rect box = new(start,e.GetPosition(Selection));
        Canvas.SetLeft(Region,box.X); Canvas.SetTop(Region,box.Y);
        Region.Width = box.Width; Region.Height = box.Height;
    }
    async void ReadRect(object sender, MouseButtonEventArgs e)
    {
        if (!Selection.IsMouseCaptured || still == null) return;
        var original = session;
        var frozen = still;
        Rect box = new(start,e.GetPosition(Selection));
        var bounds = Video.TransformToVisual(Selection).TransformBounds(new Rect(Video.RenderSize));
        EndSelection();
        try
        {
            box.Intersect(bounds);
            if (box.IsEmpty || box.Width < 4 || box.Height < 4) { Hint("请在手机画面内框选文字。",true); return; }
            int x = (int)((box.X-bounds.X)*frozen.PixelWidth/bounds.Width);
            int y = (int)((box.Y-bounds.Y)*frozen.PixelHeight/bounds.Height);
            int w = Math.Min(frozen.PixelWidth-x,(int)(box.Width*frozen.PixelWidth/bounds.Width));
            int h = Math.Min(frozen.PixelHeight-y,(int)(box.Height*frozen.PixelHeight/bounds.Height));
            var engine = OcrEngine.TryCreateFromUserProfileLanguages();
            if (engine == null) { Hint("请先安装对应的 Windows 语言识别包。",true); return; }
            var pixels = new byte[w*h*4];
            frozen.CopyPixels(new Int32Rect(x,y,w,h),pixels,w*4,0);
            using var bitmap = SoftwareBitmap.CreateCopyFromBuffer(CryptographicBuffer.CreateFromByteArray(pixels),
                BitmapPixelFormat.Bgra8,w,h,BitmapAlphaMode.Ignore);
            var result = await engine.RecognizeAsync(bitmap);
            if (!Live || session != original || !IsActive) return;
            if (string.IsNullOrWhiteSpace(result.Text)) { Hint("没有识别到文字，试试扩大选区或安装对应的语言包。",true); return; }
            ReleaseMouse();
            ShowText(result.Text);
        }
        catch (Exception) { Hint("无法识别该区域，请检查 Windows OCR 语言包。",true); }
    }
}
