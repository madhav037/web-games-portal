'use client';

import { type ComponentType, useState } from 'react';

export function useOnDemand<Props>(load: () => Promise<ComponentType<Props>>, what: string) {
  const [Loaded, setLoaded] = useState<ComponentType<Props>>();

  const open = () => {
    load()
      .then((component) => setLoaded(() => component))
      .catch((error: unknown) => console.warn('The %s did not load', what, error));
  };

  return { Loaded, open, close: () => setLoaded(undefined) };
}
