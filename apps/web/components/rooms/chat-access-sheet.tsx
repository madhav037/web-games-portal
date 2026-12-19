'use client';

import type { ChatAccess } from '@wgp/api-contract/rooms';
import { useId } from 'react';
import { Sheet } from '../ui/sheet';
import { ChatAccessNotice, chatAccessTitle } from './chat-access-notice';

export function ChatAccessSheet({ access, onClose }: { access: ChatAccess; onClose: () => void }) {
  const titleId = useId();
  return (
    <Sheet titleId={titleId} title={chatAccessTitle(access)} onClose={onClose}>
      <div className="mt-3 grid gap-3.5">
        <ChatAccessNotice access={access} />
      </div>
    </Sheet>
  );
}
