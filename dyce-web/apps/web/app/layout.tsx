import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Dyce AR',
  description: 'Scan to play AR games on your table',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
