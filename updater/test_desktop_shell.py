"""Check first-launch size and the actual tray popup on a clean Windows runner."""
import os
import subprocess
import time
from pathlib import Path

import psutil
import win32api
import win32gui
import win32process
from PIL import ImageGrab
from pywinauto.timings import wait_until_passes

from test_settings_ui import app


def find_window(class_name, *, hidden=False, pid=None):
    handles = []

    def visit(hwnd, _):
        if win32gui.GetClassName(hwnd) != class_name:
            return
        if not hidden and not win32gui.IsWindowVisible(hwnd):
            return
        owner = win32process.GetWindowThreadProcessId(hwnd)[1]
        if pid is not None and pid != owner:
            return
        try:
            if Path(psutil.Process(owner).exe()) == app:
                handles.append(hwnd)
        except psutil.Error:
            pass

    win32gui.EnumWindows(visit, None)
    if not handles:
        raise LookupError(class_name)
    return handles[0]


def wait_window(class_name, **kwargs):
    return wait_until_passes(25, .25, lambda: find_window(class_name, **kwargs),
                             exceptions=(LookupError,))


def check_menu_shape(popup, image, rim):
    # DWM accepting a corner preference did not mean the stock square popup
    # frame disappeared. Check actual composition and the four visible arcs.
    from ctypes import windll, wintypes
    import win32con

    user = windll.user32
    user.GetDpiForWindow.argtypes = [wintypes.HWND]
    scale = (user.GetDpiForWindow(popup) or 96) / 96
    width, height = image.size
    assert 112 <= width / scale <= 130 and 141 <= height / scale <= 155, (width, height, scale)
    assert win32gui.GetWindowLong(popup, win32con.GWL_EXSTYLE) & win32con.WS_EX_LAYERED
    # One physical pixel inside the transparent frame the outline must
    # turn inwards at all four corners, including on a white background.
    for x0, dx in ((3, 1), (width - 4, -1)):
        for y0, dy in ((3, 1), (height - 4, -1)):
            edge = [image.getpixel((x0 + dx * i, y0)) for i in range(round(11 * scale))]
            assert edge[-1] == rim, edge
            assert any(pixel != edge[-1] for pixel in edge[:3]), edge
            assert len(set(edge)) >= 3, edge
    return scale


main = wait_window("FLUTTER_RUNNER_WIN32_WINDOW")
time.sleep(1)
x, y, right, bottom = win32gui.GetWindowRect(main)
work = win32api.GetMonitorInfo(win32api.MonitorFromWindow(main))["Work"]
width, height = work[2] - work[0], work[3] - work[1]
print("First launch", right - x, bottom - y, "work area", width, height)
assert min(1080, width - 32) - 20 <= right - x <= width + 16
assert min(744, height - 32) - 20 <= bottom - y <= height + 16

try:
    tray = find_window("tray_icon_app", hidden=True)
except LookupError:
    subprocess.Popen([str(app), "--tray"])
    tray = wait_window("tray_icon_app", hidden=True)

# A hidden icon only has a shell rectangle once the overflow pane opens.
# Drive the actual taskbar as the user does before measuring the popup.
from pywinauto import Desktop
from pywinauto.keyboard import send_keys

pid = win32process.GetWindowThreadProcessId(tray)[1]
desktop = Desktop(backend="uia")


def find_icon():
    for cls in ("NotifyIconOverflowWindow", "Shell_TrayWnd"):
        for panel in desktop.windows(class_name=cls):
            for node in panel.descendants(control_type="Button"):
                if "yori" in node.window_text().lower() and node.parent().window_text() != "Running applications":
                    return node
    return None


def inspect_menu(dark=False):
    def count_ink(area):
        colors = area.getcolors(area.width * area.height)
        if dark:
            return sum(n for n, rgb in colors if min(rgb) > 145)
        return sum(n for n, rgb in colors if max(rgb) < 120)

    button = find_icon()
    if button is None:
        bar = desktop.window(class_name="Shell_TrayWnd")
        expander = next((c for c in bar.descendants(control_type="Button")
                         if c.window_text() in ("Notification Chevron", "Show hidden icons")), None)
        if expander:
            expander.click_input()
            time.sleep(1)
        button = find_icon()
    if button is None:
        for cls in ("NotifyIconOverflowWindow", "Shell_TrayWnd"):
            for panel in desktop.windows(class_name=cls):
                print(cls, [(c.element_info.control_type, ascii(c.window_text())[:48])
                            for c in panel.descendants()][:45])
        raise AssertionError("No visible YoriDesk tray icon")
    print("Tray button", button.rectangle(), pid)
    button.click_input(button="right")
    try:
        prefix = "tray-dark" if dark else "tray"
        rim = (81, 79, 101) if dark else (220, 220, 228)
        popup = wait_window("#32768", pid=pid)
        # Windows may expose the menu handle before the fade and label
        # painting have completed. Keep the pixel assertions, wait for both.
        deadline = time.monotonic() + 3
        while True:
            time.sleep(.15)
            bounds = win32gui.GetWindowRect(popup)
            w, h = bounds[2] - bounds[0], bounds[3] - bounds[1]
            image = ImageGrab.grab(bbox=bounds, include_layered_windows=True).convert("RGB")
            ink = count_ink(image.crop((5, 6, w // 4, h - 6)))
            text = count_ink(image.crop((w // 4, 6, w - 6, h - 6)))
            if (ink > 65 and text > 200 and image.getpixel((w // 2, 3)) == rim
                    or time.monotonic() >= deadline):
                break
        print("Tray menu", prefix, w, h, "icon pixels", ink, "text pixels", text)
        Path("ui-review").mkdir(exist_ok=True)
        image.save(f"ui-review/{prefix}.png")
        assert ink > 65 and text > 200
        scale = check_menu_shape(popup, image, rim)

        # Use the pointer and both arrow keys, just like a native popup menu.
        # Wait for the newly selected row instead of sampling a fixed frame.
        def row_y(row):
            # The exit command follows a native separator. Windows scales and
            # rounds individual rows, not the absolute distance to their centres.
            pitch = int(26 * scale + .5)
            return 3 + int(3 * scale + .5) + row * pitch + pitch // 2 + (int(7 * scale + .5) if row == 4 else 0)

        def expect_highlight(row, name):
            if dark:
                expected = (78, 41, 58) if row == 4 else (59, 50, 98)
            else:
                expected = (255, 239, 241) if row == 4 else (239, 236, 255)
            deadline = time.monotonic() + 3
            while True:
                time.sleep(.1)
                frame = ImageGrab.grab(bbox=bounds, include_layered_windows=True).convert("RGB")
                color = frame.getpixel((w - round(15 * scale), row_y(row)))
                if color == expected or time.monotonic() >= deadline:
                    break
            frame.save(f"ui-review/{prefix}-{name}.png")
            assert color == expected, (name, color)
            check_menu_shape(popup, frame, rim)

        win32api.SetCursorPos((bounds[0] + w // 2, bounds[1] + row_y(0)))
        expect_highlight(0, "hover")
        send_keys("{DOWN}")
        expect_highlight(1, "next")
        send_keys("{UP}")
        expect_highlight(0, "top")
        send_keys("{UP}")
        expect_highlight(4, "exit")
        send_keys("{UP}")
        expect_highlight(3, "update")
        send_keys("{UP}")
        expect_highlight(2, "help")
    finally:
        send_keys("{ESC}")
        time.sleep(.5)
    return w, h


time.sleep(3)
light_size = inspect_menu()
# Use the ephemeral hosted runner only. The tray reads the theme on every
# open, so switching it here also catches stale cached background colours.
if os.getenv("RUNNER_ENVIRONMENT") == "github-hosted":
    import winreg

    key = r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"
    with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, key, 0, winreg.KEY_READ | winreg.KEY_SET_VALUE) as prefs:
        value = "AppsUseLightTheme"
        try:
            original = winreg.QueryValueEx(prefs, value)
        except FileNotFoundError:
            original = None
        winreg.SetValueEx(prefs, value, 0, winreg.REG_DWORD, 0)
        try:
            dark_size = inspect_menu(dark=True)
            assert dark_size == light_size, (dark_size, light_size)
        finally:
            if original is None:
                winreg.DeleteValue(prefs, value)
            else:
                winreg.SetValueEx(prefs, value, 0, original[1], original[0])

# Check the effective installer output on the disposable Windows profile.
subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", r"""
$ErrorActionPreference = 'Stop'
$rules = @(Get-NetFirewallRule -PolicyStore PersistentStore -DisplayName 'YoriDesk Service')
if ($rules.Count -ne 2) { throw 'Expected exactly two YoriDesk rules' }
$protocols = foreach ($rule in $rules) {
    $addr = $rule | Get-NetFirewallAddressFilter
    $app = $rule | Get-NetFirewallApplicationFilter
    if ($rule.Direction -ne 'Inbound' -or $rule.Action -ne 'Allow' -or
        [int]$rule.Profile -ne 3 -or $rule.Enabled -ne 'True' -or
        ($addr.RemoteAddress -join ',') -ne 'LocalSubnet' -or
        [Environment]::ExpandEnvironmentVariables($app.Program) -ne "$env:ProgramFiles\YoriDesk\YoriDesk.exe") {
        throw 'Unexpected firewall exception'
    }
    ($rule | Get-NetFirewallPortFilter).Protocol
}
if (($protocols | Sort-Object) -join ',' -ne 'TCP,UDP') { throw 'Unexpected LAN protocols' }
$acl = [System.IO.Directory]::GetAccessControl("$env:ProgramFiles\YoriDesk")
if (-not $acl.AreAccessRulesProtected -or
    $acl.GetOwner([System.Security.Principal.SecurityIdentifier]).Value -ne 'S-1-5-32-544') {
    throw 'Unprotected service folder'
}
Write-Output 'Verified private/domain LAN firewall rules and protected service directory.'
"""], check=True)
