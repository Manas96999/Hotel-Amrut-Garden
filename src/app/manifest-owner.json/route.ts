import { NextResponse } from 'next/server';
import { BRAND } from '@/lib/brand';

export function GET() {
  return NextResponse.json(
    {
      name: 'Amrut Admin',
      short_name: 'Amrut Admin',
      description: `${BRAND.name} - Owner & Admin Management App`,
      start_url: '/admin',
      id: '/admin',
      scope: '/admin',
      display: 'standalone',
      background_color: '#14120E',
      theme_color: '#14120E',
      orientation: 'any',
      icons: [
        { src: '/icons/icon-admin-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-admin-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      ],
    },
    { headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' } }
  );
}
