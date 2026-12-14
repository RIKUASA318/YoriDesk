import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import sync_releases as sync


class ReleaseTest(unittest.TestCase):
    def setUp(self):
        self.items = [
            dict(tag_name="macos-v2.1.0-beta.3", prerelease=True),
            dict(tag_name="macos-v2.0.0", name="Mac 2.0.0"),
            dict(tag_name="preview-102", draft=True),
            dict(tag_name="preview-101", prerelease=True),
            dict(tag_name="preview-100", name="YoriDesk 1.8.9", published_at="2026-12-14T06:45:20Z"),
        ]

    def test_platforms_have_distinct_latest_releases(self):
        page = sync.render_releases_html(self.items)
        self.assertNotIn("preview-102", page)
        self.assertEqual(page.count('class="tag tag-latest"'), 2)
        self.assertEqual(page.count('class="tag tag-pre"'), 2)
        windows, mac = page.split('<section id="macos"')
        self.assertNotIn('id="macos-v2.0.0"', windows)
        self.assertNotIn("preview-100", mac)
        self.assertIn('href="#macos-v2.1.0-beta.3"', windows)
        self.assertNotIn('data-channel="windows"', sync.render_releases_html(self.items[:1]))

    def test_windows_pill_cannot_be_overwritten_by_mac(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(sync, 'DOCS_DIR', Path(tmp)):
            page = Path(tmp) / 'index.html'
            page.write_text('<!-- LATEST_BADGE_START --><!-- LATEST_BADGE_END -->')
            pinned = dict(tag_name="preview-99", name="YoriDesk 1.8.8",
                          published_at="2026-12-14T03:00:02Z")
            items = [pinned, *self.items]
            rendered = sync.render_releases_html(items)
            self.assertLess(rendered.index('id="preview-100"'), rendered.index('id="preview-99"'))
            sync.update_index_badge(items)
            self.assertIn("v1.8.9", page.read_text())
            self.assertNotIn("2.0.0", page.read_text())

    def test_notes_are_text_and_https_links_only(self):
        body = sync.render_body('<i>name</i> [go](javascript:alert) [ok](https://example.org)')
        self.assertNotIn("javascript:", body)
        self.assertNotIn("<i>", body)
        self.assertIn('href="https://example.org"', body)

    def test_dmg_and_checksum_update_together(self):
        old = (sync.DOCS_DIR / "mac.html").read_text()
        filename = "YoriDesk-2.1.0-beta.3-macos-arm64.dmg"
        with tempfile.TemporaryDirectory() as tmp, patch.object(sync, 'DOCS_DIR', Path(tmp)):
            page = Path(tmp) / "mac.html"
            page.write_text(old)
            with self.assertRaises(ValueError):
                sync.sync_mac_package(self.items)
            self.assertEqual(page.read_text(), old)
            self.items[0]["assets"] = [
                {"name": filename, "digest": "sha256:" + "4" * 64},
                {"name": filename + ".sha256"},
            ]
            sync.sync_mac_package(self.items)
            updated = page.read_text()
            self.assertEqual(updated.count(filename), 3)
            self.assertIn("4" * 64, updated)
            self.assertIn("2.1.0 Beta 3", updated)
