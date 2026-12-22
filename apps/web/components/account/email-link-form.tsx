'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { type FormEvent, useId, useState } from 'react';
import { readAgeAnswer } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { Button } from '../ui/button';
import { Field, fieldClassName } from '../ui/field';

const failureMessages: Partial<Record<string, string>> = {
  RATE_LIMITED: 'Too many tries. Wait a few minutes, then ask for a new link.',
  VALIDATION_FAILED: "That email address doesn't look right. Check it and try again.",
  EMAIL_NOT_SENT: "Couldn't send the email, try again.",
};

export function failureMessage(error: unknown): string {
  return (
    (error instanceof ApiError ? failureMessages[error.code] : undefined) ??
    "Couldn't reach playnest right now, try again."
  );
}

export function EmailLinkForm({
  submitLabel,
  onSent,
}: {
  submitLabel: string;
  onSent: (email: string) => void;
}) {
  const id = useId();
  const [failure, setFailure] = useState<string>();
  const [sending, setSending] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email')).trim();
    setSending(true);
    setFailure(undefined);
    try {
      await (
        await browserApi()
      ).requestEmailLink({
        email,
        ageConfirmed: readAgeAnswer(deviceStorage()) === 'adult' || undefined,
      });
      onSent(email);
    } catch (error) {
      setFailure(failureMessage(error));
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3.5">
      {failure ? (
        <p role="alert" className="rounded-md bg-panel p-3.5 text-sm font-bold text-ink">
          {failure}
        </p>
      ) : null}
      <Field id={id} label="Email">
        <input
          id={id}
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder="you@example.com"
          className={fieldClassName}
        />
      </Field>
      <Button variant="ink" type="submit" disabled={sending}>
        {submitLabel}
      </Button>
    </form>
  );
}
