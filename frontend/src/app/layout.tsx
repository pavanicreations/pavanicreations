import type { Metadata, Viewport } from 'next';
import { Cormorant, Noto_Sans_Telugu, Outfit } from 'next/font/google';
import { cache } from 'react';
import { Providers } from '@/components/providers';
import { StorefrontChrome } from '@/components/layout/storefront-chrome';
import { StoreSettingsProvider } from '@/components/store-settings-provider';
import { serverStore } from '@/lib/server-store';
import { API_ORIGIN, SITE_URL } from '@/lib/api-origin';
import { organizationJsonLd } from '@/lib/json-ld';
import type { PublicSettings } from '@/types';
import './globals.css';

const cormorant = Cormorant({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-cormorant',
  display: 'swap',
  adjustFontFallback: true,
  fallback: ['Georgia', 'serif'],
});

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-outfit',
  display: 'swap',
  adjustFontFallback: true,
  fallback: ['Arial', 'Helvetica', 'sans-serif'],
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ['telugu'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-telugu',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

const getLayoutSettings = cache(async (): Promise<PublicSettings> => {
  try {
    return await serverStore.getSettings();
  } catch {
    return {};
  }
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Pavani Creations | Handwoven Sarees from Hyderabad',
    template: '%s | Pavani Creations',
  },
  description:
    'Pavani Creations is a Hyderabad atelier for handwoven sarees — silk, handloom, and festive weaves chosen with care.',
  keywords: ['sarees', 'silk sarees', 'banarasi', 'kanjivaram', 'handloom', 'indian sarees', 'hyderabad'],
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    siteName: 'Pavani Creations',
    title: 'Pavani Creations | Handwoven Sarees from Hyderabad',
    description: 'An atelier for handwoven sarees — quiet luxury, lasting craft.',
    images: [{ url: '/logo.png', width: 1024, height: 512, alt: 'Pavani Creations' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Pavani Creations',
    description: 'An atelier for handwoven sarees — quiet luxury, lasting craft.',
    images: ['/logo.png'],
  },
  robots: { index: true, follow: true },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getLayoutSettings();
  const orgLd = organizationJsonLd();

  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${outfit.variable} ${notoTelugu.variable} ${outfit.className}`}
    >
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#ffffff" />
        <link rel="preconnect" href={API_ORIGIN} />
        <link rel="dns-prefetch" href={API_ORIGIN} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd) }}
        />
      </head>
      <body className="min-h-screen bg-cream font-sans antialiased">
        <StoreSettingsProvider settings={settings}>
          <Providers>
            <StorefrontChrome>{children}</StorefrontChrome>
          </Providers>
        </StoreSettingsProvider>
      </body>
    </html>
  );
}
