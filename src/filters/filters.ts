// Definición de las webs que abre cera y de los filtros de cada una.
// Este fichero no depende de React Native: los selectores CSS y las rutas
// bloqueadas son los mismos en Android y en iOS.
//
// AVISO: Instagram y YouTube cambian su HTML a menudo. Los selectores de abajo
// son un punto de partida y hay que comprobarlos en el móvil.

export type SiteId = 'instagram' | 'youtube';

export type FilterId = 'instagramReels' | 'youtubeShorts';

export interface Site {
  id: SiteId;
  name: string;
  homeUrl: string;
  /** Dominio base: cubre también subdominios (www., m.). */
  domain: string;
}

export interface Filter {
  id: FilterId;
  site: SiteId;
  label: string;
  description: string;
  /** Selectores CSS de los elementos a ocultar. */
  hideSelectors: string[];
  /**
   * Elementos que se ocultan según su texto visible: más robusto que las
   * clases internas, que cambian a menudo.
   */
  hideByText?: TextRule[];
  /**
   * Capas que la web abre por encima sin cambiar la URL (visores).
   * Se ocultan y se avisa al usuario.
   */
  blockOverlays?: string[];
  /**
   * Páginas que se bloquean por su contenido, no por su URL: si la ruta
   * coincide con `path` y existe `selector` ($1 = primer grupo de `path`).
   */
  blockPageIf?: { path: string; selector: string }[];
  /** Expresiones regulares (como texto) contra la ruta de la URL. */
  blockedPaths: string[];
}

export interface TextRule {
  /** Elementos candidatos. */
  selector: string;
  /** Se oculta el elemento si su texto (sin espacios a los lados) es uno de estos. */
  texts: string[];
}

export const SITES: Record<SiteId, Site> = {
  instagram: {
    id: 'instagram',
    name: 'Instagram',
    homeUrl: 'https://www.instagram.com/',
    domain: 'instagram.com',
  },
  youtube: {
    id: 'youtube',
    name: 'YouTube',
    homeUrl: 'https://m.youtube.com/',
    domain: 'youtube.com',
  },
};

export const FILTERS: Filter[] = [
  {
    id: 'instagramReels',
    site: 'instagram',
    label: 'Ocultar Reels',
    description: 'Quita la pestaña de Reels, los reels del feed y bloquea /reels/ y /reel/.',
    hideSelectors: [
      // Enlaces a la pestaña de Reels (barra de navegación y perfiles).
      'a[href="/reels/"]',
      'a[href^="/reels/"]',
      'a[href$="/reels/"]',
      // Cualquier enlace a un reel concreto (perfiles: /<usuario>/reel/<id>/).
      'a[href*="/reel/"]',
      // Cuadrícula de la lupa: los reels enlazan a /p/<id>/ pero llevan un icono
      // con aria-label "Reel" ("Secuencia" son carruseles de fotos). La etiqueta
      // depende del idioma de Instagram: comprobado en español.
      'a[href^="/p/"]:has(svg[aria-label="Reel"])',
      'a[href^="/p/"]:has(svg[aria-label="Clip"])',
      // Publicaciones del feed que son un reel.
      'article:has(a[href*="/reel/"])',
    ],
    // Visor de reels de los DMs: se abre encima sin cambiar la URL.
    // Hipótesis pendiente de confirmar: es un diálogo con un vídeo dentro.
    // (En Instagram los vídeos nuevos se publican todos como reels.)
    blockOverlays: ['[role="dialog"]:has(video)'],
    blockedPaths: [
      '^/reels?(/|$)', // /reels/ y /reel/<id>/
      '^/[^/]+/reels/?$', // pestaña de reels de un perfil
      '^/[^/]+/reel/', // /<usuario>/reel/<id>/
    ],
    // Un reel abierto como /p/<id>/ (desde la lupa) contiene un enlace a
    // /<usuario>/reel/<mismo id>/: así se distingue de una foto.
    blockPageIf: [{ path: '^/p/([^/]+)', selector: 'a[href$="/reel/$1/"]' }],
  },
  {
    id: 'youtubeShorts',
    site: 'youtube',
    label: 'Ocultar Shorts',
    description: 'Quita las estanterías y enlaces de Shorts y bloquea /shorts/.',
    hideSelectors: [
      // m.youtube.com
      'ytm-reel-shelf-renderer',
      'ytm-shorts-lockup-view-model',
      'ytm-shorts-lockup-view-model-v2',
      'ytm-rich-section-renderer:has(ytm-reel-shelf-renderer)',
      'ytm-rich-section-renderer:has(ytm-shorts-lockup-view-model)',
      'ytm-rich-section-renderer:has(ytm-shorts-lockup-view-model-v2)',
      // www.youtube.com (por si carga la versión de escritorio)
      'ytd-reel-shelf-renderer',
      'ytd-rich-shelf-renderer[is-shorts]',
      'ytd-guide-entry-renderer:has(a[title="Shorts"])',
      'ytd-mini-guide-entry-renderer[aria-label="Shorts"]',
      // Cualquier enlace directo a un Short
      'a[href^="/shorts"]',
    ],
    hideByText: [
      // Botón "Shorts" de la barra inferior de m.youtube.com.
      { selector: 'ytm-pivot-bar-item-renderer', texts: ['Shorts'] },
      // Menú lateral de www.youtube.com.
      { selector: 'ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer', texts: ['Shorts'] },
    ],
    blockedPaths: [
      '^/shorts(/|$)',
      '^/(@[^/]+|channel/[^/]+|c/[^/]+|user/[^/]+)/shorts/?$', // pestaña Shorts de un canal
    ],
  },
];

export type FilterState = Record<FilterId, boolean>;

export const DEFAULT_FILTER_STATE: FilterState = {
  instagramReels: true,
  youtubeShorts: true,
};

export function filtersForSite(site: SiteId): Filter[] {
  return FILTERS.filter((f) => f.site === site);
}

export function activeFilters(site: SiteId, state: FilterState): Filter[] {
  return filtersForSite(site).filter((f) => state[f.id]);
}

/** ¿Pertenece esta URL al sitio (incluidos subdominios)? */
export function isSiteUrl(site: Site, url: URL): boolean {
  return url.hostname === site.domain || url.hostname.endsWith('.' + site.domain);
}

/** Devuelve el filtro que bloquea esta URL, o null si se puede abrir. */
export function blockingFilter(site: Site, filters: Filter[], rawUrl: string): Filter | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (!isSiteUrl(site, url)) return null;
  return (
    filters.find((f) => f.blockedPaths.some((p) => new RegExp(p).test(url.pathname))) ?? null
  );
}
