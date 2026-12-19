// Copies the game's libraries from node_modules into vendor/ so the game
// runs with no build step. Run with: npm run vendor
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  ['node_modules/three/build/three.module.js', 'vendor/three/three.module.js'],
  ['node_modules/three/build/three.core.js', 'vendor/three/three.core.js'],
  ['node_modules/three/LICENSE', 'vendor/three/LICENSE'],
  ['node_modules/lil-gui/dist/lil-gui.esm.js', 'vendor/lil-gui/lil-gui.esm.js'],
  ['node_modules/lil-gui/LICENSE.md', 'vendor/lil-gui/LICENSE.md'],
];
for (const [from, to] of files) {
  mkdirSync(dirname(join(root, to)), { recursive: true });
  copyFileSync(join(root, from), join(root, to));
  console.log(`copied ${to}`);
}
