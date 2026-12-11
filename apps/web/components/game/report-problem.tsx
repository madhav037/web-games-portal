'use client';

import type { ReportReason, ReportReasonKey, SimilarGame } from '@wgp/api-contract';
import { createContext, type ReactNode, use, useEffect, useId, useRef, useState } from 'react';
import { browserApi } from '../../lib/browser-api';
import { Button } from '../ui/button';
import { LazyQuickPicks } from './lazy-quick-picks';

type From = 'list' | 'loading';

type Report =
  { phase: 'idle' } | { phase: 'sending' | 'failed' | 'sent'; reason: ReportReasonKey; from: From };

type ReportSession = {
  report: Report;
  send: (reason: ReportReasonKey, from: From) => void;
  doneIcon: ReactNode;
};

const sendTimeoutMs = 5000;

const ReportContext = createContext<ReportSession | null>(null);

function useReport(): ReportSession {
  const session = use(ReportContext);
  if (!session) throw new Error('useReport needs a ReportProvider');
  return session;
}

export function ReportProvider({
  slug,
  doneIcon,
  children,
}: {
  slug: string;
  doneIcon: ReactNode;
  children: ReactNode;
}) {
  const [report, setReport] = useState<Report>({ phase: 'idle' });

  function send(reason: ReportReasonKey, from: From) {
    if (report.phase === 'sending' || report.phase === 'sent') return;
    setReport({ phase: 'sending', reason, from });
    browserApi(AbortSignal.timeout(sendTimeoutMs), { keepalive: true })
      .then((api) => api.createReport({ gameSlug: slug, reason }))
      .then(
        () => setReport({ phase: 'sent', reason, from }),
        () => setReport({ phase: 'failed', reason, from }),
      );
  }

  return <ReportContext value={{ report, send, doneIcon }}>{children}</ReportContext>;
}

function Done({ children }: { children: ReactNode }) {
  const { doneIcon } = useReport();
  return (
    <span className="inline-flex min-h-11 items-center gap-2">
      {doneIcon}
      {children}
    </span>
  );
}

export function TellUs() {
  const { report, send } = useReport();
  if (report.phase === 'sent') {
    return (
      <p role="status" className="text-sm font-extrabold">
        <Done>Thanks, we’ll check this game.</Done>
      </p>
    );
  }
  const failed = report.phase === 'failed' && report.from === 'loading';
  return (
    <button
      type="button"
      onClick={() => send('not-loading', 'loading')}
      className="mt-1 min-h-11 self-start text-sm font-extrabold text-white underline decoration-2 underline-offset-3"
    >
      {failed ? 'Couldn’t send, try again' : 'Not loading? Tell us'}
    </button>
  );
}

function Thanks({
  reason,
  picks,
  icon,
}: {
  reason: ReportReasonKey;
  picks: SimilarGame[];
  icon: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => card.current?.focus(), []);
  const offerPicks = reason === 'not-loading' && picks.length > 0;
  return (
    <div
      ref={card}
      role="status"
      tabIndex={-1}
      className="mt-1 max-w-[520px] rounded-lg border-line border-ink bg-panel p-4 focus:outline-none focus-visible:focus-ring"
    >
      <div className="flex items-start gap-2.5">
        {icon}
        <div>
          <h2 className="text-display-sm">
            {offerPicks ? 'Thanks, we’ll check this game' : 'Thanks for telling us'}
          </h2>
          <p className="mt-1.5 font-bold text-soft">
            {offerPicks ? 'Play one of these meanwhile:' : 'We’ll take a look at this game.'}
          </p>
        </div>
      </div>
      {offerPicks ? (
        <div className="mt-3">
          <LazyQuickPicks picks={picks} framed />
        </div>
      ) : null}
    </div>
  );
}

type ReportIcons = { icon: ReactNode; reasonIcon: ReactNode; thanksIcon: ReactNode };

export function ReportProblem({
  reasons,
  picks,
  icon,
  reasonIcon,
  thanksIcon,
}: ReportIcons & {
  reasons: ReportReason[];
  picks: SimilarGame[];
}) {
  const { report, send } = useReport();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (reasons.length === 0) return null;

  if (report.phase === 'sent') {
    return (
      <div className="mt-2">
        <p className="font-display font-bold text-soft">
          <Done>Reported, thanks</Done>
        </p>
        {report.from === 'list' ? (
          <Thanks reason={report.reason} picks={picks} icon={thanksIcon} />
        ) : null}
      </div>
    );
  }

  const failed = report.phase === 'failed' && report.from === 'list';
  return (
    <div className="mt-2">
      <Button
        variant="text"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        {icon}
        Report a problem
      </Button>
      <div
        id={panelId}
        role="group"
        aria-labelledby={`${panelId}-title`}
        hidden={!open}
        className="mt-1 max-w-[520px] rounded-lg border-line border-ink bg-panel p-4"
      >
        <h2 id={`${panelId}-title`} className="text-display-sm">
          What’s wrong with this game?
        </h2>
        <p role="status" className="mt-3 flex items-center gap-2 font-extrabold empty:mt-0">
          {failed ? (
            <>
              <span
                aria-hidden="true"
                className="grid size-6 shrink-0 place-items-center rounded-full bg-tomato text-sm text-on-brand"
              >
                !
              </span>
              Couldn’t send, try again
            </>
          ) : null}
        </p>
        <ul className="mt-3 grid gap-2">
          {reasons.map((reason) => (
            <li key={reason.key}>
              <button
                type="button"
                onClick={() => send(reason.key, 'list')}
                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-md border-line border-ink bg-ground px-4 text-left font-display text-lg leading-tight font-bold hover:bg-skeleton focus-visible:focus-ring"
              >
                {reason.text}
                {reasonIcon}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
