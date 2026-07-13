// optimize-board.js
// Produces optimized, web-friendly versions of the game board image:
//   - a 1200px-wide WebP (primary, ~10x smaller than the source PNG)
//   - a 1200px-wide PNG fallback for browsers without WebP support
// The source is a 2000x2465 PNG; 1200px is ample for the board's on-screen
// size (~800px, 2x for high-DPI) and keeps the exact aspect ratio so the
// percentage-based token positions stay correct.
//
// Run with: node scripts/optimize-board.js   (requires the `sharp` devDependency)

const sharp = require('sharp');
const path = require('path');

const IMAGES_DIR = path.resolve('assets', 'images');
const src = path.join(IMAGES_DIR, 'bible_snakes_and_ladders_board.png');
const outWebp = path.join(IMAGES_DIR, 'bible_snakes_and_ladders_board.webp');
const outPng = path.join(IMAGES_DIR, 'bible_snakes_and_ladders_board-1200.png');

const TARGET_WIDTH = 1200;

(async () => {
  try {
    await sharp(src)
      .resize({ width: TARGET_WIDTH })
      .webp({ quality: 82 })
      .toFile(outWebp);
    console.log('Created WebP:', path.relative(process.cwd(), outWebp));

    await sharp(src)
      .resize({ width: TARGET_WIDTH })
      .png({ quality: 90, compressionLevel: 9 })
      .toFile(outPng);
    console.log('Created PNG fallback:', path.relative(process.cwd(), outPng));
  } catch (err) {
    console.error('Optimization error:', err);
    process.exit(1);
  }
})();
