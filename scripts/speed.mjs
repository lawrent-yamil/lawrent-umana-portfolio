/**
 * Keeps the site fast. It runs after every build and stops it, so a slow page is never published.
 * Sizes are in kB, compressed with brotli like the ones that Netlify sends.
 */
import { readdir, readFile } from 'node:fs/promises';
import { brotliCompressSync } from 'node:zlib';
import { characters } from './fonts.mjs';

/** What a page needs to show its text, and the scripts that start with it. */
const limits = { view: 80, scripts: 5 };

const folder = new URL('../dist/', import.meta.url);
const read = (path) => readFile(new URL(`.${path}`, folder));
const packed = /\.(woff2|webp|avif|png|jpe?g)$/;

async function weigh(path) {
  const file = await read(path);
  return (packed.test(path) ? file : brotliCompressSync(file)).length / 1000;
}

async function total(paths) {
  const sizes = await Promise.all([...new Set(paths)].map(weigh));
  return sizes.reduce((sum, size) => sum + size, 0);
}

/** Attributes of every tag with that name. */
function tags(html, name) {
  const found = [...html.matchAll(new RegExp(`<${name}\\s([^>]*)>`, 'g'))];
  return found.map(([, attributes]) => {
    const pairs = [...attributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)];
    return Object.fromEntries(pairs.map(([, key, value = '']) => [key, value]));
  });
}

/** A script and the ones it imports at once. What it asks for later does not count. */
async function withImports(path) {
  const code = String(await read(path));
  const imports = [...code.matchAll(/\bimport\s*(?:[^"'()]*\bfrom\s*)?["'](\.[^"']+)["']/g)];
  const paths = imports.map(([, file]) => new URL(file, `http://site${path}`).pathname);
  return [path, ...(await Promise.all(paths.map(withImports))).flat()];
}

async function review(path) {
  const html = String(await read(path));
  const links = tags(html, 'link');
  const images = tags(html, 'img');
  const scripts = tags(html, 'script').filter(({ src }) => src);

  const view = await total([
    path,
    ...links.filter(({ rel }) => rel === 'preload').map(({ href }) => href),
    ...images.filter(({ loading }) => loading !== 'lazy').map(({ src }) => src),
  ]);
  const start = await total((await Promise.all(scripts.map(({ src }) => withImports(src)))).flat());

  const free = (script) => script.type === 'module' || 'async' in script || 'defer' in script;
  const text = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
  const missing = [...new Set(text)].filter((sign) => sign > '~' && !characters.includes(sign));

  const checks = [
    [view > limits.view, `needs ${view.toFixed(1)} kB to show its text, over ${limits.view}`],
    [start > limits.scripts, `starts with ${start.toFixed(1)} kB of code, over ${limits.scripts}`],
    [links.some(({ rel }) => rel === 'stylesheet'), 'waits for a style sheet'],
    [!scripts.every(free), 'waits for a script'],
    [!images.every(({ width, height }) => width && height), 'has an image without its size'],
    [missing.length > 0, `has letters that scripts/fonts.mjs leaves out: ${missing.join(' ')}`],
  ];
  const problems = checks.filter(([found]) => found).map(([, problem]) => problem);
  return { path, view, start, problems };
}

const files = await readdir(folder, { recursive: true });
const pages = files
  .filter((file) => file.endsWith('.html'))
  .map((file) => `/${file.replaceAll('\\', '/')}`)
  .sort();
const results = await Promise.all(pages.map(review));

console.log('\nFirst view and scripts of each page, in kB');
for (const { path, view, start } of results)
  console.log(view.toFixed(1).padStart(6), start.toFixed(1).padStart(5), ` ${path}`);

const slow = results.flatMap(({ path, problems }) => problems.map((name) => `${path} ${name}`));
if (slow.length > 0) {
  console.error(`\nNot fast enough:\n${slow.join('\n')}`);
  process.exit(1);
}
