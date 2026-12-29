import { defineConfig, fontProviders } from 'astro/config';
import { small } from './scripts/fonts.mjs';

const [fraunces, plexSans, plexMono] = await Promise.all([
  small('@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2', {
    wght: 500,
    opsz: { min: 18, max: 96 },
  }),
  small('@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2', {
    wght: { min: 400, max: 600 },
  }),
  small('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2'),
]);

export default defineConfig({
  site: 'https://lawrent-umana-portfolio.netlify.app',
  trailingSlash: 'always',
  compressHTML: true,
  // Each page brings its own styles, so nothing stands between the first response and the text.
  build: { inlineStylesheets: 'always' },
  vite: {
    build: {
      cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'],
      // Three.js is one file of about 560 kB, and only the worker of the live models asks for it.
      chunkSizeWarningLimit: 600,
    },
    worker: { format: 'es' },
  },
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Fraunces',
      cssVariable: '--font-fraunces',
      fallbacks: ['Georgia', 'serif'],
      options: { variants: [{ src: [fraunces], weight: 500, style: 'normal' }] },
    },
    {
      provider: fontProviders.local(),
      name: 'IBM Plex Sans',
      cssVariable: '--font-plex-sans',
      fallbacks: ['Arial', 'sans-serif'],
      options: { variants: [{ src: [plexSans], weight: '400 600', style: 'normal' }] },
    },
    {
      provider: fontProviders.local(),
      name: 'IBM Plex Mono',
      cssVariable: '--font-plex-mono',
      fallbacks: ['Consolas', 'monospace'],
      options: { variants: [{ src: [plexMono], weight: 400, style: 'normal' }] },
    },
  ],
});
