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
        self.assertNotIn("preview-101", page)
        self.assertNotIn("macos-v2.1.0-beta.3", page)
        self.assertIn('data-release-count="2"', page)
        self.assertEqual(page.count('class="tag tag-latest"'), 2)
        self.assertNotIn("tag-pre", page)
        self.assertNotIn("rel.macEmpty", page)
        windows, mac = page.split('<section id="macos"')
        self.assertNotIn('id="macos-v2.0.0"', windows)
        self.assertNotIn("preview-100", mac)
        self.assertIn('href="#macos-v2.0.0"', windows)
        self.assertNotIn('data-channel="windows"', sync.render_releases_html(self.items[:1]))

    def test_mac_betas_keep_download_access_without_changelog_entries(self):
        page = sync.render_releases_html([self.items[0], self.items[-1]])
        self.assertIn('data-channel="macos"', page)
        self.assertIn('data-i18n="rel.macEmpty"', page)
        self.assertIn('href="mac.html"', page)
        self.assertNotIn("macos-v2.1.0-beta.3", page)
        self.assertIn('data-release-count="1"', page)
        self.assertEqual(page.count('class="release-card"'), 1)
        self.assertEqual(page.count('class="tag tag-latest"'), 1)

    def test_preview_builds_cannot_displace_recent_stable_versions(self):
        previews = [dict(tag_name=f"preview-{i}", prerelease=True,
                         published_at="2026-12-15") for i in range(110, 120)]
        stable = [dict(tag_name=f"preview-{i}", name=f"YoriDesk 1.8.{i}",
                       published_at="2026-12-14") for i in range(9)]
        page = sync.render_releases_html(previews + stable)
        self.assertIn('data-release-count="9"', page)
        self.assertEqual(page.count('href="#preview-'), 8)
        self.assertIn('href="#preview-7"', page)
        self.assertNotIn('href="#preview-8"', page)
        self.assertNotIn("preview-110", page)

    def test_rebuild_keeps_old_bookmarks_but_only_the_newest_stable_notes(self):
        old = self.items[-1]
        replacement = dict(old, tag_name="preview-105", body="New notes",
                           published_at="2026-12-14T07:45:20Z")
        draft = dict(replacement, tag_name="preview-106", draft=True)
        beta = dict(replacement, tag_name="preview-107", prerelease=True, body="Beta notes")
        mac = dict(replacement, tag_name="macos-v1.8.9", body="Mac notes")
        page = sync.render_releases_html([dict(old, body="Stale notes"), draft, replacement, beta, mac])
        self.assertIn('data-release-count="2"', page)
        self.assertEqual(page.count('href="#preview-105"'), 1)
        self.assertNotIn('href="#preview-100"', page)
        self.assertIn('id="preview-105"><span id="preview-100"></span>', page)
        self.assertNotIn('Stale notes', page)
        self.assertNotIn("Beta notes", page)
        self.assertNotIn("preview-107", page)
        for text in ("New notes", "Mac notes"):
            self.assertEqual(page.count(text), 1)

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
