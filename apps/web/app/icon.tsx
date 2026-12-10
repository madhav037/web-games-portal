import { appIcon, appIconSizes } from '../lib/app-icon';

export function generateImageMetadata() {
  return appIconSizes.map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: 'image/png',
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  return appIcon(Number(await id));
}
