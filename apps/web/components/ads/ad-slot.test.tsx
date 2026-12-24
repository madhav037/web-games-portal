import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdBreakpoint } from '../../lib/ad-sizes';

const renderSlot = async (
  env: { client?: string; slots?: string },
  shownAt?: readonly AdBreakpoint[],
  label?: string,
) => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_ADSENSE_CLIENT', env.client ?? '');
  vi.stubEnv('NEXT_PUBLIC_ADSENSE_SLOTS', env.slots ?? '');
  const { AdSlot } = await import('./ad-slot');
  return renderToStaticMarkup(<AdSlot placement="game-below" shownAt={shownAt} label={label} />);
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
  it('says why ads are there beside the Ad badge', async () => {
    const html = await renderSlot({ client, slots: 'game-below=0000000001' });

    expect(html).toContain('>Ad</span>Ads help keep every game free<');
  });

  it('shows at every breakpoint of its size table by default', async () => {
    const html = await renderSlot({ client, slots: 'game-below=0000000001' });

    for (const breakpoint of ['phone', 'md', 'lg', 'xl'])
      expect(html).toContain(`--ad-d-${breakpoint}:flex`);
  });

  it('hides at the breakpoints it is not shown at', async () => {
    const html = await renderSlot({ client, slots: 'game-below=0000000001' }, ['lg', 'xl']);

    expect(html).toContain('--ad-d-phone:none');
    expect(html).toContain('--ad-d-md:none');
    expect(html).toContain('--ad-d-lg:flex');
    expect(html).toContain('--ad-w-xl:728px');
    expect(html).not.toContain('--ad-w-phone:');
  });

  it('takes a label that tells two spaces of one placement apart', async () => {
    const html = await renderSlot(
      { client, slots: 'game-below=0000000001' },
      undefined,
      'Second advertisement below the game',
    );

    expect(html).toContain('<aside aria-label="Second advertisement below the game"');
  });
});
