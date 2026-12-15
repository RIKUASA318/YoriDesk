#!/usr/bin/env bash
# Run in the prepared upstream checkout on macOS. This produces an ad-hoc signed Apple Silicon disk image.
set -euo pipefail
source_dir="$(cd "$(dirname "$0")/.." && pwd)"
version="$(cat "$source_dir/VERSION")"
build="${1:?missing build number}"
out="$PWD/dist"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
app="$stage/YoriDesk.app"
image="$out/YoriDesk-$version-macos-arm64.dmg"

# Keep the Flutter runner's original Rust FFI library names.
cp target/release/liblibrustdesk.dylib target/release/librustdesk.dylib
iconset="$stage/AppIcon.iconset"
mkdir -p "$iconset"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" "$source_dir/branding/ReachLink.png" --out "$iconset/icon_${size}x${size}.png" >/dev/null
  sips -z "$((size*2))" "$((size*2))" "$source_dir/branding/ReachLink.png" --out "$iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns -o flutter/macos/Runner/AppIcon.icns "$iconset"
rm -r "$iconset"
(cd flutter && FLUTTER_XCODE_ARCHS=arm64 FLUTTER_XCODE_ONLY_ACTIVE_ARCH=YES flutter build macos --release --no-pub)
ditto flutter/build/macos/Build/Products/Release/YoriDesk.app "$app"
install -m 755 target/release/service "$app/Contents/MacOS/service"
cp "$source_dir/LICENCE" "$app/Contents/Resources/LICENCE.txt"
python3 "$source_dir/security/scan.py" files "$app"
# Ad-hoc signing only. This workflow has no Developer ID certificate or notary credentials.
bash .github/scripts/sign-macos-app.sh "$app" - flutter/macos/Runner/Release.entitlements
lipo "$app/Contents/MacOS/YoriDesk" -verify_arch arm64
lipo "$app/Contents/Frameworks/liblibrustdesk.dylib" -verify_arch arm64
lipo "$app/Contents/MacOS/service" -verify_arch arm64
plist="$app/Contents/Info.plist"
test "$(plutil -extract CFBundleIdentifier raw "$plist")" = io.github.rikuasa318.YoriDesk
test "$(plutil -extract CFBundleShortVersionString raw "$plist")" = "$version"
test "$(plutil -extract CFBundleVersion raw "$plist")" = "$build"
python3 - "$app" "$version" <<'PY'
from pathlib import Path
import subprocess
import sys
binary = Path(sys.argv[1]) / 'Contents/MacOS/YoriDesk'
answer = subprocess.run([binary, '--version'], text=True, capture_output=True, timeout=35)
if answer.returncode or sys.argv[2] not in answer.stdout.splitlines():
    raise RuntimeError(f'Mac startup failed ({answer.returncode}): {answer.stderr[-800:]}')
print('Verified YoriDesk executable version', sys.argv[2])
PY
xcrun swift "$source_dir/macos/smoke.swift" "$app/Contents/MacOS/YoriDesk"
ln -s /Applications "$stage/Applications"
mkdir -p "$out"
hdiutil create -quiet -volname "YoriDesk $version" -srcfolder "$stage" -format UDZO -fs HFS+ "$image"
hdiutil verify "$image"
(cd "$out" && shasum -a 256 "$(basename "$image")" > "$(basename "$image").sha256")
