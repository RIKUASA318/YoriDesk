using System.Windows;
using System.Windows.Input;

namespace YoriPhone;

public partial class PhoneWindow
{
    KeyPump? keyboard;
    bool typing;
    readonly HashSet<byte> held = new();
    bool CanSend => IsActive && HasRecentVideo && Surface.IsMouseCaptured &&
        Surface.IsKeyboardFocusWithin && pump != null && !Options.IsVisible;

    void StartKeyboard(PhoneMouse link, LinkSnapshot target)
    {
        if (UseKeys.IsChecked != true || !link.KeyboardReady(target)) return;
        keyboard = new(report => link.SendAsync(target, report), () =>
        {
            if (mouse != link || selected != target) return;
            ReleaseMouse();
            Hint("键盘已断开，请检查手机蓝牙并重新连接。", true);
        });
        keyboard.Add(new byte[8]);
    }

    void HandleKey(object sender, KeyEventArgs e)
    {
        var key = e.Key switch {
            Key.System => e.SystemKey, Key.ImeProcessed => e.ImeProcessedKey, _ => e.Key
        };
        if (key == Key.Escape)
        {
            e.Handled = true;
            if (e.IsUp || e.IsRepeat) return;
            if (Tools.IsVisible) Tools.Visibility = Visibility.Collapsed;
            else if (selecting) EndSelection();
            else if (Options.IsVisible) ShowOptions(false);
            else if (pump != null) ReleaseMouse();
            else if (fullscreen) FullScreen();
            else ShowBars();
            e.Handled = true;
            return;
        }
        if (!Live || !IsActive || Options.IsVisible || selecting) return;
        if (e.IsDown && (key == Key.F11 || (int)key == (int)Key.F6 + Hotkey.SelectedIndex))
        {
            e.Handled = true;
            if (e.IsRepeat) return;
            if (key == Key.F11) FullScreen();
            else if (pump != null) ReleaseMouse();
            else if (confirmed != null) CapturePhone();
            else ShowBars();
            return;
        }

        var mods = Keyboard.Modifiers;
        if (e.IsDown && mods == ModifierKeys.Control && key == Key.D0)
        {
            e.Handled = true;
            SetSize(300);
            return;
        }
        if (keyboard == null || !CanSend) return;
        if (key is Key.LWin or Key.RWin || mods.HasFlag(ModifierKeys.Windows) ||
            (mods.HasFlag(ModifierKeys.Alt) && key is Key.Tab or Key.F4)) return;
        e.Handled = true;
        if (typing) return;
        if (e.IsDown && mods == ModifierKeys.Control && (key is >= Key.D1 and <= Key.D3 || key == Key.Space))
        {
            if (!e.IsRepeat && !keyboard.Tap(KeyboardReport.Shortcut(key == Key.Space ? 4 : key-Key.D0)))
                ReleaseMouse();
            return;
        }
        byte code = KeyboardReport.Key(KeyInterop.VirtualKeyFromKey(key));
        if (code == 0 && key is not (Key.LeftCtrl or Key.RightCtrl or Key.LeftShift or Key.RightShift
                                or Key.LeftAlt or Key.RightAlt)) return;
        if (code != 0)
        {
            if (e.IsDown && !held.Add(code)) return;
            if (e.IsUp && !held.Remove(code)) return;
        }
        if (held.Count > 6) { ReleaseMouse(); return; }
        // Defer modifiers until a non-modifier key is used. Windows Ctrl
        // maps to iOS Command for editing; Ctrl+Space is sent literally.
        byte[] state = new byte[8];
        if (held.Count > 0)
        {
            state[0] = (byte)((mods.HasFlag(ModifierKeys.Control) ? 8 : 0) |
               (mods.HasFlag(ModifierKeys.Shift) ? 2 : 0) | (mods.HasFlag(ModifierKeys.Alt) ? 4 : 0));
            held.CopyTo(state,2);
        }
        if (!keyboard.Add(state)) ReleaseMouse();
    }

    void Navigate(int command)
    {
        if (confirmed == null || UseKeys.IsChecked != true)
        {
            Hint("请在设置中启用键盘，再连接蓝牙并确认手机。",true);
            return;
        }
        if (pump == null) CapturePhone();
        if (keyboard == null || !CanSend || !keyboard.Tap(KeyboardReport.Shortcut(command)))
        {
            ReleaseMouse();
            Hint("手机没有订阅键盘，请重新配对。",true);
        }
    }
}
