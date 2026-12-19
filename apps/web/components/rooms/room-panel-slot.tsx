'use client';

import dynamic from 'next/dynamic';
import { PanelFrame } from './panel-frame';

export const RoomPanelSlot = dynamic(
  () => import('./room-panel').then((panel) => panel.RoomPanel),
  {
    ssr: false,
    loading: () => (
      <PanelFrame title="Room chat">
        <p role="status" className="text-soft">
          Opening the room…
        </p>
      </PanelFrame>
    ),
  },
);
