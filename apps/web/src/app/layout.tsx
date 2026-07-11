import '@graphforge/design-system/tokens.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'GraphForge',
  description: 'Universal, plugin-based collaborative graph drawing.',
};

export const viewport: Viewport = {
  themeColor: '#e4e7ee',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
