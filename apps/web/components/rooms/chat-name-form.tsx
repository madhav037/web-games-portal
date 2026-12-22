'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { type FormEvent, type ReactNode, useId, useState } from 'react';
import { roomsApi } from '../../lib/rooms-api';
import { Button } from '../ui/button';
import { Field, fieldClassName } from '../ui/field';

export function ChatNameForm({
  hint,
  submitLabel,
  onSaved,
  extraAction,
}: {
  hint: string;
  submitLabel: string;
  onSaved: () => void;
  extraAction?: ReactNode;
}) {
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string>();

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const chatName = String(new FormData(event.currentTarget).get('chatName')).trim();
    setSaving(true);
    setFailure(undefined);
    try {
      await roomsApi().setChatName(chatName);
      onSaved();
    } catch (error) {
      setSaving(false);
      setFailure(
        error instanceof ApiError && error.code === 'VALIDATION_FAILED'
          ? 'Pick another name: 2 to 20 letters, numbers, spaces, - or _, and nothing rude.'
          : "Couldn't save the name, try again.",
      );
    }
  };

  const submit = (
    <Button variant="ink" size="sm" type="submit" disabled={saving}>
      {submitLabel}
    </Button>
  );

  return (
    <>
      <p className="text-soft">{hint}</p>
      <form onSubmit={save} className="grid gap-3.5">
        {failure ? (
          <p role="alert" className="text-sm font-bold">
            {failure}
          </p>
        ) : null}
        <Field id={id} label="Chat name">
          <input
            id={id}
            name="chatName"
            required
            minLength={2}
            maxLength={20}
            pattern="[A-Za-z0-9_\-][A-Za-z0-9 _\-]*[A-Za-z0-9_\-]"
            autoComplete="nickname"
            aria-describedby={`${id}-hint`}
            className={fieldClassName}
          />
        </Field>
        <p id={`${id}-hint`} className="text-sm text-soft">
          2 to 20 letters, numbers, spaces, - or _
        </p>
        {extraAction ? (
          <div className="flex flex-wrap gap-2.5">
            {submit}
            {extraAction}
          </div>
        ) : (
          submit
        )}
      </form>
    </>
  );
}
