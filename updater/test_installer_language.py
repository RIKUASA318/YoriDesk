"""Check installer language handoff and live client translation on a disposable Windows desktop."""
import ctypes
import os
import subprocess

import psutil
from test_settings_ui import app as client, activate, find_label
from pathlib import Path
from pywinauto import Application

from pywinauto.timings import wait_until

app = Application(backend="uia").start(str(Path("YoriDesk-Setup.exe").resolve()))
wizard = app.window(title="YoriDesk Setup")
wizard.wait("visible", timeout=30)
combo = wizard.child_window(auto_id="LanguageCombo", control_type="ComboBox").wrapper_object()
selected = combo.selected_text()
primary = ctypes.windll.kernel32.GetUserDefaultUILanguage() & 0x3ff
if primary not in (4, 17):
    assert "English" in selected, repr(selected)
combo.expand()
wait_until(10, .2, lambda: len(combo.descendants(control_type="ListItem")) == 3)
items = combo.descendants(control_type="ListItem")
names = [i.window_text() for i in items]
assert len(names) == 3, names
jp = next(i for i in items if "日本" in i.window_text() or "Japanese" in i.window_text())
jp.click_input()
install_btn = wizard.child_window(auto_id="InstallButton", control_type="Button")
wait_until(15, .25, lambda: "インストール" in install_btn.window_text())
install_btn.wrapper_object().click_input()
finish_btn = wizard.child_window(auto_id="FinishButton", control_type="Button")
finish_btn.wait("visible enabled", timeout=180)
assert "完了" in finish_btn.window_text(), finish_btn.window_text()
finish_btn.wrapper_object().click_input()
app.wait_for_process_exit(timeout=20)
subprocess.Popen([str(client)])
home = find_label("サポートを開始", embedded=True).top_level_parent()
activate("設定")
# The language row is below the Windows power and theme cards. Bring it into
# the visible scroll area before clicking the custom picker.
window = home
window.set_focus()
import time
from pywinauto import mouse
def select_language_option(label, picker=False):
    deadline = time.monotonic() + 12
    while time.monotonic() < deadline:
        elements = window.descendants()
        element = next((e for e in elements if label in e.window_text()), None)
        if element is not None:
            box = element.rectangle()
            x = (box.left + box.right) // 2
            y = box.bottom - 28 if picker and box.height() > 56 else (box.top + box.bottom) // 2
            if 0 <= x < ctypes.windll.user32.GetSystemMetrics(0) and 0 <= y < ctypes.windll.user32.GetSystemMetrics(1):
                print("Selecting", ascii(label), box, (x, y), flush=True)
                mouse.move(coords=(x,y))
                time.sleep(.25)
                mouse.press(coords=(x,y))
                time.sleep(.12)
                mouse.release(coords=(x,y))
                return
        time.sleep(.3)
    raise RuntimeError("Missing visible language option " + label)
time.sleep(1.5)
# Flutter reports the entire language card through UIA, even when its bottom
# is clipped by the scroll view. Reveal the final row before targeting it.
from pywinauto import Desktop
from win32api import MonitorFromWindow, GetMonitorInfo
win = Desktop(backend="win32").window(handle=window.handle)
win.maximize()
work = GetMonitorInfo(MonitorFromWindow(window.handle))["Work"]
box = win.rectangle()
visible_right = min(box.right, work[2])
visible_bottom = min(box.bottom, work[3])
scroll_at = (visible_right - 96, visible_bottom - 110)
mouse.move(coords=scroll_at)
mouse.scroll(coords=scroll_at, wheel_dist=-6)
time.sleep(.6)
for _ in range(3):
    select_language_option("日本語", picker=True)
    time.sleep(.8)
    if any("English" in e.window_text() for e in window.descendants()):
        break
    from pywinauto.keyboard import send_keys
    send_keys("{ENTER}")
    time.sleep(.5)
    if any("English" in e.window_text() for e in window.descendants()):
        break
try:
    select_language_option("English")
except RuntimeError:
    # The existing failure-artifact step collects this screenshot.
    window.capture_as_image().save("reach-about.png")
    raise
find_label("Start assistance", embedded=True)
activate("All devices")
find_label("Connection history", embedded=True)
find_label("Favorites", embedded=True)
activate("Settings")
general = find_label("Theme", embedded=True).top_level_parent()
assert not any("Pause incoming" in c.window_text() for c in general.descendants())
general.capture_as_image().save("reach-general.png")
activate("Security")
source = int(os.environ["SOURCE_BUILD"])
if source >= 86:
    # Security now has an overview and separate permission/restriction pages.
    # Inspect the overview without changing permissions or unlocking anything.
    security = find_label("Remote permissions", embedded=True).top_level_parent()
    find_label("Access restrictions", embedded=True)
    labels = [node.window_text() for node in security.descendants()]
    for removed in ("Advanced security", "Advanced settings", "Manage authorized computers"):
        assert not any(removed in label for label in labels), removed
    security.capture_as_image().save("reach-security.png")
elif source >= 44:
    security = find_label("Session permissions", embedded=True).top_level_parent()
    security.capture_as_image().save("reach-security.png")
    # Management now lives in the Advanced security disclosure.
    mouse.scroll(coords=scroll_at, wheel_dist=-9)
    wait_until(10, .25, lambda: any("Advanced security" in el.window_text()
                                     for el in security.descendants()))
    advanced = next(el for el in security.descendants()
                    if "Advanced security" in el.window_text()
                    and el.element_info.control_type == "Button")
    advanced.click_input()
    mouse.scroll(coords=scroll_at, wheel_dist=-2)
    if source >= 80:
        assert not any("Manage authorized computers" in el.window_text() for el in security.descendants())
    else:
        find_label("Manage authorized computers", embedded=True)
else:
    security = find_label("Manage authorized computers", embedded=True).top_level_parent()
    security.capture_as_image().save("reach-security.png")
activate("About")
find_label("Client version", embedded=True)
# Leave the CI desktop ready for a new user-interface process in the Chinese smoke suite.
process = psutil.Process(home.process_id())
assert Path(process.exe()) == client
process.terminate()
process.wait(15)
print("Verified Japanese setup and first launch, then English navigation, device tabs and About.")
