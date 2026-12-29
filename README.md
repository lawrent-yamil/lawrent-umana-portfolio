# Lawrent Umaña Jimenes, portfolio

[![CI](https://github.com/lawrent-yamil/lawrent-umana-portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/lawrent-yamil/lawrent-umana-portfolio/actions/workflows/ci.yml)

My personal site, in English and Spanish. Built with [Astro](https://astro.build) as a fully static site, with two live models in [Three.js](https://threejs.org).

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

## The live models

- **The stack**, on the home page. The four parts of a system, one over the other, that can be turned by hand. A button follows a sale from the form to the servers and back, and as the page scrolls each part leaves the model and goes to its technologies, on a phone too.
- **The sales landscape**, on the page of Inventory Demand Forecasting. Two years of weekly sales of the 24 products of the demo, with the 8 weeks the model expects next. It turns by hand, and choosing a product unfolds it as a chart that can be read week by week.

Both start as SVG drawn at build time from the same geometry, so the live version takes the place of the drawing without a jump. They run in a worker, apart from the page, so scrolling and links never wait for them. Only that worker asks for Three.js, a file of 113 kB compressed: near a model, after the page has loaded, and never without WebGL 2 or with data saving on. In those cases the drawing stays.

They draw only while something moves, follow the light and dark themes, respect the reduced motion setting and work with the keyboard. The figures of the landscape are also in a table.

## Speed

- Each page carries its own styles, so the first response is enough to show the text.
- Fonts have only the characters of English and Spanish and the weights in use: 58 kB instead of 128. `scripts/fonts.mjs` makes them in each build.
- Going to another page changes only the content, without loading everything again, and changing the language keeps the visitor where they were reading. The pages of the bar arrive while nothing else is happening, so they open at once. Browsers without the [Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API) follow the links as always.
- On a first visit, the text on screen comes first and what is far below is laid out afterwards.
- Every build ends with `scripts/speed.mjs`. It stops the build when a page needs more than 80 kB to show its text, starts with more than 5 kB of scripts, waits for another file or has a letter that the fonts leave out. Netlify runs the same build, so a slow page is never published.

## How it is organized

```
public/            CV files, robots.txt, icons and social images
src/site.ts        Route map, contact links and names of the four parts
src/data/          CV content in both languages and the data of the charts
src/model/         Geometry shared by the drawings and the live models
src/scripts/       What runs in the browser: navigation, chart and live models
src/pages/         One small file per route and language, plus the sitemap
src/views/         The pages. Each one receives the language and holds its texts
src/components/    Shared pieces: header, theme, chart, models, buttons
src/layouts/       Document head, metadata and global styles
scripts/           Small fonts and the speed check, both part of the build
```

- The forecast chart is drawn at build time as SVG. A small script adds the reading on hover, touch and keyboard, and the same numbers are available as a table.
- Pages work without JavaScript.
- The theme follows the system setting until the visitor chooses light or dark with the button of the bar. One fades slowly into the other.
- All the type has one of seven sizes, set with the colors and the spaces in `src/layouts/Base.astro`.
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
| `npm run build`   | Static build in `dist/`, speed check |
| `npm run preview` | Serves the build                     |

## Deployment

Netlify builds and publishes the `main` branch with the settings in `netlify.toml`. GitHub Actions runs the type check and the build on every push and pull request.
