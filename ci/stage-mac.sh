#!/usr/bin/env bash
# Attach only the two verified Mac assets. Leave publication to the maintainer.
set -euo pipefail
[[ "$TAG" =~ ^preview-[0-9]+$ && "$MAC_RUN" =~ ^[0-9]+$ ]]
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
repo="repos/$GH_REPO"
gh api "$repo/actions/runs/$MAC_RUN" > run.json
sha=$(gh api "$repo/git/ref/tags/$TAG" --jq '.object.sha')
jq -e --arg repo "$GH_REPO" --arg sha "$sha" '
  .head_repository.full_name == $repo and .head_sha == $sha and
  .path == ".github/workflows/macos.yml" and .conclusion == "success" and
  (.head_branch == "beta/macos-arm64" or .head_branch == "main") and
  (.event == "push" or .event == "workflow_dispatch")' run.json >/dev/null
gh api "$repo/releases/tags/$TAG" > release.json
jq -e '.prerelease and (.draft | not) and
  (["YoriDesk-Setup.exe", "yori-update.txt", "yori-update.sigstore.json", "yori-version.txt"] - [.assets[].name] == [])' release.json >/dev/null
gh release download "$TAG" --pattern yori-version.txt
version=$(cat yori-version.txt)
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ "$version" == "$(gh api "$repo/contents/VERSION?ref=$sha" --jq .content | base64 -d)" ]]
gh run download "$MAC_RUN" -n YoriDesk-Mac-Apple-Silicon -D mac
image="YoriDesk-$version-macos-arm64.dmg"
cd mac
[[ -s "$image" && -f "$image.sha256" && ! -L "$image" && ! -L "$image.sha256" ]]
sha256sum "$image" | cmp - "$image.sha256"
for file in "$image" "$image.sha256"; do
  digest="sha256:$(sha256sum "$file" | cut -d' ' -f1)"
  if ! jq -e --arg name "$file" 'any(.assets[]; .name == $name)' ../release.json >/dev/null; then
    gh release upload "$TAG" "$file"
  fi
  gh api "$repo/releases/tags/$TAG" | jq -e --arg name "$file" --arg hash "$digest" \
    '.prerelease and any(.assets[]; .name == $name and .digest == $hash)' >/dev/null
  echo "$TAG $sha $file $digest"
done
