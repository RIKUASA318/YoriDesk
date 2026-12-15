using System;
using System.Diagnostics;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Drawing = System.Drawing;

internal static partial class ReachUpdate {
    static SolidColorBrush BrushHex(string hex) {
        var c = (Color)ColorConverter.ConvertFromString(hex);
        var b = new SolidColorBrush(c);
        b.Freeze();
        return b;
    }

    static ImageSource LoadAppIcon() {
        try {
            string exePath = Process.GetCurrentProcess().MainModule.FileName;
            using (var ico = Drawing.Icon.ExtractAssociatedIcon(exePath)) {
                if (ico == null) return null;
                var src = Imaging.CreateBitmapSourceFromHIcon(
                    ico.Handle, Int32Rect.Empty, BitmapSizeOptions.FromEmptyOptions());
                src.Freeze();
                return src;
            }
        } catch { return null; }
    }

    static ControlTemplate RoundedButtonTemplate(Brush bg, Brush hoverBg, Brush borderBrush, double radius) {
        var template = new ControlTemplate(typeof(Button));
        var border = new FrameworkElementFactory(typeof(Border));
        border.Name = "bd";
        border.SetValue(Border.BackgroundProperty, bg);
        border.SetValue(Border.BorderBrushProperty, borderBrush);
        border.SetValue(Border.BorderThicknessProperty, new Thickness(1));
        border.SetValue(Border.CornerRadiusProperty, new CornerRadius(radius));
        border.SetValue(Border.PaddingProperty, new TemplateBindingExtension(Control.PaddingProperty));
        var presenter = new FrameworkElementFactory(typeof(ContentPresenter));
        presenter.SetValue(FrameworkElement.HorizontalAlignmentProperty, HorizontalAlignment.Center);
        presenter.SetValue(FrameworkElement.VerticalAlignmentProperty, VerticalAlignment.Center);
        border.AppendChild(presenter);
        template.VisualTree = border;

        var hover = new Trigger { Property = UIElement.IsMouseOverProperty, Value = true };
        hover.Setters.Add(new Setter(Border.BackgroundProperty, hoverBg, "bd"));
        template.Triggers.Add(hover);

        // A focus ring must not change the content inset when tabbing.
        var focus = new Trigger { Property = UIElement.IsKeyboardFocusedProperty, Value = true };
        focus.Setters.Add(new Setter(Border.BorderBrushProperty, BrushHex("#957FF0"), "bd"));
        focus.Setters.Add(new Setter(Border.BorderThicknessProperty, new Thickness(1), "bd"));
        template.Triggers.Add(focus);

        var pressed = new Trigger { Property = Button.IsPressedProperty, Value = true };
        pressed.Setters.Add(new Setter(UIElement.OpacityProperty, 0.8, "bd"));
        template.Triggers.Add(pressed);

        var disabled = new Trigger { Property = UIElement.IsEnabledProperty, Value = false };
        disabled.Setters.Add(new Setter(UIElement.OpacityProperty, 0.5, "bd"));
        template.Triggers.Add(disabled);
        return template;
    }

    static Button MakeButton(string text, bool primary, string automationId) {
        var btn = new Button {
            Content = text,
            FontFamily = new FontFamily("Microsoft YaHei UI, Segoe UI"),
            FontSize = 13.5,
            FontWeight = primary ? FontWeights.SemiBold : FontWeights.Medium,
            Foreground = primary ? Brushes.White : BrushHex("#2D2B42"),
            Padding = new Thickness(18, 8, 18, 8),
            MinWidth = 92, MinHeight = 38,
            Cursor = System.Windows.Input.Cursors.Hand,
            Template = primary
                ? RoundedButtonTemplate(BrushHex("#5B3FD1"), BrushHex("#4A30B8"), Brushes.Transparent, 9)
                : RoundedButtonTemplate(BrushHex("#F2F3FA"), BrushHex("#E6E8F4"), BrushHex("#DCDFEA"), 9)
        };
        if (!string.IsNullOrEmpty(automationId)) AutomationProperties.SetAutomationId(btn, automationId);
        return btn;
    }


    // Prompts and downloads share the same keyboard-accessible chrome.
    const double BodyWidth = 376;
    static Window CreateDialog(StackPanel content, string status, bool verified) {
        var icon = LoadAppIcon();
        var win = new Window {
            Title = Title, Icon = icon, WindowStyle = WindowStyle.None,
            AllowsTransparency = true, Background = Brushes.Transparent,
            ResizeMode = ResizeMode.NoResize, SizeToContent = SizeToContent.WidthAndHeight,
            WindowStartupLocation = WindowStartupLocation.CenterScreen,
            UseLayoutRounding = true, SnapsToDevicePixels = true,
            FontFamily = new FontFamily("Microsoft YaHei UI, Segoe UI"),
            Foreground = BrushHex("#191829")
        };
        var frame = new Border {
            Background = Brushes.White, BorderBrush = BrushHex("#D6D3E7"),
            BorderThickness = new Thickness(1), CornerRadius = new CornerRadius(16),
            Padding = new Thickness(20, 16, 20, 18), Margin = new Thickness(7),
            Effect = new System.Windows.Media.Effects.DropShadowEffect {
                Color = Color.FromRgb(29, 24, 70), ShadowDepth = 1, BlurRadius = 7, Opacity = 0.20
            }
        };
        var root = new StackPanel { Width = BodyWidth };
        var header = new DockPanel { Background = Brushes.Transparent };
        header.MouseLeftButtonDown += (s, e) => {
            if (e.LeftButton == System.Windows.Input.MouseButtonState.Pressed) win.DragMove();
        };
        var close = new Button {
            Width = 30, Height = 30, Padding = new Thickness(0),
            Content = new System.Windows.Shapes.Path {
                Data = Geometry.Parse("M1,1 L11,11 M11,1 L1,11"),
                Stroke = BrushHex("#5C5874"), StrokeThickness = 1.6,
                StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round
            },
            Foreground = BrushHex("#686482"), Cursor = System.Windows.Input.Cursors.Hand,
            ToolTip = Language.Text("关闭", "Close", "閉じる"),
            Template = RoundedButtonTemplate(BrushHex("#F6F5FC"), BrushHex("#EBE8FC"), Brushes.Transparent, 9)
        };
        AutomationProperties.SetName(close, close.ToolTip.ToString());
        AutomationProperties.SetAutomationId(close, "CloseButton");
        close.Click += (s, e) => win.Close();
        DockPanel.SetDock(close, Dock.Right);
        header.Children.Add(close);
        if (icon != null) header.Children.Add(new Border {
            Background = BrushHex("#F1EEFF"), CornerRadius = new CornerRadius(13),
            Width = 44, Height = 44, Margin = new Thickness(0, 0, 12, 0),
            Child = new Image { Source = icon, Width = 27, Height = 27 }
        });
        var heading = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        heading.Children.Add(new TextBlock {
            Text = Language.Text("在线更新", "Software update", "オンライン更新"),
            FontSize = 18, FontWeight = FontWeights.Bold
        });
        heading.Children.Add(new TextBlock {
            Text = "YoriDesk  ·  v" + ClientVersion, FontSize = 12, Foreground = BrushHex("#76718D")
        });
        header.Children.Add(heading);
        root.Children.Add(new Border {
            Child = header, BorderBrush = BrushHex("#EAE8F5"),
            BorderThickness = new Thickness(0, 0, 0, 1),
            Padding = new Thickness(0, 0, 0, 14), Margin = new Thickness(0, 0, 0, 14)
        });
        if (!string.IsNullOrEmpty(status)) {
            var title = new TextBlock {
                Text = status, FontSize = 15, FontWeight = FontWeights.SemiBold,
                TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 0, 0, 6),
                Foreground = BrushHex(verified ? "#087C70" : "#563AC9")
            };
            root.Children.Add(title);
        }
        root.Children.Add(content);
        frame.Child = root;
        win.Content = frame;
        return win;
    }
    static bool Prompt(string message, bool confirm, string versionPill, string badgeText, bool mintBadge) {
        bool accepted = false;
        var content = new StackPanel();
        var win = CreateDialog(content, badgeText, mintBadge);
        if (!string.IsNullOrEmpty(versionPill)) {
            var verCard = new Border {
                Background = BrushHex("#F7F6FE"),
                BorderBrush = BrushHex("#E4E6F0"),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(11),
                Padding = new Thickness(14, 10, 14, 10),
                Margin = new Thickness(0, 0, 0, 14)
            };
            var verRow = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
            verRow.Children.Add(new TextBlock {
                Text = Language.Text("版本变更：", "Version: ", "バージョン："),
                FontSize = 12.5,
                Foreground = BrushHex("#6B6D85"),
                VerticalAlignment = VerticalAlignment.Center
            });
            verRow.Children.Add(new TextBlock {
                Text = versionPill,
                FontSize = 13.5,
                FontWeight = FontWeights.Bold,
                Foreground = BrushHex("#5B3FD1"),
                VerticalAlignment = VerticalAlignment.Center
            });
            verCard.Child = verRow;
            content.Children.Add(verCard);
        }

        // Keep actions reachable even if the OS supplies a long localized error.
        var messageBlock = new TextBlock {
            Text = message,
            TextWrapping = TextWrapping.Wrap,
            FontSize = 13.5,
            LineHeight = 22,
            Foreground = BrushHex("#2D2B42"),
        };
        content.Children.Add(new ScrollViewer {
            Content = messageBlock, MaxHeight = Math.Max(66, SystemParameters.WorkArea.Height - 320),
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled,
            Margin = new Thickness(0, 0, 0, 18), Focusable = false
        });

        var actions = new StackPanel {
            Orientation = Orientation.Horizontal,
            HorizontalAlignment = HorizontalAlignment.Right
        };
        if (confirm) {
            var cancelBtn = MakeButton(Language.Text("稍后提醒", "Later", "後で通知"), false, "CancelButton");
            cancelBtn.IsCancel = true;
            cancelBtn.Margin = new Thickness(0, 0, 10, 0);
            cancelBtn.Click += (s, e) => { accepted = false; win.Close(); };
            actions.Children.Add(cancelBtn);
        }
        var okBtn = MakeButton(!confirm ? Language.Text("确定", "OK", "OK")
            : mintBadge ? Language.Text("立即安装", "Install now", "今すぐインストール")
                        : Language.Text("下载更新", "Download", "ダウンロード"), true, "PrimaryButton");
        okBtn.IsDefault = !confirm;
        if (!confirm) okBtn.IsCancel = true;
        okBtn.Click += (s, e) => { accepted = true; win.Close(); };
        actions.Children.Add(okBtn);
        content.Children.Add(actions);

        win.ShowDialog();
        return accepted;
    }

}
