import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
    return {
        id: '/',
        name: 'Cotiza Fácil',
        short_name: 'Cotiza Fácil',
        description: 'Crea y comparte cotizaciones para tu negocio.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#f3f6fa',
        theme_color: '#00845f',
        icons: [
            {
                src: '/icon-192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icon-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
            },
            {
                src: '/icon.svg',
                sizes: 'any',
                type: 'image/svg+xml',
                purpose: 'any',
            },
        ],
    };
}
