import { ImageResponse } from 'next/og';
import { tokenColour } from '../../lib/tokens';
import { socialCard } from '../../lib/seo';
import { siteName, siteTagline } from '../../lib/site';

// shortcut: plain card in the default image font with the play mark drawn as SVG, until the brand name and design (B13) are decided
export const dynamic = 'force-static';

export function GET(): ImageResponse {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: 96,
        background: tokenColour('ground'),
        color: tokenColour('ink'),
        borderBottom: `32px solid ${tokenColour('tomato')}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
        <div style={{ fontSize: 132, fontWeight: 700, letterSpacing: -4 }}>
          {siteName.toLowerCase()}
        </div>
        <svg width="72" height="88" viewBox="0 0 72 88">
          <path d="M0 0L72 44L0 88Z" fill={tokenColour('tomato')} />
        </svg>
      </div>
      <div style={{ marginTop: 24, fontSize: 48, color: tokenColour('soft') }}>{siteTagline}</div>
    </div>,
    { width: socialCard.width, height: socialCard.height },
  );
}
