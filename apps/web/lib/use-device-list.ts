'use client';

import { useSyncExternalStore } from 'react';
import type { DeviceList } from './device-list';

const onServer = () => null;

export function useDeviceList<T>(list: DeviceList<T>): T[] | null {
  return useSyncExternalStore(list.subscribe, list.snapshot, onServer);
}
