import type { Metadata, Viewport } from 'next';
import './globals.css';
import { PostHogProvider } from '@/providers/PostHogProvider';

export const metadata: Metadata = {
  title: 'Dyce AR',
  description: 'Scan a QR code to play AR games right on your table — no app needed.',
  applicationName: 'Dyce AR',
  keywords: ['AR', 'augmented reality', 'games', 'table games', 'no download'],
  openGraph: {
    title: 'Dyce AR',
    description: 'Play AR games on any table. Scan a QR code — no app needed.',
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1, // prevent pinch-zoom during AR
  userScalable: false,
  themeColor: '#0d0d1a',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          padding: 0,
          background: '#0d0d1a',
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          WebkitTapHighlightColor: 'transparent',
          overscrollBehavior: 'none',
        }}
      >
        <PostHogProvider>{children}</PostHogProvider>
      </body>
    </html>
  );
}
