// optimize-board.js
// Produces responsive, web-friendly versions of the game board image at two
// widths (600px for phones, 1200px for desktop/high-DPI), each in WebP
// (primary) and PNG (fallback):
//   bible_snakes_and_ladders_board-600.webp   / -600.png
//   bible_snakes_and_ladders_board-1200.webp  / -1200.png
// The source is a 2000x2465 PNG. Every output keeps the exact aspect ratio so
// the percentage-based token positions stay correct.
//
// Run with: node scripts/optimize-board.js   (requires the `sharp` devDependency)

const sharp = require('sharp');
const path = require('path');

const IMAGES_DIR = path.resolve('assets', 'images');
const src = path.join(IMAGES_DIR, 'bible_snakes_and_ladders_board.png');
const BASENAME = 'bible_snakes_and_ladders_board';

const WIDTHS = [600, 1200];

(async () => {
  try {
    for (const width of WIDTHS) {
      const webpOut = path.join(IMAGES_DIR, `${BASENAME}-${width}.webp`);
      const pngOut = path.join(IMAGES_DIR, `${BASENAME}-${width}.png`);

      await sharp(src).resize({ width }).webp({ quality: 82 }).toFile(webpOut);
      console.log('Created WebP:', path.relative(process.cwd(), webpOut));

      await sharp(src)
        .resize({ width })
        .png({ quality: 90, compressionLevel: 9 })
        .toFile(pngOut);
      console.log('Created PNG fallback:', path.relative(process.cwd(), pngOut));
    }
  } catch (err) {
    console.error('Optimization error:', err);
    process.exit(1);
  }
})();
