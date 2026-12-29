import type { APIRoute } from 'astro';
import { routes, site } from '../site';

export const GET: APIRoute = () => {
  const urls = Object.values(routes).flatMap((route) => {
    const alternates = [
      ['en', route.en],
      ['es', route.es],
      ['x-default', route.en],
    ]
      .map(
        ([lang, path]) =>
          `    <xhtml:link rel="alternate" hreflang="${lang}" href="${site}${path}"/>`,
      )
      .join('\n');
    return [route.en, route.es].map(
      (path) => `  <url>\n    <loc>${site}${path}</loc>\n${alternates}\n  </url>`,
    );
  });

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
