"""Exercise the actual hooks in an isolated repository. No credential leaves this machine."""
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import unittest

import scan


class GateTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.test_value = secrets.token_hex(18)
        self.git("init", "-q")
        for key, value in (("user.name", "Test"), ("user.email", "test@example.invalid"),
                           ("commit.gpgsign", "false"), ("core.hooksPath", ".githooks")):
            self.git("config", key, value)
        for archive in (scan.ROOT / scan.git("rev-parse", "--git-common-dir")).glob("gitleaks_*"):
            shutil.copy(archive, self.root / ".git")
        shutil.copytree(scan.ROOT / ".githooks", self.root / ".githooks")
        shutil.copy(scan.ROOT / ".gitleaks.toml", self.root)
        (self.root / "security").mkdir()
        shutil.copy(scan.ROOT / "security/scan.py", self.root / "security")

    def check(self, *cmd, blocked=False, data=""):
        proc = subprocess.run(cmd, cwd=self.root, input=data, text=True, capture_output=True)
        output = proc.stdout + proc.stderr
        if self.test_value in output:
            self.fail("Detector output contained the test credential")
        if blocked:
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("Blocked", output)
        else:
            self.assertEqual(proc.returncode, 0, output)

    def git(self, *args, **kw):
        self.check("git", *args, **kw)

    def test_index_message_and_release_directory(self):
        file = self.root / "data.txt"
        file.write_text("safe")
        self.git("add", "data.txt")
        file.write_text('password = "' + self.test_value + '"')
        self.git("commit", "-qm", "clean index")
        self.git("add", "data.txt")
        file.write_text("clean working copy")
        self.git("commit", "-qm", "check snapshot", blocked=True)
        self.git("add", "data.txt")
        self.git("commit", "-qm", 'password = "' + self.test_value + '"', blocked=True)
        site = self.root / "site"
        site.mkdir()
        (site / "app.js").write_text('const token = "gh' + 'p_' + self.test_value + '";')
        self.check(sys.executable, "security/scan.py", "files", "site", blocked=True)

    def test_deleted_secret_in_push_history(self):
        env = self.root / ".env.local"
        env.write_text("MODE=development\n")
        self.git("add", "-f", ".env.local")
        self.git("commit", "-qm", "local settings", blocked=True)
        env.unlink()
        self.git("rm", "--cached", ".env.local")
        file = self.root / "config.json"
        file.write_text('{"access_token":"' + self.test_value + '"}')
        self.git("add", "config.json")
        self.git("-c", "core.hooksPath=disabled", "commit", "-qm", "fixture")
        file.write_text("{}")
        self.git("commit", "-qam", "removed from tip")
        sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=self.root, text=True).strip()
        self.check("sh", ".githooks/pre-push", "origin", "local", blocked=True,
                 data=f"HEAD {sha} refs/heads/main {'0'*40}\n")


if __name__ == "__main__":
    unittest.main()
