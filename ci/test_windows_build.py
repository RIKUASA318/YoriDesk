"""Check the Windows build flow on any host, without invoking the toolchains."""
import subprocess
import unittest
from threading import Event
from unittest.mock import patch

from ci import windows_build


class WindowsBuildTest(unittest.TestCase):
    def setUp(self):
        self.start_patch("shutil.which", return_value="flutter.bat")
        self.features = self.start_patch("subprocess.check_output", return_value="flutter,hwcodec,vram\n")
        self.run = self.start_patch("subprocess.run")
        self.files = self.start_patch("Path.is_file", return_value=True)

    def start_patch(self, name, **kwargs):
        mock = patch("ci.windows_build." + name, **kwargs)
        self.addCleanup(mock.stop)
        return mock.start()

    def commands(self):
        self.assertTrue(all(c.kwargs["check"] for c in self.run.call_args_list))
        return [c.args[0] for c in self.run.call_args_list]

    def test_ui_only(self):
        windows_build.main(["--ui-only"])
        self.features.assert_not_called()
        pub, tests = self.commands()
        self.assertEqual(pub, ["flutter.bat", "pub", "get", "--enforce-lockfile"])
        self.assertEqual(tests[:3], ["flutter.bat", "test", "--no-pub"])
        self.assertEqual(len(set(tests[3:])), 7)

    def test_warm_cache_never_assembles(self):
        windows_build.main(["--warm-cache", "--vram"])
        self.assertNotIn("--warm-cache", self.features.call_args.args[0])
        self.assertEqual(self.files.call_count, 2)
        self.assertCountEqual([c[0] for c in self.commands()], ["cargo"] * 2 + ["flutter.bat"] * 2)

    def test_release_waits_for_parallel_work(self):
        ui, native = Event(), Event()

        def run(command, **kwargs):
            if "test" in command:
                ui.set()
                self.assertTrue(native.wait(5))
            if "--lib" in command:
                native.set()
                self.assertTrue(ui.wait(5))

        self.run.side_effect = run
        windows_build.main(["--vram"])
        commands = self.commands()
        display, client = [c for c in commands if c[0] == "cargo"]
        self.assertEqual(display, ["cargo", "build", "--locked", "--release"])
        self.assertEqual(client, [*display, "--features", "flutter,hwcodec,vram", "--lib"])
        self.assertEqual(commands[-1][-1], "--skip-cargo")
        self.assertIn("--vram", commands[-1])
        self.assertIn("--hwcodec", commands[-1])
        self.assertEqual(self.features.call_args.args[0], [*commands[-1][:-1], "--print-features"])

    def test_missing_dll_blocks_assembly(self):
        self.files.side_effect = [True, False]
        with self.assertRaises(FileNotFoundError):
            windows_build.main(["--vram"])
        self.assertFalse(any("--skip-cargo" in c for c in self.commands()))

    def test_failed_ui_or_native_command_blocks_assembly(self):
        for failed_step in ("test", "--lib"):
            with self.subTest(step=failed_step):
                def fail(command, **kwargs):
                    if failed_step in command:
                        raise subprocess.CalledProcessError(1, command)

                self.run.side_effect = fail
                with self.assertRaises(subprocess.CalledProcessError):
                    windows_build.main(["--vram"])
                self.assertFalse(any("--skip-cargo" in c for c in self.commands()))
