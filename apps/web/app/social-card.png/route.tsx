import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { colourToken } from '../../lib/design-tokens';
import { socialCard } from '../../lib/seo';
import { siteName } from '../../lib/site';

export const dynamic = 'force-static';

export async function GET(): Promise<ImageResponse> {
  const stylesheet = await readFile(join(process.cwd(), 'app/globals.css'), 'utf8');
  const colour = (name: string) => colourToken(stylesheet, name);
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: 96,
        background: colour('ground'),
        color: colour('ink'),
        borderBottom: `32px solid ${colour('tomato')}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
        <div style={{ fontSize: 132, fontWeight: 700, letterSpacing: -4 }}>
          {siteName.toLowerCase()}
        </div>
        <div
          style={{
            width: 0,
            height: 0,
            borderTop: '44px solid transparent',
            borderBottom: '44px solid transparent',
            borderLeft: `72px solid ${colour('tomato')}`,
          }}
        />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: 24 }}>
        <div style={{ width: 24, height: 24, borderRadius: 12, background: colour('sun') }} />
        <div style={{ fontSize: 48, color: colour('soft') }}>
          Free games, instant play. No sign-up.
        </div>
      </div>
    </div>,
    { width: socialCard.width, height: socialCard.height },
  );
}
