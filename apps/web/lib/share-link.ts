export type ShareState = 'idle' | 'copied' | 'failed';

export type Shared = { title: string; text: string; url: string };

export async function shareOrCopy(data: Shared): Promise<ShareState> {
  if (navigator.share && navigator.canShare?.(data) && matchMedia('(pointer: coarse)').matches) {
    await navigator.share(data).catch(() => undefined);
    return 'idle';
  }
  return copyLink(data.url);
}

export async function copyLink(url: string): Promise<ShareState> {
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
