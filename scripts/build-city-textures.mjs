// Packs assets-src/textures/<id>/{color,normal,arm}.jpg into one layer image pair per surface for the city's texture arrays.
// <n>c.jpg = colour with baked occlusion, <n>n.jpg = normal x, normal y, roughness. Layer order = LAYER_TEXTURES in src/world/layers.ts.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const root = path.resolve(import.meta.dirname, '..'), src = path.join(root, 'assets-src/textures'), out = path.join(root, 'public/textures/city'), S = 1024;
const ids = [...fs.readFileSync(path.join(root, 'src/world/layers.ts'), 'utf8').match(/LAYER_TEXTURES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
fs.mkdirSync(out, { recursive: true });
const raw = (f) => sharp(f).resize(S, S, { kernel: 'lanczos3' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
await Promise.all(ids.map(async (id, i) => {
  const d = path.join(src, id), [c, n, a] = await Promise.all(['color', 'normal', 'arm'].map((k) => raw(path.join(d, `${k}.jpg`))));
  const C = Buffer.alloc(S * S * 3), N = Buffer.alloc(S * S * 3);
  for (let p = 0; p < S * S * 3; p += 3) {
    const ao = 1 - 0.85 * (1 - a[p] / 255), g = ao ** (1 / 2.2); // occlusion is linear, the colour is gamma encoded
    for (let k = 0; k < 3; k++) C[p + k] = c[p + k] * g;
    N[p] = n[p]; N[p + 1] = n[p + 1]; N[p + 2] = a[p + 1];
  }
  const o = { raw: { width: S, height: S, channels: 3 } };
  await sharp(C, o).jpeg({ quality: 86, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(path.join(out, `${i}c.jpg`));
  await sharp(N, o).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toFile(path.join(out, `${i}n.jpg`));
}));
console.log(ids.length, 'layers', (fs.readdirSync(out).reduce((s, f) => s + fs.statSync(path.join(out, f)).size, 0) / 1e6).toFixed(1), 'MB');
