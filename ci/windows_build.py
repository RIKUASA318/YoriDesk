"""Build from the integrated upstream root. Rust and Flutter write to separate trees."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import subprocess
import sys


def check_ui():
    flutter = shutil.which("flutter.bat")
    if not flutter:
        raise RuntimeError("Flutter SDK not on PATH")
    subprocess.run([flutter, "pub", "get", "--enforce-lockfile"], cwd="flutter", check=True)
    subprocess.run([
        flutter, "test", "--no-pub",
        "test/id_formatter_test.dart", "test/desktop_controls_test.dart",
        "test/custom_code_dialog_test.dart", "test/shortcut_recording_dialog_test.dart",
        "test/reach_session_test.dart", "test/reach_device_ownership_test.dart",
        "test/reach_device_toolbar_test.dart",
    ], cwd="flutter", check=True)


def build_native(build):
    # Ask the pinned upstream build script to resolve features, including VRAM.
    features = subprocess.check_output([*build, "--print-features"], text=True).strip()
    if not features:
        raise RuntimeError("No Flutter features selected")
    cargo = ["cargo", "build", "--locked", "--release"]
    subprocess.run(cargo, cwd="libs/virtual_display/dylib", check=True)
    subprocess.run([*cargo, "--features", features, "--lib"], check=True)
    for name in ("librustdesk.dll", "deps/dylib_virtual_display.dll"):
        if not (Path("target/release") / name).is_file():
            raise FileNotFoundError(name)


def main(args):
    if args == ["--ui-only"]:
        check_ui()
        return
    warm_cache = args[:1] == ["--warm-cache"]
    if warm_cache:
        args = args[1:]
    build = [sys.executable, "build.py", "--portable", "--flutter",
             "--skip-portable-pack", "--hwcodec", *args]
    with ThreadPoolExecutor(max_workers=1) as pool:
        tests = pool.submit(check_ui)
        build_native(build)
        tests.result()
    if warm_cache:
        return
    # Both DLLs were built above. Upstream still builds the Windows runner,
    # checks the virtual display crate and copies its DLL into the bundle.
    subprocess.run([*build, "--skip-cargo"], check=True)


if __name__ == "__main__":
    main(sys.argv[1:])
