import type { MetadataRoute } from 'next'

const BRAND_BACKGROUND = '#080808'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Goat League Companion',
    short_name: 'Goat League',
    description: 'Lista giocatori NBA 2K, draft e gestione GM della Goat League',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: BRAND_BACKGROUND,
    theme_color: BRAND_BACKGROUND,
    lang: 'it',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
