import type { Metadata, Viewport } from 'next';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../styles/tokens.css';
import '../../styles/base.css';
import '../../styles/components.css';
import { PwaRegister } from '../../components/shell/pwa-register';
import { ToastProvider } from '../../components/ui/toast';

export const metadata: Metadata = {
  title: { default: 'Tripi Dashboard', template: '%s | Tripi' },
  description: 'Manage trips, participants, and agency credit with Tripi.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Tripi',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8f8fa' },
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
  ],
};

// Runs before React hydration so dark/light mode never flashes AND we never miss beforeinstallprompt.
const bootScript = `
(function() {
  try {
    var saved = localStorage.getItem('tripi.dashboardTheme');
    var theme = saved === 'dark' || saved === 'light'
      ? saved
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
  } catch (e) {}
  window.__tripiInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', function(e) {
    e.preventDefault();
    window.__tripiInstallPrompt = e;
    window.dispatchEvent(new Event('tripi:install-ready'));
  });
  window.addEventListener('appinstalled', function() {
    window.__tripiInstallPrompt = null;
    window.dispatchEvent(new Event('tripi:installed'));
  });
})();
`;

export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return (
    <html
      lang={locale}
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <PwaRegister />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
