"""Generate docs/releases.html and sync the latest release pill in docs/index.html."""
from pathlib import Path
import argparse
import html
import json
import os
import re
import urllib.request
from urllib.parse import urlsplit

REPO = os.environ.get("GITHUB_REPOSITORY", "RIKUASA318/YoriDesk")
DOCS_DIR = Path(__file__).resolve().parents[1]


def fetch_releases(input_path: str | None) -> list[dict]:
    if input_path:
        return json.loads(Path(input_path).read_text(encoding="utf-8"))
    releases: list[dict] = []
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    page = 1
    while True:
        url = f"https://api.github.com/repos/{REPO}/releases?per_page=100&page={page}"
        headers = {
            "Accept": "application/vnd.github+json",
            "User-Agent": "YoriDesk-Pages-Sync",
        }
        if token:
            headers["Authorization"] = f"Bearer {token}"
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=30) as resp:
            batch = json.loads(resp.read().decode("utf-8"))
        if not batch:
            break
        releases.extend(batch)
        if len(batch) < 100:
            break
        page += 1
    return releases


def normalize_brand(text: str, *, is_title: bool = False) -> str:
    text = text.replace("Windows x64 安装包为 ReachDesk.exe。", "")
    text = text.replace("Windows x64 安装包为 YoriDesk-Setup.exe。", "")
    text = text.replace("ReachDesk.exe", "YoriDesk 安装包")
    text = text.replace("ReachRemote-Setup.exe", "YoriDesk 安装包")
    text = text.replace("ReachRemote", "YoriDesk")
    text = text.replace("ReachDesk", "YoriDesk")
    text = text.replace("Reach 远程", "YoriDesk" if is_title else "Yori 远程")
    text = re.sub(r"\bReach\b", "YoriDesk", text)
    return text.strip()


def normalize_url(url: str) -> str:
    if url.rstrip("/") == "https://rikuasa318.github.io/YoriDesk/web-demo":
        return "web-demo/"
    if url.startswith("https://reach-remote.dicedclef4.chatgpt.site/web-demo"):
        return "web-demo/"
    if url.startswith("https://reach-remote.dicedclef4.chatgpt.site"):
        return "index.html"
    if "ReachDesktop/releases/latest/download/ReachRemote-Setup.exe" in url:
        return f"https://github.com/{REPO}/releases/latest/download/YoriDesk-Setup.exe"
    return url


def render_inline(text: str) -> str:
    links: list[tuple[str, str]] = []

    def stash_link(match: re.Match[str]) -> str:
        label = normalize_brand(match.group(1))
        url = normalize_url(match.group(2))
        if url not in ("index.html", "web-demo/"):
            try:
                parsed = urlsplit(url)
                if parsed.scheme != "https" or not parsed.hostname:
                    return label
            except ValueError:
                return label
        # Use the current navigation label without rewriting historical notes.
        if url == "web-demo/" and label == "网页控制（公测）":
            label = "网页控制"
        idx = len(links)
        links.append((label, url))
        return f"__MDLINK_{idx}__"

    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", stash_link, text)
    text = normalize_brand(text)
    escaped = html.escape(text)
    escaped = re.sub(r"`([^`]+)`", r"<code>\1</code>", escaped)
    escaped = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", escaped)
    for idx, (label, url) in enumerate(links):
        attrs = ' target="_blank" rel="noopener"' if url.startswith("http") else ""
        anchor = f'<a href="{html.escape(url, quote=True)}"{attrs}>{html.escape(label)}</a>'
        escaped = escaped.replace(f"__MDLINK_{idx}__", anchor)
    return escaped


def render_body(body: str) -> str:
    lines = [line.rstrip() for line in (body or "").splitlines()]
    chunks: list[str] = []
    bullets: list[str] = []

    def flush_bullets() -> None:
        if bullets:
            items = "".join(f"<li>{render_inline(item)}</li>" for item in bullets)
            chunks.append(f"<ul>{items}</ul>")
            bullets.clear()

    for line in lines:
        stripped = line.strip()
        if not stripped:
            flush_bullets()
            continue
        if stripped.startswith(("- ", "* ")):
            bullets.append(stripped[2:].strip())
        else:
            flush_bullets()
            chunks.append(f"<p>{render_inline(stripped)}</p>")
    flush_bullets()
    return "\n        ".join(chunks) if chunks else "<p>常规维护与稳定性更新。</p>"


def extract_version_label(release: dict) -> str:
    name = (release.get("name") or "").strip()
    match = re.search(r"v?([0-9]+\.[0-9]+\.[0-9]+)", name)
    if match:
        return f"v{match.group(1)} 正式版"
    return name or release.get("tag_name") or "最新正式版"


def platform(release: dict) -> str:
    return "macos" if release.get("tag_name", "").lower().startswith("macos-") else "windows"


def newest_first(releases: list[dict]) -> list[dict]:
    # GitHub's tag order can put preview-99 ahead of preview-105 on the same day.
    return sorted(
        (r for r in releases if not r.get("draft")),
        key=lambda r: r.get("published_at") or r.get("created_at") or "",
        reverse=True,
    )


def stable_releases(releases: list[dict]) -> list[dict]:
    # Promoted builds keep their original tags and asset URLs on both platforms.
    return newest_first([r for r in releases if not r.get("prerelease")])


def group_rebuilds(releases: list[dict]) -> tuple[list[dict], dict[str, list[str]]]:
    """Keep the newest stable Windows build per version and all its bookmarks."""
    visible: list[dict] = []
    newest: dict[str, str] = {}
    aliases: dict[str, list[str]] = {}
    for release in stable_releases(releases):
        name = release.get("name") or ""
        tag = release.get("tag_name") or ""
        windows = re.fullmatch(r"YoriDesk (?:for Windows )?(\d+\.\d+\.\d+)", name)
        if windows and re.fullmatch(r"preview-\d+", tag):
            version = windows.group(1)
            if version in newest:
                aliases.setdefault(newest[version], []).append(tag)
                continue
            newest[version] = tag
        visible.append(release)
    # Keep bookmarks for the retagged 1.8.8 and the superseded 1.8.9 build.
    for version, previous in (("1.8.8", "preview-99"), ("1.8.9", "preview-103")):
        current = newest.get(version)
        if current and current != previous and previous not in aliases.get(current, []):
            aliases.setdefault(current, []).append(previous)
    return visible, aliases


# Older Mac bookmarks used the source tag, before both installers shared a release.
MAC_BOOKMARKS = {"1.8.8": "macos-v1.8.8-beta.4", "1.8.9": "macos-v1.8.9-beta.5"}


def release_channels(releases: list[dict]) -> tuple[dict[str, list[dict]], dict[str, list[str]], int]:
    """Split combined GitHub releases for the two website tabs, counting each once."""
    visible, aliases = group_rebuilds(releases)
    groups = {"windows": [], "macos": []}
    shared = set()
    for rel in visible:
        tag = rel["tag_name"]
        if platform(rel) == "macos":
            groups["macos"].append(rel)
            continue
        if not any(a["name"].endswith(".dmg") for a in rel.get("assets", [])):
            groups["windows"].append(rel)
            continue

        # Only the two changelog sections belong on the website, not the download table.
        title = re.fullmatch(r"YoriDesk (\d+\.\d+\.\d+)", rel.get("name") or "")
        sections = re.findall(r"<details>\s*<summary>(Windows|Mac)</summary>\s*(.*?)\s*</details>",
                              rel.get("body") or "", re.S)
        notes = dict(sections)
        if not title or len(sections) != 2 or not notes.get("Windows") or not notes.get("Mac"):
            raise ValueError(f"Expected a version and separate Windows and Mac notes for {tag}")
        version = title.group(1)
        mac_id = f"macos-v{version}"
        shared.add(mac_id)
        if version in MAC_BOOKMARKS:
            aliases[mac_id] = [MAC_BOOKMARKS[version]]
        groups["windows"].append(dict(rel, name=f"YoriDesk for Windows {version}", body=notes["Windows"]))
        groups["macos"].append(dict(rel, name=f"YoriDesk for Mac {version}", body=notes["Mac"],
                                    tag_name=mac_id, download_tag=tag))

    # During migration the original Mac release can still be live.
    groups["macos"] = [r for r in groups["macos"] if "download_tag" in r
                       or r["tag_name"].split("-beta.")[0] not in shared]
    count = len(groups["windows"]) + len(groups["macos"]) - len(shared)
    return groups, aliases, count


def render_platform(visible: list[dict], aliases: dict[str, list[str]]) -> tuple[str, str]:
    cards: list[str] = []
    recent_toc: list[str] = []
    for idx, rel in enumerate(visible):
        tag = rel.get("tag_name", "")
        title = normalize_brand(rel.get("name") or tag, is_title=True)
        # Keep the platform in the heading when the sidebar scrolls out of view.
        short_title = re.sub(r"^YoriDesk for (Windows|Mac) (?=\d+\.)", "YoriDesk ", title)
        published = (rel.get("published_at") or rel.get("created_at") or "")[:10]

        if idx < 8:
            recent_toc.append(f'        <li><a href="#{html.escape(tag)}">{html.escape(short_title)}</a></li>')

        badge_html = ""
        if idx == 0:
            badge_html = '\n            <span class="tag tag-latest" data-i18n="rel.latestTag">最新正式版</span>'

        bookmarks = "".join(f'<span id="{html.escape(old)}"></span>' for old in aliases.get(tag, ()))
        cards.append(
            f"""      <article class="release-card" id="{html.escape(tag)}">{bookmarks}
        <div class="release-head">
          <div class="release-title">
            <h2>{html.escape(title)}</h2>{badge_html}
          </div>
          <span class="release-date">{html.escape(published)}</span>
        </div>
        <div class="release-body">
          {render_body(rel.get("body", ""))}
        </div>
      </article>"""
        )

    return "\n".join(recent_toc), "\n".join(cards)


def render_releases_html(releases: list[dict]) -> str:
    groups, aliases, count = release_channels(releases)
    switch, navigation, sections = [], [], []
    for key, label in (("windows", "Windows"), ("macos", "Mac")):
        group = groups[key]
        if group:
            toc, cards = render_platform(group, aliases)
        elif key == "macos" and any(platform(r) == key and not r.get("draft") for r in releases):
            # Keep the Mac tab and download link until the first stable release.
            toc = ""
            cards = """      <div class="doc-card">
        <h2 data-i18n="rel.macEmpty">暂无 Mac 正式版更新记录</h2>
        <a href="mac.html"><span data-i18n="mac.guide">Mac 下载与安装</span> →</a>
      </div>"""
        else:
            continue
        switch.append(f'<a href="#{key}" data-channel="{key}">{label}</a>')
        navigation.append(f'<ul data-list="{key}" aria-label="{label}">\n{toc}\n</ul>')
        sections.append(f'<section id="{key}" class="release-group" aria-label="{label}">\n{cards}\n</section>')

    return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>更新日志 · YoriDesk</title>
  <meta name="description" content="YoriDesk 更新日志，按 Windows 和 Mac 分别查看最新功能、安装要求和已知限制。">
  <link rel="icon" href="assets/favicon.ico">
  <link rel="stylesheet" href="style.css?v=1.8.9-105">
</head>
<body data-page="releases">
  <header class="site-header">
    <div class="container nav-inner">
      <a class="brand" href="index.html">
        <img src="assets/icon.png" alt="Yori 远程">
        <span data-i18n="brand.name">Yori 远程</span>
      </a>
      <nav class="nav-links" aria-label="主导航">
        <a href="guide.html" data-i18n="nav.guide">连接指南</a>
        <a href="faq.html" data-i18n="nav.faq">常见问题</a>
        <a class="active" aria-current="page" href="releases.html" data-i18n="nav.releases">更新日志</a>
      </nav>
    </div>
  </header>

  <section class="doc-top">
    <div class="container">
      <div class="breadcrumb"><a href="index.html" data-i18n="brand.name">Yori 远程</a><span>/</span><span data-i18n="nav.releases">更新日志</span></div>
      <h1 data-i18n="rel.h1">更新日志</h1>
      <p data-release-count="{count}">共收录 {count} 个正式版，自动同步自 GitHub Releases。</p>
    </div>
  </section>

  <main class="container doc-body">
    <aside class="doc-toc" aria-label="发布记录">
      <h2 data-i18n="rel.tocTitle">近期版本</h2>
      <div class="release-switch">{''.join(switch)}</div>
      {chr(10).join(navigation)}
      <p class="toc-note" data-i18n-html="rel.upgradeNote">
        <strong>如何升级客户端</strong><br>
        Windows 在「设置 → 关于」检查更新。Mac 请从下载页手动更新。<br>
        <a href="guide.html#update">查看升级说明 →</a>
      </p>
    </aside>

    <div class="doc-content">
{chr(10).join(sections)}
    </div>
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-bottom" style="padding-top: 0;">
        <span><span data-i18n="brand.name">Yori 远程</span> · <a href="index.html" data-i18n="common.home">返回首页</a> · <a href="guide.html" data-i18n="nav.guide">连接指南</a> · <a href="faq.html" data-i18n="nav.faq">常见问题</a> · <a href="https://github.com/{html.escape(REPO)}/releases" target="_blank" rel="noopener" data-i18n="common.allReleases">在 GitHub 查看全部发布</a></span>
        <div class="lang-switcher" role="group" aria-label="Language">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
          <button type="button" class="lang-btn" data-set-lang="zh-cn">简体中文</button>
          <button type="button" class="lang-btn" data-set-lang="ja">日本語</button>
          <button type="button" class="lang-btn" data-set-lang="en">English</button>
        </div>
      </div>
    </div>
  </footer>
  <script src="releases.js"></script>\n  <script src="i18n.js?v=1.8.9-mac"></script>
</body>
</html>
"""


def update_index_badge(releases: list[dict]) -> None:
    latest = next((r for r in stable_releases(releases) if platform(r) == "windows"), None)
    if not latest:
        return
    label = extract_version_label(latest)
    index_path = DOCS_DIR / "index.html"
    content = index_path.read_text(encoding="utf-8")
    pattern = re.compile(r"<!-- LATEST_BADGE_START -->.*?<!-- LATEST_BADGE_END -->", re.S)
    replacement = (
        "<!-- LATEST_BADGE_START -->\n"
        '        <a class="release-pill" href="releases.html">\n'
        '          <span class="dot" aria-hidden="true"></span>\n'
        f"          <span>{html.escape(label)}</span>\n"
        '          <span class="sep">|</span>\n'
        '          <span class="pill-link" data-i18n="hero.pillLink">更新日志 →</span>\n'
        "        </a>\n"
        "        <!-- LATEST_BADGE_END -->"
    )
    updated, count = pattern.subn(replacement, content, count=1)
    if count == 1:
        index_path.write_text(updated, encoding="utf-8")


def sync_mac_package(releases: list[dict]) -> None:
    """Update only from stable Mac releases, including promoted historical builds."""
    page = DOCS_DIR / "mac.html"
    groups, _, _ = release_channels(releases)
    for rel in groups["macos"]:
        tag = rel.get("download_tag", rel["tag_name"])
        match = re.fullmatch(r"macos-v(\d+\.\d+\.\d+)(?:-beta\.\d+)?", rel["tag_name"])
        if not match:
            continue
        if not re.fullmatch(r"preview-\d+|macos-v\d+\.\d+\.\d+(?:-beta\.\d+)?|v?\d+\.\d+\.\d+", tag):
            raise ValueError(f"Unsupported download tag {tag}")
        version = match.group(1)
        assets = {a["name"]: a for a in rel.get("assets", [])}
        filename = f"YoriDesk-{version}-macos-arm64.dmg"
        if filename not in assets and "download_tag" not in rel:
            filename = f"YoriDesk-{tag.removeprefix('macos-v')}-macos-arm64.dmg"
        digest = assets.get(filename, {}).get("digest") or ""
        if filename + ".sha256" not in assets or not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
            raise ValueError(f"Missing Mac image, checksum or SHA-256 for {tag}")
        content = page.read_text(encoding="utf-8")
        size = assets[filename].get("size")
        if isinstance(size, int) and size > 0:
            content = re.sub(r"DMG · [0-9.]+ MB", f"DMG · {size / 1_000_000:.1f} MB", content)
        substitutions = (
            (r'(/releases/(?:tag|download)/)[^/"]+', rf"\g<1>{tag}", 3),
            (r"YoriDesk-\d+\.\d+\.\d+(?:-beta\.\d+)?-macos-arm64\.dmg", filename, 3),
            (r'<span data-mac-version>[^<>]+</span>', f'<span data-mac-version>{version}</span>', 1),
            (r"<code>[0-9a-f]{64}</code>", f"<code>{digest[7:]}</code>", 1),
        )
        for pattern, value, expected in substitutions:
            content, count = re.subn(pattern, value, content)
            if count != expected:
                raise ValueError(f"Unexpected mac.html template for {pattern}")
        page.write_text(content, encoding="utf-8")
        return


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", help="Optional local GitHub releases JSON file")
    args = parser.parse_args()
    releases = fetch_releases(args.input)
    (DOCS_DIR / "releases.html").write_text(render_releases_html(releases), encoding="utf-8")
    update_index_badge(releases)
    sync_mac_package(releases)
    print("Generated docs/releases.html")


if __name__ == "__main__":
    main()
