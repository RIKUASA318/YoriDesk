"""Verify the in-process Windows module and retain the runtime notices."""

import json
from pathlib import Path
import shutil
import sys

ROOT = Path(__file__).resolve().parent


def check(directory):
    for name in ("hostfxr.dll", "coreclr.dll", "hostpolicy.dll", "YoriDesk.Phone.dll",
                 "YoriDesk.Phone.runtimeconfig.json", "YoriDesk.Phone.deps.json",
                 "PresentationFramework.dll", "QRCoder.dll", "Microsoft.Windows.SDK.NET.dll", "WinRT.Runtime.dll"):
        if not (directory / name).is_file():
            raise FileNotFoundError(name)
    if list(directory.glob("Yori*.exe")):
        raise ValueError("The desktop feature must not ship a second application")

    assets = json.loads((ROOT / "Windows/obj/project.assets.json").read_text(encoding="utf-8-sig"))
    qr = next(key for key in assets["libraries"] if key.startswith("QRCoder/"))
    notice = next(Path(base) / qr.lower() / "LICENSE.txt" for base in assets["packageFolders"]
                  if (Path(base) / qr.lower() / "LICENSE.txt").is_file())
    (directory / "licenses").mkdir(exist_ok=True)
    shutil.copyfile(notice, directory / "licenses" / "QRCoder.txt")
    config = json.loads((directory / "YoriDesk.Phone.runtimeconfig.json").read_text(encoding="utf-8-sig"))
    frameworks = config["runtimeOptions"]["includedFrameworks"]
    for framework in frameworks:
        name = framework["name"].lower() + ".runtime.win-x64"
        version = framework["version"]
        source = next(Path(base) / name / version for base in assets["packageFolders"]
                      if (Path(base) / name / version).is_dir())
        target = directory / "licenses" / name
        target.mkdir(parents=True, exist_ok=True)
        notices = [p for p in source.iterdir()
                   if p.name.upper() in {"LICENSE", "LICENSE.TXT", "THIRD-PARTY-NOTICES.TXT"}]
        if not any(p.stem.upper() == "LICENSE" for p in notices):
            raise FileNotFoundError(f"Missing license for {name}")
        for path in notices:
            shutil.copyfile(path, target / path.name)


if __name__ == "__main__":
    check(Path(sys.argv[1]))
