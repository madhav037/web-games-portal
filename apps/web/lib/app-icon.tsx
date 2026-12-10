import { ImageResponse } from 'next/og';
import { siteName } from './site';
import { tokenColour } from './tokens';

export const appIconSizes = [192, 512];
export const largestAppIconSize = Math.max(...appIconSizes);

// shortcut: a placeholder monogram on the brand tokens, replace with drawn icon art once the brand name is decided (B13)
export function appIcon(size: number): ImageResponse {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: tokenColour('tomato'),
        color: tokenColour('on-brand'),
        fontSize: size * 0.6,
      }}
    >
      {siteName.charAt(0)}
    </div>,
    { width: size, height: size },
  );
}
