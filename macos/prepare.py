"""Add the Apple Silicon overlay to a fresh, pinned RustDesk checkout."""
import argparse
import plistlib
from pathlib import Path
import shutil
import subprocess
import sys

MAC = Path(__file__).resolve().parent
PROJECT = MAC.parent


def configure_runner(root):
    mac = root / 'flutter/macos'
    bundle = 'io.github.rikuasa318.YoriDesk'

    def edit(rel, old, new):
        path = mac / rel
        original = path.read_text()
        if old not in original:
            raise ValueError(f'Unexpected runner setting in {rel}: {old}')
        path.write_text(original.replace(old, new))

    project = 'Runner.xcodeproj/project.pbxproj'
    config = 'Runner/Configs/AppInfo.xcconfig'
    edit(config, 'PRODUCT_NAME = RustDesk', 'PRODUCT_NAME = YoriDesk')
    edit(config, 'com.carriez.flutterHbb', bundle)
    edit(config, 'Copyright © 2026 Purslane Tech Pte. Ltd. All rights reserved.',
         'YoriDesk contributors and RustDesk contributors. AGPL-3.0.')
    edit(project, 'com.carriez.rustdesk', bundle)
    edit(project, 'MACOSX_DEPLOYMENT_TARGET = 10.14;', 'MACOSX_DEPLOYMENT_TARGET = 12.3;')
    edit(project, 'RustDesk.app', 'YoriDesk.app')
    edit('Runner.xcodeproj/xcshareddata/xcschemes/Runner.xcscheme', 'RustDesk.app', 'YoriDesk.app')
    edit('Runner/Base.lproj/MainMenu.xib', 'customModule="RustDesk"', 'customModule="YoriDesk"')

    path = mac / 'Runner/Info.plist'
    info = plistlib.loads(path.read_bytes())
    info['CFBundleURLTypes'][0].update(CFBundleURLName=bundle, CFBundleURLSchemes=['yoridesk'])
    info['NSScreenCaptureUsageDescription'] = (
        'Share your screen with a remote device during an authorized YoriDesk session.')
    info['NSLocalNetworkUsageDescription'] = 'Connect to devices on your local network with YoriDesk.'
    path.write_bytes(plistlib.dumps(info, sort_keys=False))


def prepare(root, build):
    subprocess.run([sys.executable, PROJECT / 'updater/integrate.py', root, str(build)], check=True)
    for patch in (MAC / 'native.patch', MAC / 'desktop.patch', MAC / 'renderer.patch',
                  root / '.github/patches/flutter_3.44_pubspec.lock.diff'):
        subprocess.run(['git', 'apply', patch], cwd=root, check=True)

    configure_runner(root)

    # Keep one implementation of the host policy, including its tests.
    policy = root / 'src/yori_access.rs'
    source = (PROJECT / 'session/access.rs').read_text()
    if '#[cfg(windows)]' not in source:
        raise ValueError('Review the host policy target guards')
    policy.write_text(source.replace('#[cfg(windows)]', '#[cfg(any(windows, target_os = "macos"))]'))

    pages = root / 'flutter/lib/desktop/pages'
    version = (PROJECT / 'VERSION').read_text().strip()
    (pages / 'mac_about.dart').write_text((MAC / 'mac_about.dart').read_text().replace('@YORI_VERSION@', version))
    shutil.copyfile(MAC / 'mac_permissions.dart', pages / 'mac_permissions.dart')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('checkout', type=Path)
    parser.add_argument('build', type=int)
    args = parser.parse_args()
    prepare(args.checkout.resolve(), args.build)
