import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'YatraPulse — Discover Nepal’s Hotels, Cafes & Restaurants',
  description:
    'Social-first discovery for Nepal’s hotels, homestays, cafes, and restaurants. No booking fees, full user control.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-stone-50 text-stone-900 antialiased">{children}</body>
    </html>
  );
}
