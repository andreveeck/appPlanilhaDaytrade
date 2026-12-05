/**
 * Gera ícones PNG do manifest sem dependências (zlib nativo do Node).
 * Desenha um "gráfico" minimalista: fundo escuro + linha ascendente verde.
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

function crc32(buf) {
  let c;
  const table = crc32.table ?? (crc32.table = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c;
    }
    return t;
  })());
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(width, height, paint) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filtro: none
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = paint(x, y);
      const o = y * (width * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function makeIcon(size) {
  const bg = [11, 14, 18, 255];
  const green = [34, 197, 94, 255];
  const grid = [35, 42, 52, 255];
  // Pontos da linha (normalizados 0..1, y para cima).
  const pts = [
    [0.1, 0.3],
    [0.3, 0.45],
    [0.45, 0.35],
    [0.6, 0.6],
    [0.75, 0.55],
    [0.9, 0.85],
  ];

  const onLine = (x, y) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const ax = x0 * size;
      const ay = size - y0 * size;
      const bx = x1 * size;
      const by = size - y1 * size;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      let t = ((x - ax) * dx + (y - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = ax + t * dx;
      const py = ay + t * dy;
      const dist = Math.hypot(x - px, y - py);
      if (dist <= size * 0.045) return true;
    }
    return false;
  };

  return png(size, size, (x, y) => {
    const border = size * 0.08;
    if (x < border || y < border || x >= size - border || y >= size - border) return [0, 0, 0, 0];
    const gridStep = size / 6;
    const isGrid = x % gridStep < size * 0.012 || y % gridStep < size * 0.012;
    if (onLine(x, y)) return green;
    if (isGrid) return grid;
    return bg;
  });
}

const outDir = path.join(process.cwd(), "public", "icons");
mkdirSync(outDir, { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(path.join(outDir, `icon-${size}.png`), makeIcon(size));
  console.log(`[icons] icon-${size}.png ok`);
}
