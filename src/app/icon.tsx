import { ImageResponse } from 'next/og'
import { BRAND } from '@/lib/brand'

// Route segment config
export const runtime = 'edge'

// Image metadata
export const size = {
  width: 32,
  height: 32,
}
export const contentType = 'image/png'

// Image generation
export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          fontSize: 16,
          background: '#111111',
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#F8D966',
          borderRadius: '8px',
          border: '1px solid #A18D6D',
          fontWeight: 'bold',
          letterSpacing: '-0.5px',
        }}
      >
        {BRAND.initials}
      </div>
    ),
    {
      ...size,
    }
  )
}
