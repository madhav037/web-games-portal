'use client';

import type { AdminAccountChatReports } from '@wgp/api-contract/admin';
import { ApiError } from '@wgp/api-contract/api-error';
import { useRef, useState } from 'react';
import { adminApi, ordinal, strikeOutcome } from '../../lib/admin';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { useAdminRefusal } from './admin-shell';
import { ErrorLine } from './admin-states';
import { ChatAccessPill } from './status-pill';

type Confirming = 'strike' | 'remove' | null;

export interface Decision {
  busy: boolean;
  done: string | null;
  failure: string | null;
  decide: (
    done: string,
    call: () => Promise<void>,
    gone?: string,
    outcome?: Outcome,
  ) => Promise<void>;
}

type Outcome = (fresh: AdminAccountChatReports) => string | null;

export function useDecision(reload: () => Promise<AdminAccountChatReports>): Decision {
  const refused = useAdminRefusal();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const decide = async (
    message: string,
    call: () => Promise<void>,
    gone?: string,
    outcome?: Outcome,
  ) => {
    setBusy(true);
    setDone(null);
    setFailure(null);
    try {
      await call();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'NOT_FOUND') {
        setFailure(gone ?? 'That Account is no longer there, so nothing changed.');
      } else if (!refused(error)) setFailure('That didn’t go through. Try again.');
      setBusy(false);
      return;
    }
    if (!outcome) setDone(message);
    try {
      const fresh = await reload();
      if (outcome) setDone(outcome(fresh) ?? message);
    } catch (error) {
      if (outcome) setDone(message);
      if (!refused(error)) setFailure('Couldn’t refresh this page. Reload it to see the latest.');
    } finally {
      setBusy(false);
    }
  };
  return { busy, done, failure, decide };
}

const dateFormat = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function ChatDecisionPanel({
  account,
  decision,
}: {
  account: AdminAccountChatReports;
  decision: Decision;
}) {
  const [confirming, setConfirming] = useState<Confirming>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { busy, done, failure, decide } = decision;
  const name = account.chatName ?? 'this Account';
  const open = account.reports.length;
  const reportedMessages = new Set(account.reports.flatMap(({ messageId }) => messageId ?? []))
    .size;
  const api = adminApi();
  const closeConfirm = () => {
    setConfirming(null);
    heading.current?.focus();
  };
  const act = (message: string, call: () => Promise<void>, outcome?: Outcome) => {
    closeConfirm();
    void decide(message, call, undefined, outcome);
  };
  const struckSince = (fresh: AdminAccountChatReports) =>
    fresh.strikes.length > account.strikes.length;

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <ChatAccessPill access={account.chatAccess} />
        <span>{plural(account.strikes.length, 'strike', 'strikes')} in 180 days</span>
        <span>{plural(open, 'open report', 'open reports')}</span>
      </div>
      <h2 ref={heading} tabIndex={-1} className="text-display-sm">
        Decision
      </h2>
      <p className="text-sm text-soft">
        {account.chatAccess.state === 'removed'
          ? 'Chat access is removed. Restore clears it and keeps the strikes.'
          : open > 0
            ? `A strike now is ${name}’s ${ordinal(account.strikes.length + 1)} in 180 days: ${strikeOutcome(account.nextStrike)}. Dismiss closes the reports with no consequence.`
            : 'No open reports to decide on.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {open > 0 ? (
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={busy || confirming !== null}
              onClick={() =>
                act(
                  'Reports dismissed.',
                  () => api.dismissChatReports(account.memberId),
                  (fresh) =>
                    struckSince(fresh)
                      ? 'Nothing dismissed: another admin gave a strike first.'
                      : null,
                )
              }
            >
              Dismiss reports
            </Button>
            <Button
              variant="ink"
              size="sm"
              disabled={busy}
              aria-expanded={confirming === 'strike'}
              onClick={() => setConfirming(confirming === 'strike' ? null : 'strike')}
            >
              Give a strike
            </Button>
          </>
        ) : null}
        {account.chatAccess.state === 'removed' ? null : (
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            aria-expanded={confirming === 'remove'}
            onClick={() => setConfirming(confirming === 'remove' ? null : 'remove')}
          >
            Remove chat access now
          </Button>
        )}
        {account.chatAccess.state === 'ok' ? null : (
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() =>
              act('Chat access restored.', () => api.setChatAccess(account.memberId, 'restore'))
            }
          >
            Restore chat access
          </Button>
        )}
        {account.chatName ? (
          <Button
            variant="text"
            disabled={busy}
            onClick={() => act('Chat name reset.', () => api.clearChatName(account.memberId))}
          >
            Reset chat name
          </Button>
        ) : null}
      </div>
      {confirming === 'strike' ? (
        <div
          role="group"
          aria-label="Confirm strike"
          className="grid gap-2.5 rounded-md border-line border-ink p-3"
        >
          <p className="text-sm">
            {`Give ${name} a ${ordinal(account.strikes.length + 1)} strike: ${strikeOutcome(account.nextStrike)}, ${plural(reportedMessages, 'reported message is', 'reported messages are')} hidden for everyone, and ${open === 1 ? 'the report is' : `all ${open} reports are`} closed as upheld. ${name} leaves the rooms they’re in now.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ink"
              size="sm"
              disabled={busy}
              onClick={() =>
                act(
                  'Strike given.',
                  () => api.giveChatStrike(account.memberId),
                  (fresh) =>
                    struckSince(fresh)
                      ? null
                      : 'No strike given: these reports were already decided.',
                )
              }
            >
              Give the strike
            </Button>
            <Button variant="outline" size="sm" onClick={closeConfirm}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
      {confirming === 'remove' ? (
        <div
          role="group"
          aria-label="Confirm remove chat access"
          className="grid gap-2.5 rounded-md border-line border-tomato p-3"
        >
          <p className="text-sm">
            {`Remove ${name}’s chat access now? They leave the rooms they’re in now and can’t chat until an admin restores it. No strike is added; the reports stay open for a decision.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ink"
              size="sm"
              disabled={busy}
              onClick={() =>
                act('Chat access removed.', () => api.setChatAccess(account.memberId, 'remove'))
              }
            >
              Remove chat access
            </Button>
            <Button variant="outline" size="sm" onClick={closeConfirm}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
      {failure ? <ErrorLine>{failure}</ErrorLine> : null}
      <p role="status" className="text-sm font-bold empty:hidden">
        {done}
      </p>
      <h2 className="text-display-sm">Strikes, last 180 days</h2>
      {account.strikes.length === 0 ? (
        <p className="text-sm text-soft">None.</p>
      ) : (
        <ul className="grid gap-1 text-sm">
          {account.strikes.map(({ createdAt }) => (
            <li key={createdAt}>
              <time dateTime={createdAt}>{dateFormat.format(new Date(createdAt))}</time>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
