// Last build step. Only our two marked bootstrap scripts (routing and initial
// theme) need to run inline before styles load. All other scripts are files.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { WORKLET_SOURCE } from './.build/worklet.mjs';

const hosted = process.argv.includes('--public-demo');
const pages = hosted ? ['index.html', 'desktop/index.html', 'mobile/index.html'] : ['index.html'];
// Keep AudioWorklet on the same origin without enabling blob: script execution.
writeFileSync('dist/audio-worklet.js', WORKLET_SOURCE);
for (const file of pages) {
  const path = 'dist/' + file;
  const html = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  const hashes = Array.from(html.matchAll(/<script data-boot>([\s\S]*?)<\/script>/g),
    ([, body]) => "'sha256-" + createHash('sha256').update(body).digest('base64') + "'");
  const expected = hosted ? (file.startsWith('mobile/') ? 2 : 1) : 0;
  if (hashes.length !== expected || !html.includes('<meta charset="utf-8">')) {
    throw Error('Unexpected controller template in ' + file);
  }
  const policy = [
    "default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-src 'none'",
    "object-src 'none'", ["script-src 'self'", ...hashes].join(' '), "script-src-attr 'none'",
    "worker-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
    "font-src 'self'", "manifest-src 'self'",
    // Custom WSS gateways vary per user. connection-config.mjs validates the
    // chosen origin and maps only the two permitted services onto that origin.
    "connect-src 'self' wss:" + (hosted ? ' https://admin.rustdesk.com' : ''),
  ].join('; ');
  const guard = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">' +
    '\n  <style>html:not([data-controller]) body > * {display:none!important}</style>';
  writeFileSync(path, html.replace('<meta charset="utf-8">', '$&\n  ' + guard));
}
