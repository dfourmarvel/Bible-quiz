/**
 * Generate PWA app icons (192px & 512px PNG) from an inline SVG using sharp.
 * Run once with: node scripts/generate-icons.js
 * Outputs to assets/images/ (icon-192.png, icon-512.png) to match manifest.json.
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const outDir = path.resolve(__dirname, '..', 'assets', 'images');
fs.mkdirSync(outDir, { recursive: true });

/* Indigo rounded-square badge with an open book (the Bible Quiz motif). */
const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#818cf8"/>
      <stop offset="1" stop-color="#4f46e5"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <!-- open book -->
  <path d="M256 168 C 216 144, 152 144, 120 160 L 120 356 C 152 340, 216 340, 256 364 C 296 340, 360 340, 392 356 L 392 160 C 360 144, 296 144, 256 168 Z"
        fill="#ffffff"/>
  <path d="M256 168 L 256 364" stroke="#c7d2fe" stroke-width="10" fill="none"/>
</svg>
`;

async function build() {
  const buffer = Buffer.from(svg);
  await Promise.all([
    sharp(buffer).resize(192, 192).png().toFile(path.join(outDir, 'icon-192.png')),
    sharp(buffer).resize(512, 512).png().toFile(path.join(outDir, 'icon-512.png')),
  ]);
  console.log('Generated icon-192.png and icon-512.png in', outDir);
}

build().catch(err => {
  console.error('Icon generation failed:', err);
  process.exit(1);
});
