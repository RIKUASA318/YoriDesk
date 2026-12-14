#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
node --test ./*.test.mjs
version="$(tr -d '\r\n' < ../VERSION)"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
ref=9aebdd25a1ce13be576b23e9e1095c2aad802ecb
mkdir -p .build dist
if [ ! -d .build/ferry/.git ]; then
  git init -q .build/ferry
  git -C .build/ferry fetch -q --depth 1 https://github.com/notryanfraser/ferry.git "$ref"
  git -C .build/ferry checkout -q --detach "$ref"
fi
test "$(git -C .build/ferry rev-parse HEAD)" = "$ref"
core=.build/ferry/core
git -C .build/ferry restore core/src/crypto/{handshake,keyexchange}.ts core/src/rendezvous/{client,messages}.ts core/src/session/{login,connect}.ts core/src/audio/player.ts core/src/video/{stream,pipeline,worker}.ts core/test/session.test.ts core/test/stub-peer.ts
git -C .build/ferry apply ../../approval.patch ../../audio.patch ../../streaming.patch
git -C .build/ferry apply ../../file-access.patch
git -C .build/ferry apply ../../direct.patch
npm ci --prefix "$core" --ignore-scripts --no-audit --no-fund
npm test --prefix "$core" -- session.test.ts video-stream.test.ts quality.test.ts
esbuild="$core/node_modules/.bin/esbuild"
"$esbuild" stream-check.mjs --alias:ferry-core="./$core/src/index.ts" --bundle --platform=node --format=esm --outfile=.build/stream-check.mjs \
  --banner:js="import { createRequire } from 'node:module';const require = createRequire(import.meta.url);"
node .build/stream-check.mjs
"$esbuild" control.js --define:CLIENT_VERSION=\"$version\" --alias:ferry-core="./$core/src/index.ts" --bundle --format=esm --minify --legal-comments=linked --outfile=dist/control.js
"$esbuild" "$core/src/video/worker.ts" --bundle --format=esm --minify --legal-comments=linked --outfile=dist/video-worker.js
cat style.css session-panels.css desktop.css > dist/style.css
cp pwa/devices.svg dist/devices.svg
cp ../branding/ReachLink.png dist/reach.png
cp .build/ferry/LICENSE dist/Ferry-LICENSE.txt
template=index.html
if [ "${1:-}" = "--public-demo" ]; then
  template=public-demo.html
fi
sed "s/@VERSION@/$version/g" "$template" >dist/index.html
# Never include the hosted install pages in a self-hosted build.
rm -rf dist/mobile dist/desktop
rm -f dist/route.js
if [ "$template" = public-demo.html ]; then
  node pwa/build.mjs
fi
"$esbuild" "$core/src/audio/worklet.ts" --format=esm --outfile=.build/worklet.mjs
node protect-pages.mjs "$@"
