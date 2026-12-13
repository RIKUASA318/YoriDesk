"""Run a pinned Gitleaks build locally and in Actions, without logging matched text."""
import hashlib
import io
import json
from pathlib import Path
import platform
import re
import subprocess
import sys
import tarfile
import tempfile
from urllib.request import urlopen
import zipfile

VERSION = "8.30.1"
ARCHIVES = {
    "linux_x64": "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb",
    "linux_arm64": "e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080",
    "windows_x64": "d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e",
    "windows_arm64": "b95f5e4f5c425cedca7ee203d9afd29597e692c4924a12ed42f970537c72cc0f",
    "darwin_x64": "dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709",
    "darwin_arm64": "b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5",
}
ROOT = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT).decode().strip()


def unpack_scanner(folder):
    arch = platform.machine().lower()
    arch = {"amd64": "x64", "x86_64": "x64", "aarch64": "arm64"}.get(arch, arch)
    host = platform.system().lower() + "_" + arch
    if host not in ARCHIVES:
        raise SystemExit("No approved Gitleaks archive for " + host)
    windows = host.startswith("windows_")
    name = f"gitleaks_{VERSION}_{host}" + (".zip" if windows else ".tar.gz")
    cache = ROOT / git("rev-parse", "--git-common-dir") / name
    if cache.is_file():
        data = cache.read_bytes()
    else:
        with urlopen(f"https://github.com/gitleaks/gitleaks/releases/download/v{VERSION}/{name}",
                     timeout=60) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != ARCHIVES[host]:
        raise SystemExit("Gitleaks archive checksum mismatch. Scan stopped.")
    if not cache.is_file():
        cache.write_bytes(data)
    exe = Path(folder) / ("gitleaks.exe" if windows else "gitleaks")
    # Only unpack the expected executable. Never execute a binary from PATH.
    if windows:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            exe.write_bytes(archive.read(exe.name))
    else:
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
            exe.write_bytes(archive.extractfile(exe.name).read())
        exe.chmod(0o700)
    return exe


def scan(exe, *args, data=b""):
    result = subprocess.run(
        [exe, *args, "--config", ROOT / ".gitleaks.toml", "--redact", "--no-banner",
         "--ignore-gitleaks-allow", "--exit-code", "42", "--report-format", "json",
         "--report-path", "-"], cwd=ROOT, input=data, capture_output=True)
    if result.returncode == 42:
        # Neither matching lines nor full reports belong in public job logs.
        for item in json.loads(result.stdout):
            print("Blocked", item["RuleID"], ascii(item["File"]), "line", item["StartLine"],
                  item["Commit"][:10], file=sys.stderr)
        raise SystemExit("Remove the credential before sharing this change.")
    if result.returncode:
        raise SystemExit(f"Gitleaks did not complete (exit {result.returncode}). Check config and Git history.")


def history(exe, refs):
    if git("rev-parse", "--is-shallow-repository") == "true":
        raise SystemExit("Full history is required. Use git fetch --unshallow.")
    # Include intermediate changes, even when deleted again before the push.
    scan(exe, "git", "--log-opts=--full-history --diff-merges=first-parent " + " ".join(refs))
    scan(exe, "stdin", data=subprocess.check_output(["git", "log", "--format=%B", *refs], cwd=ROOT))


def main(args):
    with tempfile.TemporaryDirectory() as folder:
        exe = unpack_scanner(folder)
        if args == ["staged"]:
            scan(exe, "git", "--pre-commit", "--staged")
        elif args[:1] == ["message"] and len(args) == 2:
            scan(exe, "stdin", data=Path(args[1]).read_bytes())
        elif args == ["push"]:
            refs = set()
            for line in sys.stdin:
                _, oid, _, _ = line.split()
                if not re.fullmatch(r"[0-9a-f]{40}|[0-9a-f]{64}", oid):
                    raise SystemExit("Invalid pre-push input.")
                if oid.strip("0"):
                    refs.add(oid)
            if refs:
                history(exe, sorted(refs))
        elif args == ["history"]:
            history(exe, ["--all", "HEAD"])
        elif args[:1] == ["files"] and len(args) == 2 and Path(args[1]).is_dir():
            scan(exe, "dir", str(Path(args[1]).resolve()))
        else:
            raise SystemExit("Usage: scan.py staged | message FILE | push | history | files DIRECTORY")
        print("Gitleaks passed:", args[0])


if __name__ == "__main__":
    main(sys.argv[1:])
