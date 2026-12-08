import type { MetadataRoute } from 'next';
import { appIconSizes } from '../lib/app-icon';
import { siteName } from '../lib/site';
import { tokenColour } from '../lib/tokens';

export default function manifest(): MetadataRoute.Manifest {
  const largest = Math.max(...appIconSizes);
  return {
    name: siteName,
    short_name: siteName,
    start_url: '/',
    display: 'standalone',
    background_color: tokenColour('ground'),
    theme_color: tokenColour('ground'),
    icons: [
      ...appIconSizes.map((size) => ({
        src: `/icon/${size}`,
        sizes: `${size}x${size}`,
        type: 'image/png',
      })),
      {
        src: `/icon/${largest}`,
        sizes: `${largest}x${largest}`,
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
