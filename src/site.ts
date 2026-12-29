export type Lang = 'en' | 'es';

export const site = 'https://lawrent-umana-portfolio.netlify.app';

/** Every page exists in both languages. The language links, the sitemap and hreflang read this map. */
export const routes = {
  home: { en: '/', es: '/es/' },
  projects: { en: '/projects/', es: '/es/proyectos/' },
  inventory: {
    en: '/projects/inventory-demand-forecasting/',
    es: '/es/proyectos/inventory-demand-forecasting/',
  },
  about: { en: '/about/', es: '/es/sobre-mi/' },
  cv: { en: '/cv/', es: '/es/cv/' },
  contact: { en: '/contact/', es: '/es/contacto/' },
} as const satisfies Record<string, Record<Lang, string>>;

export type Page = keyof typeof routes;

export const profile = {
  name: 'Lawrent Umaña Jimenes',
  email: 'lawrent.jimenes@gmail.com',
  phone: '+506 8676-3144',
  phoneHref: 'tel:+50686763144',
  linkedin: 'https://www.linkedin.com/in/lawrent-umana-jimenes',
  github: 'https://github.com/lawrent-yamil',
  source: 'https://github.com/lawrent-yamil/lawrent-umana-portfolio',
} as const;

export const cvFiles = {
  en: '/cv/CV_Lawrent_Umana_EN.pdf',
  es: '/cv/CV_Lawrent_Umana_ES.pdf',
} as const satisfies Record<Lang, string>;

export const inventory = {
  demo: 'https://inventory-demand-forecasting-pi.vercel.app/',
  repo: 'https://github.com/lawrent-yamil/inventory-demand-forecasting',
  api: 'https://inventory-forecast-api-faru.onrender.com/docs',
} as const;

/** The four layers of the cross section, from what the user touches to what runs it. */
export const layers = ['interface', 'logic', 'data', 'infrastructure'] as const;
export type Layer = (typeof layers)[number];

export const layerNames: Record<Lang, Record<Layer, string>> = {
  en: {
    interface: 'Interface',
    logic: 'Application logic',
    data: 'Data',
    infrastructure: 'Infrastructure',
  },
  es: {
    interface: 'Interfaz',
    logic: 'Lógica de aplicación',
    data: 'Datos',
    infrastructure: 'Infraestructura',
  },
};
