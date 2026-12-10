'use client';

import { useSyncExternalStore } from 'react';
import { readSignedInLetter, subscribeToSignedIn } from './account';
import { deviceStorage } from './device-list';

export const signedInOnDevice = () => readSignedInLetter(deviceStorage()) !== null;

export function useSignedIn(): boolean {
  return useSyncExternalStore(subscribeToSignedIn, signedInOnDevice, () => false);
}
