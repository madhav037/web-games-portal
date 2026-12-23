'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import type { SecondFactorSetup } from '@wgp/api-contract/admin';
import { type FormEvent, type ReactNode, useEffect, useId, useState } from 'react';
import { adminApi, adminGate, groupedKey } from '../../lib/admin';
import { siteName } from '../../lib/site';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { fieldClassName } from '../ui/field';
import { AdminSkeleton, ErrorLine, Retry } from './admin-states';

type Failure = 'wrong' | 'too-many' | 'offline';

const failures: Partial<Record<string, Failure>> = {
  RATE_LIMITED: 'too-many',
  SECOND_FACTOR_INVALID: 'wrong',
  VALIDATION_FAILED: 'wrong',
};

const failureFor = (error: unknown): Failure =>
  (error instanceof ApiError ? failures[error.code] : undefined) ?? 'offline';

const accountLabel = `${siteName} · admin`;

export function TwoFactorCard({
  setUp,
  onDone,
  onRecheck,
}: {
  setUp: boolean;
  onDone: () => void;
  onRecheck: () => void;
}) {
  const [setup, setSetup] = useState<SecondFactorSetup | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!setUp) return;
    const controller = new AbortController();
    adminApi(controller.signal)
      .setUpSecondFactor()
      .then(setSetup)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (adminGate(error)) onRecheck();
        else setSetup('failed');
      });
    return () => controller.abort();
  }, [setUp, attempt, onRecheck]);

  if (!setUp) {
    return (
      <Card className="mx-auto max-w-140">
        <h1 className="text-display-md">Enter your code</h1>
        <CodeForm
          label={
            <>
              Open your authenticator app and type the six-digit code for{' '}
              <b className="text-ink">{accountLabel}</b>.
            </>
          }
          submitLabel="Continue"
          submit={(code) => adminApi().verifySecondFactor(code)}
          onDone={onDone}
          onRecheck={onRecheck}
        />
        <p className="text-sm text-soft">
          Lost the phone with the app? Ask the owner to reset your two-factor from the server, then
          set it up again.
        </p>
      </Card>
    );
  }

  if (setup === 'loading') return <AdminSkeleton />;
  if (setup === 'failed') return <Retry onRetry={() => setAttempt(attempt + 1)} />;
  return (
    <Card className="mx-auto max-w-140">
      <h1 className="text-display-md">Set up two-factor sign-in</h1>
      <p className="text-soft">
        The admin panel asks for a code from an authenticator app as well as your sign-in.
      </p>
      <ol className="grid list-decimal gap-5 pl-5 marker:font-display marker:font-bold">
        <li className="grid gap-2">
          <p className="font-extrabold">Add {siteName} to your authenticator app</p>
          <p className="text-sm text-soft">
            Google Authenticator, 1Password, Authy or any app that shows six-digit codes.
          </p>
          <SetupQrCode uri={setup.uri} />
          <div>
            <Button variant="outline" size="sm" href={setup.uri}>
              On this phone: open the app
            </Button>
          </div>
          <p className="text-sm text-soft">
            Or add an account by hand and type this key (time-based):
          </p>
          <p className="rounded-md bg-panel p-3 font-display text-lg font-bold tracking-wider break-all">
            {groupedKey(setup.key)}
          </p>
        </li>
        <li className="grid gap-2">
          <CodeForm
            label="Type the six-digit code the app shows"
            hint="This checks the key went in right before two-factor turns on."
            submitLabel="Turn on two-factor"
            submit={(code) => adminApi().enableSecondFactor(code)}
            onDone={onDone}
            onRecheck={onRecheck}
          />
        </li>
      </ol>
    </Card>
  );
}

function SetupQrCode({ uri }: { uri: string }) {
  const [image, setImage] = useState<string>();

  useEffect(() => {
    let current = true;
    void import('qrcode')
      .then(({ toDataURL }) => toDataURL(uri, { margin: 2, width: 200 }))
      .then((url) => {
        if (current) setImage(url);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [uri]);

  if (!image) return null;
  return (
    <>
      <p className="text-sm text-soft">Scan this code with the app:</p>
      <img
        src={image}
        alt={`QR code that adds ${siteName} to your authenticator app`}
        width={200}
        height={200}
        className="rounded-md"
      />
    </>
  );
}

function CodeForm({
  label,
  hint,
  submitLabel,
  submit,
  onDone,
  onRecheck,
}: {
  label: ReactNode;
  hint?: string;
  submitLabel: string;
  submit: (code: string) => Promise<unknown>;
  onDone: () => void;
  onRecheck: () => void;
}) {
  const id = useId();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure>();

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFailure(undefined);
    try {
      await submit(code);
      onDone();
    } catch (error) {
      if (adminGate(error)) {
        onRecheck();
        return;
      }
      setFailure(failureFor(error));
      setBusy(false);
    }
  };

  const locked = failure === 'too-many';
  return (
    <form className="grid gap-2.5" onSubmit={send}>
      <label htmlFor={`${id}-code`} className="font-extrabold">
        {label}
      </label>
      {hint ? <p className="text-sm text-soft">{hint}</p> : null}
      <input
        id={`${id}-code`}
        name="code"
        className={`${fieldClassName} max-w-60 font-display tracking-widest`}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        placeholder="000000"
        required
        disabled={locked}
        value={code}
        aria-invalid={failure === 'wrong' || undefined}
        aria-describedby={failure ? `${id}-error` : undefined}
        onChange={(event) => setCode(event.target.value)}
      />
      {failure === 'wrong' ? (
        <ErrorLine id={`${id}-error`}>
          {`That code didn't work. Type the newest code for ${accountLabel}.`}
        </ErrorLine>
      ) : failure === 'too-many' ? (
        <ErrorLine id={`${id}-error`}>
          Too many tries, wait a few minutes. Then type the newest code from the app.
        </ErrorLine>
      ) : failure === 'offline' ? (
        <ErrorLine id={`${id}-error`}>Couldn't reach the server, try again.</ErrorLine>
      ) : null}
      <div>
        <Button variant="ink" type="submit" disabled={busy || locked}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
