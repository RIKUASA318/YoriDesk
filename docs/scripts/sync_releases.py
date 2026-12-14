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
    # GitHub can list a pinned older release first even after /latest changes.
    return sorted(
        (r for r in releases if not r.get("draft")),
        key=lambda r: r.get("published_at") or r.get("created_at") or "",
        reverse=True,
    )


def stable_releases(releases: list[dict]) -> list[dict]:
    # Promoted Windows builds keep their preview-N tags, even after release.
    return newest_first([r for r in releases if not r.get("prerelease")])


def group_rebuilds(releases: list[dict]) -> tuple[list[dict], dict[str, list[str]]]:
    """Keep the newest stable Windows build per version and all its bookmarks."""
    visible: list[dict] = []
    newest: dict[str, str] = {}
    aliases: dict[str, list[str]] = {}
    for release in stable_releases(releases):
        name = release.get("name") or ""
        tag = release.get("tag_name") or ""
        if (re.fullmatch(r"preview-\d+", tag)
                and re.fullmatch(r"YoriDesk \d+\.\d+\.\d+", name)):
            if name in newest:
                aliases.setdefault(newest[name], []).append(tag)
                continue
            newest[name] = tag
        visible.append(release)
    return visible, aliases


def render_platform(visible: list[dict], aliases: dict[str, list[str]]) -> tuple[str, str]:
    cards: list[str] = []
    recent_toc: list[str] = []
    for idx, rel in enumerate(visible):
        tag = rel.get("tag_name", "")
        title = normalize_brand(rel.get("name") or tag, is_title=True)
        published = (rel.get("published_at") or rel.get("created_at") or "")[:10]

        if idx < 8:
            recent_toc.append(f'        <li><a href="#{html.escape(tag)}">{html.escape(title)}</a></li>')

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
    visible, aliases = group_rebuilds(releases)
    switch, navigation, sections = [], [], []
    for key, label in (("windows", "Windows"), ("macos", "Mac")):
        group = [r for r in visible if platform(r) == key]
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
      <p data-release-count="{len(visible)}">共收录 {len(visible)} 个正式版，自动同步自 GitHub Releases。</p>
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
  <script src="releases.js"></script>\n  <script src="i18n.js?v=1.8.9-stable"></script>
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
    """Update the beta download, its checksum and release link as one unit."""
    page = DOCS_DIR / "mac.html"
    for rel in newest_first(releases):
        tag = rel.get("tag_name", "")
        match = re.fullmatch(r"macos-v(\d+\.\d+\.\d+)-beta\.(\d+)", tag)
        if not match:
            continue
        version, build = match.groups()
        filename = f"YoriDesk-{version}-beta.{build}-macos-arm64.dmg"
        assets = {a["name"]: a for a in rel.get("assets", [])}
        digest = assets.get(filename, {}).get("digest") or ""
        if filename + ".sha256" not in assets or not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
            raise ValueError(f"Missing Mac image, checksum or SHA-256 for {tag}")
        content = page.read_text(encoding="utf-8")
        substitutions = (
            (r"macos-v\d+\.\d+\.\d+-beta\.\d+", tag, 3),
            (r"YoriDesk-\d+\.\d+\.\d+-beta\.\d+-macos-arm64\.dmg", filename, 3),
            (r'<span class="mac-beta">[^<>]+</span>',
             f'<span class="mac-beta">{version} Beta {build}</span>', 1),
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
