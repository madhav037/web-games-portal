'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import type { ChatMessage, ChatReportReason } from '@wgp/api-contract/room-chat';
import { Check, ChevronRight } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { roomChatApi } from '../../lib/room-chat-api';
import { Button } from '../ui/button';
import { bubbleClassName, ChatNotice } from './chat-parts';
import { reportViewMarker } from './report-view-marker';

type Step =
  | { name: 'choose'; failed?: 'unsent' | 'too-many'; picked?: ChatReportReason['key'] }
  | { name: 'sending'; picked: ChatReportReason['key'] }
  | { name: 'sent' };

const blockLine = (chatName: string) =>
  `Block hides ${chatName}’s messages from you and yours from ${chatName}, in every room. ${chatName} isn’t told.`;

const failures = {
  unsent: 'Your report wasn’t sent. Check your connection and try again; your choice is kept.',
  'too-many': 'You’ve sent a lot of reports in the last hour. Try again later.',
};

export interface ReportTarget {
  memberId: string;
  chatName: string;
  message?: ChatMessage;
  inVoice?: boolean;
}

export function ReportView({
  code,
  target,
  blocked,
  onBlock,
  onDone,
}: {
  code: string;
  target: ReportTarget;
  blocked: boolean;
  onBlock: () => Promise<boolean>;
  onDone: () => void;
}) {
  const { chatName, message } = target;
  const [reasons, setReasons] = useState<ChatReportReason[] | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const [blockFailed, setBlockFailed] = useState(false);
  const question = useRef<HTMLParagraphElement>(null);
  const questionId = useId();

  useEffect(() => question.current?.focus(), []);

  useEffect(() => {
    let current = true;
    setReasons('loading');
    roomChatApi()
      .listChatReportReasons()
      .then(
        (loaded) => current && setReasons(loaded),
        () => current && setReasons('failed'),
      );
    return () => {
      current = false;
    };
  }, [attempt]);

  const send = async (reason: ChatReportReason['key']) => {
    setStep({ name: 'sending', picked: reason });
    try {
      await roomChatApi().reportInRoom(code, {
        memberId: target.memberId,
        messageId: message?.id,
        reason,
      });
      setStep({ name: 'sent' });
    } catch (error) {
      setStep({
        name: 'choose',
        picked: reason,
        failed: error instanceof ApiError && error.code === 'RATE_LIMITED' ? 'too-many' : 'unsent',
      });
    }
  };

  if (step.name === 'sent') {
    return (
      <div
        data-panel={reportViewMarker}
        className="grid gap-3 rounded-lg border-line border-ink p-4"
      >
        <p role="status" className="flex items-center gap-2 font-display text-lg font-bold">
          <Check size={22} strokeWidth={2.5} aria-hidden="true" />
          Thanks for telling us
        </p>
        <p className="text-soft">
          Our team will look at it. {chatName} isn&apos;t told who reported.
        </p>
        {blocked ? (
          <p role="status" className="text-sm font-bold">
            {chatName} is blocked.
          </p>
        ) : (
          <p className="text-sm text-soft">{blockLine(chatName)}</p>
        )}
        {blockFailed && !blocked ? (
          <p role="alert" className="text-sm font-bold">
            Couldn&apos;t block {chatName}, try again.
          </p>
        ) : null}
        <span className="flex flex-wrap gap-2">
          {blocked ? null : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void onBlock().then((done) => setBlockFailed(!done))}
            >
              Block {chatName}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onDone}>
            Back to chat
          </Button>
        </span>
      </div>
    );
  }

  const picked = step.picked;
  return (
    <div data-panel={reportViewMarker} className="grid gap-3.5">
      {message ? (
        <p className={`max-w-[85%] ${bubbleClassName(false)}`}>
          <span className="sr-only">{chatName}: </span>
          {message.body}
        </p>
      ) : null}
      <p
        ref={question}
        id={questionId}
        tabIndex={-1}
        className="font-display font-bold outline-none"
      >
        {message ? 'Why are you reporting it?' : `Why are you reporting ${chatName}?`}
      </p>
      {step.name === 'choose' && step.failed ? (
        <>
          <ChatNotice tone="refused">{failures[step.failed]}</ChatNotice>
          {step.failed === 'unsent' && picked ? (
            <span>
              <Button variant="ink" size="sm" onClick={() => void send(picked)}>
                Try again
              </Button>
            </span>
          ) : null}
        </>
      ) : null}
      {reasons === 'loading' ? (
        <p role="status" className="text-soft">
          Loading reasons…
        </p>
      ) : reasons === 'failed' ? (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-sm font-bold">
          Couldn&apos;t load the reasons.
          <Button variant="outline" size="sm" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </Button>
        </p>
      ) : (
        <ul aria-labelledby={questionId} className="grid gap-2">
          {reasons.map(({ key, text }) => (
            <li key={key}>
              <button
                type="button"
                aria-pressed={picked === key}
                disabled={step.name === 'sending'}
                onClick={() => void send(key)}
                className="flex min-h-13 w-full items-center gap-3 rounded-md border-line border-skeleton bg-panel px-3.5 py-2 text-left font-display font-bold aria-pressed:border-ink aria-pressed:bg-ground disabled:opacity-60"
              >
                {text}
                <ChevronRight
                  size={18}
                  aria-hidden="true"
                  className="ml-auto flex-none text-soft"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-soft">
        {chatName} isn&apos;t told who reported.{' '}
        {target.inVoice
          ? 'Voice is never recorded, so our team looks at your reason and the latest messages in this room.'
          : `We keep a copy of ${message ? 'this message and the ones just before it' : 'the latest messages in this room'} for our team.`}
      </p>
    </div>
  );
}
