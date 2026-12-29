/**
 * Fonts with only what the site needs: the characters of English and Spanish, and the weights and
 * sizes that the styles use. Together they go from 128 to 58 kB, so text gets its font sooner.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import subset from 'subset-font';

const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
export const characters = `${ascii}\u00a0¡¿«»°·×ÁÉÍÓÚÜÑáéíóúüñ–—‘’“”…−√`;

const folder = new URL('../node_modules/.cache/fonts/', import.meta.url);

/** Writes the small version of a font from a package and returns where it is. */
export async function small(font, variationAxes) {
  const whole = await readFile(new URL(import.meta.resolve(font)));
  const file = new URL(basename(font), folder);
  await mkdir(folder, { recursive: true });
  await writeFile(file, await subset(whole, characters, { targetFormat: 'woff2', variationAxes }));
  return file;
}
