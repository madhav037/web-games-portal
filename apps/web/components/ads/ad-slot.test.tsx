import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const renderSlot = async (env: { client?: string; slots?: string }) => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_ADSENSE_CLIENT', env.client ?? '');
  vi.stubEnv('NEXT_PUBLIC_ADSENSE_SLOTS', env.slots ?? '');
  const { AdSlot } = await import('./ad-slot');
  return renderToStaticMarkup(<AdSlot placement="game-below" />);
};

const client = 'ca-pub-0000000000000000';

describe('AdSlot', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('renders nothing with the switch off', async () => {
    expect(await renderSlot({ slots: 'game-below=0000000001' })).toBe('');
  });

  it('renders nothing for a placement with no ad unit id', async () => {
    expect(await renderSlot({ client, slots: 'game-side=0000000002' })).toBe('');
  });

  it('renders a labelled advertisement holding the ad unit with its reserved size', async () => {
    const html = await renderSlot({ client, slots: 'game-below=0000000001' });

    expect(html).toContain('<aside aria-label="Advertisement below the game"');
    expect(html).toContain('>Ad<');
    expect(html).toContain(`data-ad-client="${client}"`);
    expect(html).toContain('data-ad-slot="0000000001"');
    expect(html).toMatch(/<ins class="adsbygoogle /);
    expect(html).toContain('--ad-w-phone:300px');
    expect(html).toContain('--ad-h-phone:250px');
  });
});
