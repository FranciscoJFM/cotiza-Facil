import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
    title: 'Cotiza Fácil',
    description: 'Crea, organiza y comparte cotizaciones de tu negocio desde tu celular o computadora.',
    manifest: '/manifest.webmanifest',
    appleWebApp: {
        capable: true,
        title: 'Cotiza Fácil',
        statusBarStyle: 'default',
    },
};

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    themeColor: '#00845f',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="es">
            <body>{children}</body>
        </html>
    );
}
