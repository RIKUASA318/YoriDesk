import tempfile
import unittest
from pathlib import Path
from string import Template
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

    def test_retagged_188_keeps_old_bookmark_and_follows_189(self):
        older = dict(name="YoriDesk 1.8.8", tag_name="preview-099", published_at="2026-12-14T03:00:02Z")
        newer = dict(name="YoriDesk 1.8.9", tag_name="preview-105", published_at="2026-12-14T07:38:45Z")
        page = sync.render_releases_html([older, newer])
        self.assertLess(page.index('href="#preview-105"'), page.index('href="#preview-099"'))
        self.assertIn('id="preview-099"><span id="preview-99"></span>', page)
        self.assertEqual(page.count('id="preview-99"'), 1)
        self.assertNotIn('href="#preview-99"', page)

    def test_notes_are_text_and_https_links_only(self):
        body = sync.render_body('<i>name</i> [go](javascript:alert) [ok](https://example.org)')
        self.assertNotIn("javascript:", body)
        self.assertNotIn("<i>", body)
        self.assertIn('href="https://example.org"', body)

    def test_promoted_tags_and_retired_bookmarks(self):
        windows = dict(name="YoriDesk for Windows 1.8.9", tag_name="preview-105",
                       published_at="2026-12-14T07:38:45Z")
        mac = dict(name="YoriDesk for Mac 1.8.9", tag_name="macos-v1.8.9-beta.5",
                   prerelease=False, published_at="2026-12-14T06:49:07Z")
        for older in ([], [dict(self.items[-1], tag_name="preview-103")]):
            page = sync.render_releases_html([windows, mac, *older])
            self.assertIn('data-release-count="2"', page)
            self.assertEqual(page.count('id="preview-103"'), 1)
            self.assertNotIn('href="#preview-103"', page)
            self.assertIn('<h2>YoriDesk for Mac 1.8.9</h2>', page)
            self.assertIn('<h2>YoriDesk for Windows 1.8.9</h2>', page)

    def combined(self):
        filename = "YoriDesk-1.8.9-macos-arm64.dmg"
        return dict(tag_name="preview-105", name="YoriDesk 1.8.9", assets=[
            {"name": "YoriDesk-Setup.exe"}, {"name": filename, "digest": "sha256:" + "3" * 64, "size": 36987654},
            {"name": filename + ".sha256"}],
            body="""Download table
<details>
<summary>Windows</summary>

- Windows fixes

</details>
<details>
<summary>Mac</summary>

- Mac fixes

</details>
Source links""")

    def test_release_template_links_to_source_outside_changelog(self):
        template = Template((sync.DOCS_DIR.parent / "ci/release.md.tmpl").read_text(encoding="utf-8"))
        sources = (sync.DOCS_DIR / "source.html").read_text(encoding="utf-8")
        for version, tag in [("1.8.8", "preview-099"), ("1.8.9", "preview-105"), ("1.9.0", "preview-114"),
                             ("1.9.1", "preview-120")]:
            body = template.substitute(version=version, tag=tag, windows_notes="Win", mac_notes="Mac")
            self.assertEqual(body.count("<details>"), 2)
            self.assertIn(f"/source.html#v{version}", body.split("## 更新日志")[0])
            self.assertNotIn("SHA-256", body)
            row = sources.split(f'<tr id="v{version}">')[1].split("</tr>")[0]
            self.assertEqual(row.count("/YoriDesk/tree/"), 2)
            self.assertNotIn(f"source.html#v{version}", sync.render_releases_html([dict(self.combined(), body=body)]))

    def test_combined_release_has_two_tabs_and_counts_once(self):
        item = self.combined()
        page = sync.render_releases_html([item])
        old = dict(tag_name="macos-v1.8.9-beta.5", body="Retired notes")
        self.assertEqual(page, sync.render_releases_html([old, item]))
        self.assertIn('data-release-count="1"', page)
        self.assertEqual(page.count('class="tag tag-latest"'), 2)
        self.assertNotIn("Download table", page)
        self.assertNotIn("Source links", page)
        win, mac = page.split('<section id="macos"')
        self.assertIn('id="preview-105"', win)
        self.assertIn('id="macos-v1.8.9"', mac)
        self.assertIn('id="macos-v1.8.9-beta.5"', mac)
        self.assertIn("Windows fixes", win)
        self.assertNotIn("Mac fixes", win)
        self.assertIn("Mac fixes", mac)
        self.assertNotIn("Windows fixes", mac)

    def test_combined_checks_notes_and_uses_real_download_tag(self):
        item = self.combined()
        for body in ["", item["body"].replace(">Mac<", ">Windows<"), item["body"].replace("- Mac fixes", "")]:
            with self.assertRaises(ValueError):
                sync.render_releases_html([dict(item, body=body)])
        old = (sync.DOCS_DIR / "mac.html").read_text()
        with tempfile.TemporaryDirectory() as tmp, patch.object(sync, "DOCS_DIR", Path(tmp)):
            page = Path(tmp) / "mac.html"
            page.write_text(old)
            with self.assertRaises(ValueError):
                sync.sync_mac_package([dict(item, assets=item["assets"][:-1])])
            self.assertEqual(page.read_text(), old)
            sync.sync_mac_package([item])
            updated = page.read_text()
            self.assertEqual(updated.count("/download/preview-105/YoriDesk-1.8.9-macos-arm64.dmg"), 2)
            self.assertIn("/tag/preview-105", updated)
            self.assertIn("3" * 64, updated)
            self.assertIn("DMG · 37.0 MB", updated)
            sync.sync_mac_package([item])
            self.assertEqual(page.read_text(), updated)

    def test_dmg_and_checksum_update_together(self):
        old = (sync.DOCS_DIR / "mac.html").read_text()
        filename = "YoriDesk-2.0.0-macos-arm64.dmg"
        with tempfile.TemporaryDirectory() as tmp, patch.object(sync, 'DOCS_DIR', Path(tmp)):
            page = Path(tmp) / "mac.html"
            page.write_text(old)
            with self.assertRaises(ValueError):
                sync.sync_mac_package(self.items)
            self.assertEqual(page.read_text(), old)
            self.items[1]["assets"] = [
                {"name": filename, "digest": "sha256:" + "4" * 64},
                {"name": filename + ".sha256"},
            ]
            sync.sync_mac_package(self.items)
            updated = page.read_text()
            self.assertEqual(updated.count(filename), 3)
            self.assertIn("4" * 64, updated)
            self.assertIn("<span data-mac-version>2.0.0</span>", updated)
            self.assertNotIn("2.1.0", updated)
            self.assertNotIn("-beta.", updated)
            self.items[0].update(prerelease=False, published_at="2026-12-15", assets=[
                {"name": "YoriDesk-2.1.0-beta.3-macos-arm64.dmg", "digest": "sha256:" + "7" * 64},
                {"name": "YoriDesk-2.1.0-beta.3-macos-arm64.dmg.sha256"},
            ])
            sync.sync_mac_package(self.items)
            promoted = page.read_text()
            self.assertIn("<span data-mac-version>2.1.0</span>", promoted)
            self.assertEqual(promoted.count("YoriDesk-2.1.0-beta.3-macos-arm64.dmg"), 3)
            self.assertIn("7" * 64, promoted)
            self.assertNotIn("2.1.0 Beta", promoted)
