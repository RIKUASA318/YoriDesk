"""Validate the actual desktop link and registered uninstall UI for each setup language."""
import os
from pathlib import Path
import subprocess
import sys
import winreg

from pywinauto import Application, Desktop
from pywinauto.timings import wait_until

lang = sys.argv[1]
shortcut, caption, remove, success = {
    "en": ("YoriDesk", "Uninstall", "Uninstall", "Uninstall Successfully Completed"),
    "zh-cn": ("Yori 远程", "卸载", "卸载", "卸载完成"),
    "ja": ("YoriDesk", "アンインストール", "アンインストール", "アンインストールが完了しました"),
}[lang]
app = Application(backend="uia").start(str(Path("YoriDesk-Setup.exe").resolve()))
wizard = app.window(title="YoriDesk Setup")
wizard.wait("visible", timeout=30)
combo = wizard.child_window(auto_id="LanguageCombo", control_type="ComboBox").wrapper_object()
combo.expand()
wait_until(10, .2, lambda: len(combo.descendants(control_type="ListItem")) == 3)
aliases = {"en": ("English",), "zh-cn": ("简体", "中文"), "ja": ("日本", "Japanese")}
items = combo.descendants(control_type="ListItem")
next(i for i in items if any(key in i.window_text() for key in aliases[lang])).click_input()
install_btn = wizard.child_window(auto_id="InstallButton", control_type="Button")
install_btn.wait("visible enabled", timeout=15)
install_btn.wrapper_object().click_input()
finish_btn = wizard.child_window(auto_id="FinishButton", control_type="Button")
finish_btn.wait("visible enabled", timeout=180)
finish_btn.wrapper_object().click_input()
app.wait_for_process_exit(timeout=20)
desktop = Path(os.environ["PUBLIC"]) / "Desktop"
assert (desktop / (shortcut + ".lnk")).is_file(), list(desktop.glob("*.lnk"))
with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\YoriDesk\InstallState\YoriDesk") as state:
    assert winreg.QueryValueEx(state, "SetupLanguage")[0] == lang
with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\YoriDesk") as entry:
    assert winreg.QueryValueEx(entry, "DisplayName")[0] == "YoriDesk"
    command = winreg.QueryValueEx(entry, "UninstallString")[0]

# Exercise the installed Flutter entry and native window without connecting to a phone.
phone_dir = Path(os.environ["ProgramFiles"]) / "YoriDesk" / "phone"
module = phone_dir / "YoriDesk.Phone.dll"
if lang == "zh-cn" and module.exists():
    from test_settings_ui import activate, find_label
    client = phone_dir.parent / "YoriDesk.exe"
    subprocess.Popen([str(client)])
    home = find_label("iPhone", embedded=True).top_level_parent()
    activate("iPhone")
    phone = Desktop(backend="win32").window(title_re=r"^YoriDesk\s*·\s*iPhone 反控$", process=home.process_id())
    phone.wait("visible", timeout=40)
    assert phone.wrapper_object().process_id() == home.process_id()
    phone.wrapper_object().capture_as_image().save("reach-uninstall-before-iphone.png")
    phone.wrapper_object().close()
    phone.wait_not("exists", timeout=15)
    # Leave the loaded DLL in the running client for the uninstall check.
    assert find_label("iPhone", embedded=True).top_level_parent().process_id() == home.process_id()

question, repair = {
    "en": ("Uninstall YoriDesk from this computer?", "Repair"),
    "zh-cn": ("要从这台电脑卸载 YoriDesk 吗？", "修复"),
    "ja": ("このコンピューターから YoriDesk をアンインストールしますか？", "修復"),
}[lang]


def find_uninstaller():
    win = Desktop(backend="uia").window(title="YoriDesk Uninstall")
    win.wait("visible", timeout=45)
    return win


def wait_for_confirmation():
    win = find_uninstaller()
    q = win.child_window(auto_id="UninstallQuestion", control_type="Text")
    q.wait("visible", timeout=20)
    wait_until(20, .25, lambda: q.window_text() == question)
    labels = [c.window_text() for c in win.descendants() if c.is_visible()]
    assert repair not in labels, labels
    return win


# Cancelling from the Start menu must leave the application installed. Then use
# the actual Windows Installed apps command to exercise the other entry point.
start_link = Path(os.environ["ProgramData"]) / "Microsoft/Windows/Start Menu/Programs/YoriDesk/Uninstall YoriDesk.lnk"
assert start_link.is_file(), start_link
os.startfile(start_link)
win = wait_for_confirmation()
win.capture_as_image().save("reach-uninstall-confirm.png")
cancel_btn = win.child_window(auto_id="CancelUninstallButton", control_type="Button")
cancel_btn.wait("visible enabled", timeout=15)
cancel_btn.wrapper_object().click_input()
win.wait_not("exists", timeout=25)
assert start_link.is_file() and (desktop / (shortcut + ".lnk")).is_file()

subprocess.Popen(command)
win = wait_for_confirmation()
remove_btn = win.child_window(auto_id="UninstallButton", control_type="Button")
remove_btn.wait("visible enabled", timeout=15)
assert remove_btn.window_text() == remove, remove_btn.window_text()
remove_btn.wrapper_object().click_input()

finish_btn = win.child_window(auto_id="FinishButton", control_type="Button")
finish_btn.wait("visible enabled", timeout=150)
done_title = win.child_window(auto_id="DoneTitle", control_type="Text").window_text()
assert success in done_title, done_title
win.capture_as_image().save("reach-uninstall-done.png")
finish_btn.wrapper_object().click_input()
win.wait_not("exists", timeout=25)

assert not (desktop / (shortcut + ".lnk")).exists()
assert not start_link.exists()
assert not module.exists(), "iPhone module survived uninstall"
try:
    with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\YoriDesk"):
        raise AssertionError("Uninstall registry entry still exists after uninstall")
except FileNotFoundError:
    pass
print("Verified desktop shortcut, install language and completed uninstall:", lang)
