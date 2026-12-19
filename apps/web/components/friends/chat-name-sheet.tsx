'use client';

import { ChatNameForm } from '../rooms/chat-name-form';
import { Button } from '../ui/button';
import { closeSheet, Sheet } from '../ui/sheet';

export function ChatNameSheet({
  hint,
  submitLabel,
  onSaved,
  onClose,
}: {
  hint: string;
  submitLabel: string;
  onSaved: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet titleId="chat-name-title" title="Pick a chat name" onClose={onClose}>
      <div className="mt-2 grid gap-3.5">
        <ChatNameForm
          hint={hint}
          submitLabel={submitLabel}
          onSaved={onSaved}
          extraAction={
            <Button variant="outline" size="sm" type="button" onClick={closeSheet}>
              Cancel
            </Button>
          }
        />
      </div>
    </Sheet>
  );
}
