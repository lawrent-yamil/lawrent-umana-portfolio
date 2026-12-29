# Lawrent Umaña Jimenes, portfolio

[![CI](https://github.com/lawrent-yamil/lawrent-umana-portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/lawrent-yamil/lawrent-umana-portfolio/actions/workflows/ci.yml)

My personal site, in English and Spanish. Built with [Astro](https://astro.build) as a fully static site.

**Live:** [lawrent-umana-portfolio.netlify.app](https://lawrent-umana-portfolio.netlify.app/)

![Home page](public/og/home-en.png)

## Pages

| Page                         | English                                    | Spanish                                         |
| ---------------------------- | ------------------------------------------ | ----------------------------------------------- |
| Home                         | `/`                                        | `/es/`                                          |
| Projects                     | `/projects/`                               | `/es/proyectos/`                                |
| Inventory Demand Forecasting | `/projects/inventory-demand-forecasting/`  | `/es/proyectos/inventory-demand-forecasting/`   |
| About                        | `/about/`                                  | `/es/sobre-mi/`                                 |
| CV, with PDF downloads       | `/cv/`                                     | `/es/cv/`                                       |
| Contact                      | `/contact/`                                | `/es/contacto/`                                 |

`/robots.txt` and `/sitemap.xml` are served from the root. The sitemap is generated from the same route map as the navigation.

## How it is organized

```
public/            CV files, robots.txt, icons and social images
src/site.ts        Route map, contact links and layer names
src/data/          CV content in both languages and the chart data
src/pages/         One small file per route and language, plus the sitemap
src/views/         The pages. Each one receives the language and holds its texts
src/components/    Shared pieces: header, chart, cross section, buttons
src/layouts/       Document head, metadata and global styles
```

- The forecast chart is drawn at build time as SVG. A small script adds the reading on hover, touch and keyboard, and the same numbers are available as a table.
- Pages work without JavaScript.
- Light and dark themes follow the system setting.
- Fonts are served from the site itself.

## Run locally

Requires Node.js 22.23.4 or later.

```bash
npm install
npm run dev
```

| Command           | What it does                         |
| ----------------- | ------------------------------------ |
| `npm run dev`     | Development server on localhost:4321 |
| `npm run check`   | Type check                           |
| `npm run build`   | Static build in `dist/`              |
| `npm run preview` | Serves the build                     |

## Deployment

Netlify builds and publishes the `main` branch with the settings in `netlify.toml`. GitHub Actions runs the type check and the build on every push and pull request.
