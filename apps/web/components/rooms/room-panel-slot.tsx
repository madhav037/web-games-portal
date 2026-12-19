'use client';

import dynamic from 'next/dynamic';
import { OpeningRoom } from './panel-frame';

export const RoomPanelSlot = dynamic(
  () => import('./room-panel').then((panel) => panel.RoomPanel),
  { ssr: false, loading: () => <OpeningRoom /> },
);
