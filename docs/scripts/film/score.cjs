const fs = require('fs');
const sr = 48000,
  dt = 1 / sr,
  b = Buffer.alloc(sr * 23 * 2 * 2),
  a = new Float32Array(sr * 23 * 2);
let seed = 171,
  rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
const f = (n) => 440 * 2 ** ((n - 69) / 12);
function add(t, d, pan, fn) {
  for (let i = 0, l = Math.floor(t * sr) * 2; i < sr * d && l + 2 < a.length; i++, l += 2) {
    const v = fn(i / sr) * Math.min(1, (sr * d - i) / 300);
    a[l] += v * (1 - pan);
    a[l + 1] += v * (1 + pan);
  }
}
const tw = Math.PI * 2;
function tone(t, n, v = 0.16, s = 0.34, pan = 0) {
  const w = f(n) * tw;
  add(t, s * 6, pan, (x) => {
    const env = Math.min(x / 0.009, 1) * Math.exp(-x / s);
    return (
      v *
      env *
      (Math.sin(w * x + 0.5 * Math.sin(w * 2 * x) * Math.exp(-x * 26)) +
        0.17 * Math.sin(w * 2.002 * x) * Math.exp(-x * 3) +
        0.05 * Math.sin(w * 3 * x))
    );
  });
}
function tick(t, vol) {
  let last = 0;
  add(t, 0.09, rand() * 0.35, (x) => {
    const k = rand(),
      v = k - last;
    last = k;
    return v * vol * Math.exp(-x * 65);
  });
}
const chords = [
  [38, 57, 61, 64, 66],
  [33, 56, 59, 61, 64],
  [35, 54, 57, 61, 62],
  [31, 55, 59, 62, 66],
];
const lead = [
  [76, 73, 69, 71],
  [73, 68, 69, 76],
  [78, 76, 73, 69],
  [71, 74, 71, 69],
  [76, 81, 80, 76],
  [76, 73, 71, 69],
  [73, 74, 78, 76],
  [74, 71, 69, 66],
  [69, 73, 76, 81],
  [80, 76, 73, 69],
  [71, 73, 74, 78],
];
for (let k = 0; k < 11; k++) {
  const t = 2 * k,
    c = chords[k % 4];
  tone(t, c[0], 0.19, 0.58);
  tone(t + 1.25, c[0] + 12, 0.078, 0.25);
  for (let q = 1; q < c.length; q++) tone(t + 0.013 * (q - 1), c[q], 0.072, 0.65, (q - 3) * 0.16);
  [0, 0.75, 1, 1.5].forEach((offset, q) =>
    tone(t + offset, lead[k][q], 0.092 * (q ? 1 : 1.26), 0.195, (q - 1.7) * 0.085),
  );
  for (let i = 0; i < 8; i++) tick(t + 0.25 * i, i % 2 ? 0.024 : 0.008);
  for (let d of [0, 1])
    add(
      t + d,
      0.21,
      0,
      (x) =>
        0.158 *
        Math.min(1, x / 0.003) *
        Math.sin(tw * (56 * x + 1.47 * (1 - Math.exp(-45 * x)))) *
        Math.exp(-19 * x),
    );
  for (let d of [0.5, 1.5]) {
    let v = 0;
    add(t + d, 0.16, 0, (x) => {
      v = 0.8 * v + rand() * 0.2;
      return v * 0.25 * Math.exp(-x * 28);
    });
  }
}
for (const [t, n] of [
  [3, 81],
  [8, 83],
  [13, 81],
  [14.16, 85],
  [15.64, 88],
  [17.08, 85],
  [17.25, 90],
  [19, 81],
  [22, 81],
]) {
  tone(t, n, 0.135, 0.11);
  tone(t + 0.026, n + 12, 0.028, 0.16);
}
[38, 57, 61, 64, 69, 74].forEach((n, i) => tone(22 + i * 0.012, n, 0.12, 0.4));
for (let l = a.length - 1; l >= 0; l--) {
  const gain = Math.min(1, (a.length - l) / (sr * 1.12));
  const v = a[l] + 0.15 * (a[l - 31200] || 0);
  b.writeInt16LE(Math.round(32766 * Math.tanh(v * 1.25) * gain), l * 2);
}
module.exports = b;
