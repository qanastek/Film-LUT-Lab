/* Film LUT Lab — colour worker.
   Pipeline per pixel: linear Rec.2020 (= F-Gamut) from LibRaw
   → white-balance trim + exposure → optional highlight stretch
   → [F-Gamut C matrix for F-Log2 C] → F-Log / F-Log2 encoding → 3D LUT (tetrahedral). */
'use strict';

const CURVES = {
  flog:  { a: 0.555556, b: 0.009468, c: 0.344676, d: 0.790453, e: 8.735631, f: 0.092864, cut1: 0.00089 },
  flog2: { a: 5.555556, b: 0.064829, c: 0.245281, d: 0.384316, e: 8.799461, f: 0.092864, cut1: 0.000889 },
};
CURVES.flog2c = CURVES.flog2;
// Leica L-Log (L-Log Reference Manual): c*log10(a*x + b) + d above x = 0.006, e*x + f below; BT.2020 primaries.
CURVES.llog = { a: 1.3, b: 0.0115, c: 0.27, d: 0.6, e: 8, f: 0.09, cut1: 0.006 };
// ARRI LogC3 (EI 800), ARRI Wide Gamut 3.
CURVES.logc3 = { a: 5.555556, b: 0.052272, c: 0.247190, d: 0.385537, e: 5.367655, f: 0.092809, cut1: 0.010591 };
// Cineon (Kodak, 300 code values per decade, black 95 / white 685 of 1023), linear below 0; Rec.709 primaries.
CURVES.cineon = { a: 0.9892022483767229, b: 0.0107977516232771, c: 0.2932551319648094, d: 0.6695992179863147, e: 11.667604351746634, f: 0.09286412512218964, cut1: 0 };
const M_709 = [1.6604910021084345, -0.5876411387885495, -0.07284986331988474, -0.12455047452159074, 1.1328998971259603, -0.008349422604369282, -0.018150763354905303, -0.10057889800800739, 1.1187296613629127];
const M_AWG3 = [1.012798203539553, -0.07404460834541268, 0.06124646985145213,
                -0.040722394194999664, 0.85968175578114, 0.18104004054151937,
                -0.004824719706101513, 0.07448893357342924, 0.930334457865195];
// Rec.2020 → F-Gamut C (F-Gamut itself has Rec.2020 primaries).
const M_FGC = [0.8058867659740215, 0.15692247060213738, 0.03719076342384114,
               0.04450034010388333, 0.854467963451498, 0.10103169644461875,
               0, 0.02577704720387879, 0.9742229527961211];
const BASE_EV = 0.5;          // puts camera-metered mid-grey near 0.18 scene-linear
const KNEE = Math.log2(0.18) + 1.5, KNEE_W = 0.5;
const PREVIEW_MAX = 2000, THUMB_MAX = 300;

const luts = new Map();       // key → {N, d:Float32Array, min, isc, log, white}
const imgs = new Map();       // fid → {w,h,d, tw,th,td}
const order = [];

function enc(x, k) { return x >= k.cut1 ? k.c * Math.log10(k.a * x + k.b) + k.d : k.e * x + k.f; }
function dec(v, k) { const cut2 = k.e * k.cut1 + k.f; return v >= cut2 ? (Math.pow(10, (v - k.d) / k.c) - k.b) / k.a : (v - k.f) / k.e; }

function parseCube(text) {
  let N = 0, d = null, n = 0, title = '';
  const min = [0, 0, 0], max = [1, 1, 1];
  let pos = 0;
  const len = text.length;
  while (pos < len) {
    let end = text.indexOf('\n', pos); if (end < 0) end = len;
    const line = text.slice(pos, end).trim(); pos = end + 1;
    if (!line || line[0] === '#') continue;
    const c = line.charCodeAt(0);
    if ((c >= 48 && c <= 57) || c === 45 || c === 46 || c === 43) {
      if (!d) throw new Error('data before LUT_3D_SIZE');
      const p = line.split(/\s+/);
      if (n + 3 > d.length) throw new Error('too many values');
      d[n++] = +p[0]; d[n++] = +p[1]; d[n++] = +p[2];
    } else {
      const p = line.split(/\s+/), k = p[0].toUpperCase();
      if (k === 'LUT_3D_SIZE') { N = parseInt(p[1], 10); if (!(N >= 2 && N <= 256)) throw new Error('bad size'); d = new Float32Array(N * N * N * 3); }
      else if (k === 'LUT_1D_SIZE') throw new Error('1D LUTs are not supported');
      else if (k === 'DOMAIN_MIN') for (let i = 0; i < 3; i++) min[i] = +p[i + 1];
      else if (k === 'DOMAIN_MAX') for (let i = 0; i < 3; i++) max[i] = +p[i + 1];
      else if (k === 'LUT_3D_INPUT_RANGE') { for (let i = 0; i < 3; i++) { min[i] = +p[1]; max[i] = +p[2]; } }
      else if (k === 'TITLE') title = line.slice(5).trim().replace(/^"|"$/g, '');
    }
  }
  if (!d) throw new Error('no LUT_3D_SIZE');
  if (n !== d.length) throw new Error('expected ' + d.length / 3 + ' rows, found ' + n / 3);
  return { N, d, min, max, title };
}

function makeLut(N, d, min, max, log) {
  const L = { N, d, min, isc: [0, 1, 2].map(i => 1 / ((max[i] - min[i]) || 1)), log, white: 16 };
  L.white = findWhite(L);
  return L;
}

const _o = new Float64Array(3);
function tetra(L, r, g, b, o) {
  const N1 = L.N - 1, d = L.d;
  r = (r - L.min[0]) * L.isc[0]; g = (g - L.min[1]) * L.isc[1]; b = (b - L.min[2]) * L.isc[2];
  r = r < 0 ? 0 : r > 1 ? N1 : r * N1;
  g = g < 0 ? 0 : g > 1 ? N1 : g * N1;
  b = b < 0 ? 0 : b > 1 ? N1 : b * N1;
  let r0 = r | 0, g0 = g | 0, b0 = b | 0;
  if (r0 >= N1) r0 = N1 - 1; if (g0 >= N1) g0 = N1 - 1; if (b0 >= N1) b0 = N1 - 1;
  const fr = r - r0, fg = g - g0, fb = b - b0;
  const sr = 3, sg = 3 * L.N, sb = sg * L.N;
  const c0 = r0 * sr + g0 * sg + b0 * sb, c3 = c0 + sr + sg + sb;
  let i1, i2, w0, w1, w2, w3;
  if (fr > fg) {
    if (fg > fb) { i1 = c0 + sr; i2 = c0 + sr + sg; w0 = 1 - fr; w1 = fr - fg; w2 = fg - fb; w3 = fb; }
    else if (fr > fb) { i1 = c0 + sr; i2 = c0 + sr + sb; w0 = 1 - fr; w1 = fr - fb; w2 = fb - fg; w3 = fg; }
    else { i1 = c0 + sb; i2 = c0 + sr + sb; w0 = 1 - fb; w1 = fb - fr; w2 = fr - fg; w3 = fg; }
  } else {
    if (fb > fg) { i1 = c0 + sb; i2 = c0 + sg + sb; w0 = 1 - fb; w1 = fb - fg; w2 = fg - fr; w3 = fr; }
    else if (fb > fr) { i1 = c0 + sg; i2 = c0 + sg + sb; w0 = 1 - fg; w1 = fg - fb; w2 = fb - fr; w3 = fr; }
    else { i1 = c0 + sg; i2 = c0 + sr + sg; w0 = 1 - fg; w1 = fg - fr; w2 = fr - fb; w3 = fb; }
  }
  o[0] = w0 * d[c0] + w1 * d[i1] + w2 * d[i2] + w3 * d[c3];
  o[1] = w0 * d[c0 + 1] + w1 * d[i1 + 1] + w2 * d[i2 + 1] + w3 * d[c3 + 1];
  o[2] = w0 * d[c0 + 2] + w1 * d[i1 + 2] + w2 * d[i2 + 2] + w3 * d[c3 + 2];
}

// Scene-linear level at which the LUT's neutral axis reaches its white.
function findWhite(L) {
  const k = CURVES[L.log] || CURVES.flog2, S = 512, ys = new Float64Array(S + 1);
  let maxY = 0;
  for (let i = 0; i <= S; i++) { const v = i / S; tetra(L, v, v, v, _o); ys[i] = (_o[0] + _o[1] + _o[2]) / 3; if (ys[i] > maxY) maxY = ys[i]; }
  if (maxY < 0.3) return 16;
  let i = 0; while (i < S && ys[i] < maxY * 0.985) i++;
  return Math.min(256, Math.max(1, dec(i / S, k)));
}

function params(s, L) {
  const k = Math.pow(2, BASE_EV + (+s.ev || 0));
  let gr = Math.pow(2, (s.temp || 0) / 200), gb = Math.pow(2, -(s.temp || 0) / 200), gg = Math.pow(2, -(s.tint || 0) / 200);
  const y = 0.2627 * gr + 0.6780 * gg + 0.0593 * gb; gr /= y; gg /= y; gb /= y;
  const tClip = Math.log2(k * Math.max(gr, gg, gb)), tWhite = Math.log2(L.white);
  const st = Math.max(0, Math.min(1, (s.hl ?? 100) / 100));
  let sl = 1;
  if (st > 0 && tClip > KNEE + 0.05 && tWhite > tClip) sl = 1 + st * ((tWhite - KNEE) / (tClip - KNEE) - 1);
  return { kr: k * gr, kg: k * gg, kb: k * gb, sl, lo: Math.pow(2, KNEE - KNEE_W), curve: CURVES[L.log] || CURVES.flog2, mat: L.log === 'flog2c' ? M_FGC : L.log === 'logc3' ? M_AWG3 : L.log === 'cineon' ? M_709 : null, L };
}

// mode 0: RGBA8 into out; mode 1: RGB16 into out (may be src itself)
function run(src, n, scale, P, out, mode) {
  const kr = P.kr * scale, kg = P.kg * scale, kb = P.kb * scale, sl1 = P.sl - 1, lo = P.lo;
  const K = P.curve, ka = K.a, kb2 = K.b, kc = K.c, kd = K.d, ke = K.e, kf = K.f, cut = K.cut1;
  const M = P.mat, L = P.L, o = _o;
  for (let i = 0, p = 0; i < n; i++, p += 3) {
    let r = src[p] * kr, g = src[p + 1] * kg, b = src[p + 2] * kb;
    if (sl1 > 0) {
      const m = r > g ? (r > b ? r : b) : (g > b ? g : b);
      if (m > lo) {
        const dd = Math.log2(m) - KNEE;
        let h; if (dd >= KNEE_W) h = dd; else { const u = dd + KNEE_W; h = u * u / (4 * KNEE_W); }
        const ratio = Math.pow(2, sl1 * h); r *= ratio; g *= ratio; b *= ratio;
      }
    }
    if (M) { const R = M[0] * r + M[1] * g + M[2] * b, G = M[3] * r + M[4] * g + M[5] * b, B = M[6] * r + M[7] * g + M[8] * b; r = R; g = G; b = B; }
    r = r >= cut ? kc * Math.log10(ka * r + kb2) + kd : ke * r + kf;
    g = g >= cut ? kc * Math.log10(ka * g + kb2) + kd : ke * g + kf;
    b = b >= cut ? kc * Math.log10(ka * b + kb2) + kd : ke * b + kf;
    tetra(L, r, g, b, o);
    if (mode === 0) { const q = i * 4; out[q] = o[0] * 255; out[q + 1] = o[1] * 255; out[q + 2] = o[2] * 255; out[q + 3] = 255; }  // Uint8ClampedArray rounds to nearest
    else {
      const a = o[0] < 0 ? 0 : o[0] > 1 ? 1 : o[0], c = o[1] < 0 ? 0 : o[1] > 1 ? 1 : o[1], e = o[2] < 0 ? 0 : o[2] > 1 ? 1 : o[2];
      out[p] = a * 65535 + 0.5; out[p + 1] = c * 65535 + 0.5; out[p + 2] = e * 65535 + 0.5;
    }
  }
}

function boxDown(src, w, h, f, scale) {
  const ow = Math.max(1, Math.floor(w / f)), oh = Math.max(1, Math.floor(h / f)), d = new Float32Array(ow * oh * 3), inv = scale / (f * f);
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < f; j++) { let p = ((y * f + j) * w + x * f) * 3; for (let i = 0; i < f; i++, p += 3) { r += src[p]; g += src[p + 1]; b += src[p + 2]; } }
    const o = (y * ow + x) * 3; d[o] = r * inv; d[o + 1] = g * inv; d[o + 2] = b * inv;
  }
  return { w: ow, h: oh, d };
}

function autoEV(t) {
  const k = Math.pow(2, BASE_EV); let s = 0, n = 0;
  for (let p = 0; p < t.d.length; p += 3) {
    const y = (0.2627 * t.d[p] + 0.678 * t.d[p + 1] + 0.0593 * t.d[p + 2]) * k;
    if (y > 1e-4) { s += Math.log(y); n++; }
  }
  if (!n) return 0;
  const ev = Math.log2(0.075 / Math.exp(s / n));
  return Math.round(Math.max(-2, Math.min(2, ev)) * 20) / 20;
}

/* ---------- TIFF / EXIF writing ---------- */
function exifEntries(x) {
  const ifd0 = [], ex = [];
  const A = (t, s) => s && ({ tag: t, type: 2, v: String(s).replace(/[^\x20-\x7e]/g, '') });
  const R = (t, num, den) => ({ tag: t, type: 5, v: [[Math.round(num), Math.round(den)]] });
  if (x.make) ifd0.push(A(271, x.make));
  if (x.model) ifd0.push(A(272, x.model));
  ifd0.push({ tag: 274, type: 3, v: [1] });
  ifd0.push(A(305, 'Film LUT Lab'));
  if (x.date) ifd0.push(A(306, x.date));
  if (x.shutter > 0) ex.push(x.shutter >= 1 ? R(33434, x.shutter * 10, 10) : R(33434, 1, 1 / x.shutter));
  if (x.aperture > 0) ex.push(R(33437, x.aperture * 10, 10));
  if (x.iso > 0) ex.push({ tag: 34855, type: 3, v: [Math.min(65535, Math.round(x.iso))] });
  if (x.date) { ex.push(A(36867, x.date)); ex.push(A(36868, x.date)); }
  if (x.focal > 0) ex.push(R(37386, x.focal * 10, 10));
  if (x.lens) ex.push(A(42036, x.lens));
  return { ifd0: ifd0.filter(Boolean), ex: ex.filter(Boolean) };
}

const TSIZE = { 2: 1, 3: 2, 4: 4, 5: 8 };
function encVal(e) {
  if (e.type === 2) { const s = e.v + '\0'; const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  const n = e.type === 5 ? e.v.length : e.v.length, b = new Uint8Array(n * TSIZE[e.type]), dv = new DataView(b.buffer);
  e.v.forEach((v, i) => {
    if (e.type === 3) dv.setUint16(i * 2, v, true);
    else if (e.type === 4) dv.setUint32(i * 4, v, true);
    else { dv.setUint32(i * 8, v[0], true); dv.setUint32(i * 8 + 4, Math.max(1, v[1]), true); }
  });
  return b;
}
// Builds a little-endian TIFF structure: header + IFD0 (+ Exif IFD). Entries with v === 'DATA' get the offset of trailing image data.
function buildTiff(ifd0, ex, dataLen) {
  const exPtr = ex.length ? { tag: 34665, type: 4, v: [0] } : null;
  const i0 = ifd0.concat(exPtr ? [exPtr] : []).sort((a, b) => a.tag - b.tag);
  const i1 = ex.slice().sort((a, b) => a.tag - b.tag);
  const vals0 = i0.map(e => e.v === 'DATA' ? null : encVal(e)), vals1 = i1.map(encVal);
  const ext = vs => vs.reduce((s, b) => s + (b && b.length > 4 ? (b.length + 1) & ~1 : 0), 0);
  const off0 = 8, size0 = 2 + 12 * i0.length + 4, dat0 = off0 + size0;
  const off1 = dat0 + ext(vals0), size1 = 2 + 12 * i1.length + 4, dat1 = off1 + size1;
  const end = ex.length ? dat1 + ext(vals1) : off1;
  const total = (end + 1) & ~1;
  const buf = new Uint8Array(total), dv = new DataView(buf.buffer);
  buf[0] = 0x49; buf[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, off0, true);
  function writeIFD(off, ents, vals, datOff) {
    dv.setUint16(off, ents.length, true); let p = off + 2, dp = datOff;
    ents.forEach((e, i) => {
      dv.setUint16(p, e.tag, true); dv.setUint16(p + 2, e.v === 'DATA' ? 4 : e.type, true);
      let b = vals[i];
      if (e === exPtr) b = encVal({ type: 4, v: [off1] });
      if (e.v === 'DATA') b = encVal({ type: 4, v: [total] });
      dv.setUint32(p + 4, e.type === 5 || e.type === 2 ? b.length / (e.type === 5 ? 8 : 1) : b.length / TSIZE[e.v === 'DATA' ? 4 : e.type], true);
      if (b.length <= 4) buf.set(b, p + 8); else { dv.setUint32(p + 8, dp, true); buf.set(b, dp); dp += (b.length + 1) & ~1; }
      p += 12;
    });
    dv.setUint32(p, 0, true);
  }
  writeIFD(off0, i0, vals0, dat0);
  if (ex.length) writeIFD(off1, i1, vals1, dat1);
  return buf;
}

function jpegWithExif(jpg, x) {
  const { ifd0, ex } = exifEntries(x);
  const tiff = buildTiff(ifd0, ex);
  const seg = new Uint8Array(4 + 6 + tiff.length);
  seg[0] = 0xff; seg[1] = 0xe1; seg[2] = ((seg.length - 2) >> 8) & 255; seg[3] = (seg.length - 2) & 255;
  seg.set([0x45, 0x78, 0x69, 0x66, 0, 0], 4); seg.set(tiff, 10);
  let at = 2;  // after SOI; skip JFIF APP0 if present
  if (jpg[2] === 0xff && jpg[3] === 0xe0) at = 4 + ((jpg[4] << 8) | jpg[5]);
  const out = new Uint8Array(jpg.length + seg.length);
  out.set(jpg.subarray(0, at), 0); out.set(seg, at); out.set(jpg.subarray(at), at + seg.length);
  return out;
}

function tiff16(w, h, rgb16, x) {
  const { ifd0, ex } = exifEntries(x);
  const tags = [
    { tag: 256, type: 4, v: [w] }, { tag: 257, type: 4, v: [h] }, { tag: 258, type: 3, v: [16, 16, 16] },
    { tag: 259, type: 3, v: [1] }, { tag: 262, type: 3, v: [2] }, { tag: 273, type: 4, v: 'DATA' },
    { tag: 277, type: 3, v: [3] }, { tag: 278, type: 4, v: [h] }, { tag: 279, type: 4, v: [w * h * 6] },
    { tag: 282, type: 5, v: [[300, 1]] }, { tag: 283, type: 5, v: [[300, 1]] }, { tag: 284, type: 3, v: [1] }, { tag: 296, type: 3, v: [2] },
  ].concat(ifd0);
  const head = buildTiff(tags, ex);
  return new Blob([head, new Uint8Array(rgb16.buffer, rgb16.byteOffset, w * h * 6)], { type: 'image/tiff' });
}

/* ---------- messages ---------- */
const handlers = {
  addLuts(m) {
    const res = [];
    for (const it of m.items) {
      try {
        const c = parseCube(it.text);
        const L = makeLut(c.N, c.d, c.min, c.max, it.log);
        luts.set(it.key, L);
        const q = new Uint16Array(c.d.length);
        for (let i = 0; i < q.length; i++) { const v = (c.d[i] + 0.25) / 1.5; q[i] = Math.max(0, Math.min(65535, Math.round(v * 65535))); }
        res.push({ key: it.key, ok: true, N: c.N, title: c.title, min: c.min, max: c.max, q });
      } catch (e) { res.push({ key: it.key, ok: false, err: String(e.message || e) }); }
    }
    return { res, transfer: res.filter(r => r.q).map(r => r.q.buffer) };
  },
  restoreLuts(m) {
    for (const it of m.items) {
      const d = new Float32Array(it.q.length);
      for (let i = 0; i < d.length; i++) d[i] = it.q[i] / 65535 * 1.5 - 0.25;
      luts.set(it.key, makeLut(it.N, d, it.min, it.max, it.log));
    }
    return {};
  },
  setLog(m) { const L = luts.get(m.key); if (L) { L.log = m.log; L.white = findWhite(L); } return {}; },
  dropLuts(m) { for (const k of m.keys) luts.delete(k); return {}; },
  img(m) {
    const f = Math.max(1, Math.ceil(Math.max(m.w, m.h) / PREVIEW_MAX));
    const p = boxDown(m.data, m.w, m.h, f, 1 / 65535);
    const ft = Math.max(1, Math.ceil(Math.max(p.w, p.h) / THUMB_MAX));
    const t = boxDown(p.d, p.w, p.h, ft, 1);
    imgs.set(m.fid, { w: p.w, h: p.h, d: p.d, tw: t.w, th: t.h, td: t.d });
    order.push(m.fid);
    while (order.length > 6) imgs.delete(order.shift());
    return { pw: p.w, ph: p.h, auto: autoEV(t) };
  },
  has(m) { return { has: imgs.has(m.fid) }; },
  render(m) {
    const im = imgs.get(m.fid), L = luts.get(m.key);
    if (!im) throw new Error('image not loaded');
    if (!L) throw new Error('LUT not loaded');
    const out = new Uint8ClampedArray(im.w * im.h * 4);
    run(im.d, im.w * im.h, 1, params(m.s, L), out, 0);
    return { w: im.w, h: im.h, px: out, transfer: [out.buffer] };
  },
  strip(m) {
    const im = imgs.get(m.fid); if (!im) throw new Error('image not loaded');
    const list = [], tr = [];
    for (const key of m.keys) {
      const L = luts.get(key); if (!L) continue;
      const out = new Uint8ClampedArray(im.tw * im.th * 4);
      run(im.td, im.tw * im.th, 1, params(m.s, L), out, 0);
      list.push({ key, px: out }); tr.push(out.buffer);
    }
    return { w: im.tw, h: im.th, list, transfer: tr };
  },
  pick(m) {
    const im = imgs.get(m.fid); if (!im) throw new Error('image not loaded');
    let r = 0, g = 0, b = 0, n = 0;
    const cx = Math.round(m.x * (im.w - 1)), cy = Math.round(m.y * (im.h - 1));
    for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) {
      if (x < 0 || y < 0 || x >= im.w || y >= im.h) continue;
      const p = (y * im.w + x) * 3; r += im.d[p]; g += im.d[p + 1]; b += im.d[p + 2]; n++;
    }
    if (!n || r <= 0 || g <= 0 || b <= 0) throw new Error('Pick a lighter neutral area');
    const lr = Math.log2(r / n), lg = Math.log2(g / n), lb = Math.log2(b / n);
    const clamp = v => Math.max(-200, Math.min(200, Math.round(v)));
    return { temp: clamp(200 * (lb - lr) / 2), tint: clamp(200 * (lg - (lr + lb) / 2)) };
  },
  async export(m) {
    const Ps = m.keys.map((k) => { const L = luts.get(k); if (!L) throw new Error('LUT not loaded'); return params(m.s, L); });
    let w = m.w, h = m.h, src = m.data, scale = 1 / 65535;
    const f = m.maxEdge ? Math.max(1, Math.round(Math.max(w, h) / m.maxEdge)) : 1;
    if (f > 1) { const dn = boxDown(src, w, h, f, 1 / 65535); w = dn.w; h = dn.h; src = dn.d; scale = 1; }
    m.data = null;
    const out = [];
    for (let i = 0; i < Ps.length; i++) {
      const last = i === Ps.length - 1;
      if (m.fmt === 'tif') {
        const o = last && src instanceof Uint16Array ? src : new Uint16Array(w * h * 3);
        run(src, w * h, scale, Ps[i], o, 1);
        out.push({ key: m.keys[i], blob: tiff16(w, h, o, m.exif) });
      } else {
        const rgba = new Uint8ClampedArray(w * h * 4);
        run(src, w * h, scale, Ps[i], rgba, 0);
        const cv = new OffscreenCanvas(w, h);
        cv.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
        const jb = await cv.convertToBlob({ type: 'image/jpeg', quality: m.q });
        out.push({ key: m.keys[i], blob: new Blob([jpegWithExif(new Uint8Array(await jb.arrayBuffer()), m.exif)], { type: 'image/jpeg' }) });
      }
    }
    return { out, w, h };
  },
};

self.onmessage = async (e) => {
  const m = e.data;
  try {
    const r = await handlers[m.type](m);
    const tr = r.transfer || []; delete r.transfer;
    self.postMessage({ id: m.id, ok: true, ...r }, tr);
  } catch (err) {
    self.postMessage({ id: m.id, ok: false, err: String((err && err.message) || err) });
  }
};
