"""Open Settings and check the public update channel from the installed Reach UI."""
import os
import re
from pathlib import Path
import subprocess
import time

import psutil
from pywinauto import Desktop
from pywinauto.uia_defines import NoPatternInterfaceError

_default_dir = Path(os.environ["ProgramFiles"]) / "YoriDesk"
if not (_default_dir / "YoriDesk.exe").exists() and (Path(os.environ["ProgramFiles"]) / "ReachRemote" / "ReachRemote.exe").exists():
    _default_dir = Path(os.environ["ProgramFiles"]) / "ReachRemote"
install_dir = Path(os.environ.get("REACH_TEST_INSTALL_DIR", _default_dir))
app = install_dir / ("YoriDesk.exe" if (install_dir / "YoriDesk.exe").exists() or not (install_dir / "ReachRemote.exe").exists() else "ReachRemote.exe")
win32 = Desktop(backend="win32")
uia = Desktop(backend="uia")


def find_label(label, *, embedded=False):
    end = time.monotonic() + 55
    matches_seen = set()
    seen = 0
    observed = set()
    while time.monotonic() < end:
        for window in win32.windows(class_name="FLUTTER_RUNNER_WIN32_WINDOW"):
            try:
                if Path(psutil.Process(window.process_id()).exe()) != app:
                    continue
                window.maximize()
                elements = uia.window(handle=window.handle).descendants()
                seen = max(seen, len(elements))
                for element in elements:
                    name = element.window_text().strip()
                    for known in ("本机设备", "连接伙伴设备", "开始协助", "复制设备码", "Yori 远程更新", "Reach 远程更新", "检查更新", "设置", "收藏设备"):
                        if known in name:
                            observed.add(known)
                    if label in name and len(matches_seen) < 12:
                        matches_seen.add((name.replace(label, "<label>")[:60], element.element_info.control_type))
                    if name == label or (embedded and label in name):
                        return element
            except (psutil.NoSuchProcess, OSError):
                continue
        time.sleep(.7)
    raise RuntimeError(f"Missing Reach control {label!r}; saw {seen} accessible elements with {sorted(observed)!r}; candidates {ascii(sorted(matches_seen))}")


def activate(label):
    control = find_label(label, embedded=True)
    try:
        control.invoke()
    except (AttributeError, NotImplementedError, NoPatternInterfaceError):
        control.click_input()


def verify_window_colors(window):
    image = window.capture_as_image().convert("RGB")
    width, height = image.size
    # Sample well away from window borders, controls and selected navigation rows.
    header = image.crop((width // 3, 8, width // 2, 25))
    sidebar = image.crop((15, height // 2, 45, height * 2 // 3))
    body = image.crop((width * 3 // 4, 64, width * 7 // 8, 110))
    def dominant(region):
        return max(region.getcolors(region.width * region.height))[1]
    shell = dominant(header)
    pair = (shell, dominant(body))
    palettes = {((239, 241, 248), (248, 249, 253)),
                ((28, 27, 42), (21, 21, 33)),
                ((239, 244, 247), (249, 251, 252)),
                ((32, 39, 46), (22, 28, 34))}
    assert shell == dominant(sidebar) and pair in palettes, (shell, dominant(sidebar), dominant(body))
    print("Matched title, sidebar and content pixels:", pair)


def open_update(check_assist=False, *, about=False, upgrading=False):
    subprocess.Popen([str(app)])
    if check_assist:
        activate("开始协助")
        home = find_label("本机设备码", embedded=True).top_level_parent()
        find_label("复制设备码", embedded=True)
        find_label("连接伙伴设备", embedded=True)
        home.capture_as_image().save("reach-home.png")
        home_labels = [node.window_text() for node in home.descendants()]
        assert not any(
            bad in text
            for text in home_labels
            for bad in ("你安装的版本比当前运行的低", "Your installation is lower version")
        ), ascii(home_labels)
    activate("设置")
    if about:
        find_label("开始协助")
        find_label("全部设备")
        activate("关于")
        # SOURCE_BUILD still refers to the old installer after an online upgrade.
        version = subprocess.check_output([str(app), "--version"], text=True).strip()
        label = "版本" if tuple(map(int,version.split("."))) >= (1,8,1) else "客户端版本"
        find_label(label, embedded=True)
        activate("开始协助")
        find_label("连接伙伴设备", embedded=True)
        activate("设置")
        activate("关于")
        find_label("启动时检查更新", embedded=True)
        if version != "1.5.4":  # Upstream CLI version in builds 5–8.
            assert re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version), version
            window = find_label(label, embedded=True).top_level_parent()
            if int(os.environ["SOURCE_BUILD"]) >= 45:
                native_window = win32.window(handle=window.handle)
                assert native_window.window_text() in ("YoriDesk", "ReachDesk"), native_window.window_text()
            # Flutter SelectableText exposes its contents through UIA text/value patterns.
            values = []
            for node in window.descendants():
                values.append(node.window_text())
                try:
                    values.append(node.iface_value.CurrentValue or "")
                except (AttributeError, NoPatternInterfaceError):
                    pass
                try:
                    values.append(node.iface_text.DocumentRange.GetText(-1) or "")
                except (AttributeError, NoPatternInterfaceError):
                    pass
            window.capture_as_image().save("reach-about.png")
            assert any(version in value for value in values), ascii(values)
            verify_window_colors(window)
            labels = [node.window_text() for node in window.descendants()]
            for label in labels:
                assert not any(old in label for old in ("Windows x64", "开源许可", "构建 ", "打印机", "Printer")), label
    # An older startup check can leave its own "already running" window up
    # after the installer exits. Only inspect the result of this Settings click.
    titles = ("Yori 远程 · 在线更新", "Reach 远程 · 在线更新")
    existing = {(w.process_id(), w.handle) for title in titles for w in win32.windows(title=title)}
    # On 1.8.0, checking at startup can already own the update mutex.
    # Accept that prompt only for the first leg of an upgrade. For a current
    # installation a fresh result from the button is still required.
    if upgrading and existing:
        for title in titles:
            for w in win32.windows(title=title):
                if psutil.Process(w.process_id()).name().lower() in ("yoriupdate.exe", "reachupdate.exe"):
                    labels = " ".join(c.window_text() for c in uia.window(handle=w.handle).descendants())
                    if "发现 Yori 远程更新" in labels or "发现 Reach 远程更新" in labels:
                        return w
    activate("检查更新")
    end = time.monotonic() + 50
    while time.monotonic() < end:
        for title in titles:
            for window in win32.windows(title=title):
                if (window.process_id(), window.handle) in existing:
                    continue
                proc = psutil.Process(window.process_id())
                if proc.name().lower() in ("yoriupdate.exe", "reachupdate.exe"):
                    return window
        time.sleep(.5)
    raise RuntimeError("Settings check did not open the updater result")


def dismiss_version_result(window):
    uia_win = uia.window(handle=window.handle)
    uia_win.capture_as_image().save("reach-updater.png")
    descendants = uia_win.descendants()
    labels = " ".join(c.window_text() for c in descendants if c.window_text())
    buttons = [c for c in descendants if c.element_info.control_type == "Button"]

    def trigger(btn):
        try:
            btn.invoke()
        except (AttributeError, NotImplementedError, NoPatternInterfaceError):
            btn.click_input()

    if "发现 Yori 远程更新" in labels or "发现 Reach 远程更新" in labels:
        cancel = next(
            (b for b in buttons if b.element_info.automation_id == "CancelButton" or b.window_text().strip() in ("取消", "Cancel")),
            buttons[-1],
        )
        trigger(cancel)
        return "newer"
    # The new dialog uses a shorter heading and puts the version in its header.
    current = any(c.window_text().strip() == "已是最新" for c in descendants)
    if "当前已是最新版本" in labels or current:
        ok = next(
            (b for b in buttons if b.element_info.automation_id == "PrimaryButton" or b.window_text().strip() in ("确定", "OK")),
            buttons[0],
        )
        trigger(ok)
        return "current"
    raise RuntimeError(f"The YoriDesk update check failed; saw labels: {labels!r}")


if __name__ == "__main__":
    build = int(os.environ["SOURCE_BUILD"])
    print("Settings button result:", dismiss_version_result(open_update(check_assist=build >= 7, about=build >= 8)))
