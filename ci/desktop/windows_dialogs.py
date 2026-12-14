"""Exercise a packaged app on an isolated Windows runner. Never approve a connection."""

import os
from pathlib import Path
import socket
import subprocess
import time

from pywinauto import Desktop
from pywinauto.timings import wait_until_passes

from media import field, receive, send, unpack

if os.getenv("GITHUB_ACTIONS") != "true" or os.getenv("RUNNER_OS") != "Windows":
    raise SystemExit("Requires a disposable Windows test runner")

install = Path(os.environ["ProgramFiles"]) / "YoriDesk"
out = Path("ui-review")
out.mkdir(exist_ok=True)
desktop = Desktop(backend="uia")


def inspect_update():
    process = subprocess.Popen([install / "YoriUpdate.exe"])
    try:
        window = desktop.window(
            process=process.pid, title_re=".*(在线更新|Updates|更新).*"
        )
        window.wait("visible ready", timeout=40)
        button = window.child_window(auto_id="CloseButton")
        button.wait("ready", timeout=10)
        window.set_focus()
        time.sleep(0.6)
        window.capture_as_image().save(out / "update.png")
        button.click_input()
        assert process.wait(timeout=8) == 0
    finally:
        if process.poll() is None:
            process.terminate()


def option(key, value):
    subprocess.run(
        [install / "YoriDesk.exe", "--option", key, value],
        timeout=15,
        check=True,
        capture_output=True,
    )


def pending_window():
    for window in desktop.windows(class_name="FLUTTER_RUNNER_WIN32_WINDOW"):
        labels = [node.window_text() for node in window.descendants()]
        if "Test-Laptop" in " ".join(labels):
            return window
    raise LookupError("Synthetic request not visible")


def inspect_request():
    option("custom-rendezvous-server", "127.0.0.1:49678")
    option("whitelist", "127.0.0.1,::1,::ffff:127.0.0.1")
    option("direct-access-port", "49578")
    try:
        option("direct-server", "Y")
        time.sleep(3)
        with socket.create_connection(("127.0.0.1", 49578), timeout=12) as peer:
            assert 9 in unpack(receive(peer))
            request = (
                field(1, b"127.0.0.1:49578")
                + field(4, b"123456789")
                + field(5, b"Test-Laptop")
                + field(10, 42)
                + field(11, b"1.8.9")
                + field(13, b"Mac OS")
            )
            send(peer, field(7, request))
            window = wait_until_passes(24, 0.5, pending_window)
            window.set_focus()
            time.sleep(0.7)
            window.capture_as_image().save(out / "request.png")
            labels = [node.window_text() for node in window.descendants()]
            assert any(
                "允许本次连接" in v or "Allow this connection" in v for v in labels
            )
            reject = next(
                node
                for node in window.descendants()
                if "拒绝请求" in node.window_text()
                or "Reject request" in node.window_text()
            )
            reject.click_input()
    finally:
        option("direct-server", "N")
        option("enable-reach-incoming", "N")


inspect_update()
inspect_request()
