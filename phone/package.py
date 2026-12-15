"""Bundle the optional Windows companion and its source for the public site."""

import hashlib
import json
from pathlib import Path
import struct
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
FILENAME = "YoriDesk-iPhone-Windows-x64-v0.2-preview.zip"


def write_package(package):
    exe = (ROOT / "out/YoriPhone.exe").read_bytes()
    offset = struct.unpack_from("<I", exe, 0x3C)[0]
    if exe[:2] != b"MZ" or exe[offset:offset+6] != b"PE\0\0\x64\x86":
        raise ValueError("Expected an x64 Windows executable")

    # Use the runtime packs actually selected by the SDK, including on shared runners.
    assets = json.loads((ROOT / "Windows/obj/project.assets.json").read_text())
    packs = assets["project"]["frameworks"]
    versions = {p["name"].lower(): p["version"].strip("[]").split(",")[0]
                for framework in packs.values() for p in framework["downloadDependencies"]}

    with ZipFile(package, "w") as bundle:
        def add(name, data):
            # Keep timestamps independent of the Pages checkout.
            bundle.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED, compresslevel=3)

        add("YoriPhone.exe", exe)
        add("SHA256SUMS.txt", hashlib.sha256(exe).hexdigest() + "  YoriPhone.exe\r\n")
        add("使用说明.txt", (ROOT / "README.md").read_text(encoding="utf-8")
            .replace("\n", "\r\n").encode("utf-8-sig"))
        for path in ["LICENCE", "branding/ReachLink.ico"]:
            add("source/" + path, (ROOT.parent / path).read_bytes())
        for folder in (ROOT, ROOT / "Tests", ROOT / "Windows"):
            for path in sorted(folder.iterdir()):
                if path.suffix in {".cs", ".xaml", ".csproj"} or path.name in {"README.md", "global.json", "package.py"}:
                    add("source/phone/" + path.relative_to(ROOT).as_posix(), path.read_bytes())
        for name, files in [
            ("microsoft.netcore.app.runtime.win-x64", ["LICENSE.TXT", "THIRD-PARTY-NOTICES.TXT"]),
            ("microsoft.windowsdesktop.app.runtime.win-x64", ["LICENSE"]),
        ]:
            for file in files:
                path = next(Path(base) / name / versions[name] / file for base in assets["packageFolders"]
                            if (Path(base) / name / versions[name] / file).is_file())
                add(f"licenses/{name}/{file}", path.read_bytes())
    with ZipFile(package) as bundle:
        if bundle.testzip() or bundle.read("YoriPhone.exe") != exe:
            raise ValueError("Package integrity check failed")


def publish(site):
    page = site / "iphone.html"
    html = page.read_text(encoding="utf-8")
    if html.count("@PHONE_SHA256@") != 1 or html.count("@PHONE_DOWNLOAD@") != 1:
        raise ValueError("Missing download or checksum placeholder in iphone.html")
    package = site / FILENAME
    write_package(package)
    digest = hashlib.sha256(package.read_bytes()).hexdigest()
    html = html.replace("@PHONE_DOWNLOAD@", FILENAME + "?v=" + digest[:16])
    page.write_text(html.replace("@PHONE_SHA256@", digest), encoding="utf-8")
    print(digest, FILENAME)


if __name__ == "__main__":
    publish(Path(sys.argv[1]))
