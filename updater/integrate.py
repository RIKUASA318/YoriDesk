"""Integrate YoriDesk patches, branding, and custom modules into the pinned upstream checkout."""
from pathlib import Path
from shutil import copyfile
import re
import subprocess
import sys

root = Path(sys.argv[1])
build = int(sys.argv[2])
source_dir = Path(__file__).resolve().parents[1]
branding = source_dir / "branding"
version = (source_dir / "VERSION").read_text(encoding="utf-8").strip()
if not re.fullmatch(r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)", version):
    raise ValueError("Expected a three-part YoriDesk release version")


def replace_once(rel_path: str, old: str, new: str) -> None:
    target = root / rel_path
    content = target.read_text(encoding="utf-8")
    if content.count(old) != 1:
        raise ValueError(f"Expected exactly one match in {rel_path}: {old!r}")
    target.write_text(content.replace(old, new), encoding="utf-8")


# 1. Apply the base patches first. Session controls build on the branded client.
for patch_name in (
    "rust-core.patch",
    "flutter-ui.patch",
    "i18n.patch",
    "session-controls.patch",
    "windows-settings.patch",
    "desktop-regressions.patch",
    "network-health.patch",
):
    subprocess.run(
        ["git", "apply", str(source_dir / "patches" / patch_name)],
        cwd=root,
        check=True,
    )

# Use the same nine-digit range for first registration and a server-reported
# collision. Config::load still preserves already registered machines.
config = "libs/hbb_common/src/config.rs"
replace_once(config, "    fn get_auto_id() -> Option<String> {", """    #[cfg(windows)]
    fn new_device_number() -> String {
        rand::thread_rng().gen_range(100_000_000u32..1_000_000_000).to_string()
    }

    #[cfg(windows)]
    fn get_auto_id() -> Option<String> {
        Some(Self::new_device_number())
    }

    #[cfg(not(windows))]
    fn get_auto_id() -> Option<String> {""")
replace_once(config, """        let id = Self::get_id();
        let mut rng = rand::thread_rng();
        let new_id = rng.gen_range(1_000_000_000..2_000_000_000).to_string();
        Config::set_id(&new_id);
        log::info!("id updated from {} to {}", id, new_id);""", """        #[cfg(windows)]
        let new_id = Self::new_device_number();
        #[cfg(not(windows))]
        let new_id = rand::thread_rng().gen_range(1_000_000_000..2_000_000_000).to_string();
        Config::set_id(&new_id);
        log::info!("Device number updated");""")

# 2. Inject dynamic YoriDesk release version and CI build number.
replace_once("src/core_main.rs", 'println!("REACH_VERSION");', f'println!("{version}");')
replace_once(
    "flutter/lib/desktop/pages/desktop_setting_page.dart",
    "SelectableText('REACH_VERSION')",
    f"SelectableText('{version}')",
)

pubspec = "flutter/pubspec.yaml"
upstream_versions = re.findall(
    r"(?m)^version: \d+\.\d+\.\d+\+\d+$",
    (root / pubspec).read_text(encoding="utf-8"),
)
if len(upstream_versions) != 1:
    raise ValueError("Expected one Flutter package version in the pinned upstream source")
replace_once(pubspec, upstream_versions[0], f"version: {version}+{build}")

# 3. Copy branding assets (runner, tray, and Flutter assets).
for target in (
    "flutter/windows/runner/resources/app_icon.ico",
    "flutter/assets/icon.ico",
    "res/icon.ico",
    "res/tray-icon.ico",
):
    copyfile(branding / "ReachLink.ico", root / target)
for target in ("flutter/assets/icon.png", "flutter/assets/logo.png"):
    copyfile(branding / "ReachLink.png", root / target)

# Windows tray menu resources are compiled into the client, not loaded from disk.
(root / "src/tray").mkdir(exist_ok=True)
for module in ("windows_menu.rs", "menu_icons.rs", "menu_frame.rs"):
    copyfile(branding / "tray" / module, root / "src/tray" / module)

# 4. Copy standalone YoriDesk Rust & Dart modules and unit tests.
MODULE_COPIES = (
    ("session/pacing.rs", "src/reach_stream.rs"),
    ("session/network_health.dart", "flutter/lib/models/network_health.dart"),
    ("session/network_health_test.dart", "flutter/test/network_health_test.dart"),
    ("session/access.rs", "src/yori_access.rs"),
    ("session/approval.dart", "flutter/lib/common/widgets/approval.dart"),
    ("session/reach_session.dart", "flutter/lib/common/widgets/reach_session.dart"),
    ("session/reach_session_test.dart", "flutter/test/reach_session_test.dart"),
    ("devices/reach_device_ownership.dart", "flutter/lib/models/reach_device_ownership.dart"),
    ("devices/reach_device_directory.dart", "flutter/lib/models/reach_device_directory.dart"),
    ("phone/phone_host.dart", "flutter/lib/desktop/widgets/phone_host.dart"),
    ("devices/home_controls.dart", "flutter/lib/desktop/widgets/home_controls.dart"),
    ("devices/reach_device_toolbar.dart", "flutter/lib/desktop/widgets/reach_device_toolbar.dart"),
    ("devices/reach_device_ownership_test.dart", "flutter/test/reach_device_ownership_test.dart"),
    ("devices/reach_device_toolbar_test.dart", "flutter/test/reach_device_toolbar_test.dart"),
    ("settings/custom_code_dialog.dart", "flutter/lib/desktop/widgets/custom_code_dialog.dart"),
    ("settings/custom_code_dialog_test.dart", "flutter/test/custom_code_dialog_test.dart"),
    ("settings/desktop_controls.dart", "flutter/lib/desktop/widgets/desktop_controls.dart"),
    ("settings/desktop_controls_test.dart", "flutter/test/desktop_controls_test.dart"),
    ("settings/reach_setting_icon.dart", "flutter/lib/common/widgets/reach_setting_icon.dart"),
    ("settings/windows_preferences.dart", "flutter/lib/desktop/pages/windows_preferences.dart"),
    ("settings/reach_settings.dart", "flutter/lib/desktop/pages/reach_settings.dart"),
    (
        "settings/reach_keyboard_settings.dart",
        "flutter/lib/common/widgets/keyboard_shortcuts/reach_keyboard_settings.dart",
    ),
)
for src_rel, dst_rel in MODULE_COPIES:
    copyfile(source_dir / src_rel, root / dst_rel)
