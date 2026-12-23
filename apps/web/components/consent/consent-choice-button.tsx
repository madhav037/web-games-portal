'use client';

import { type ReactNode, useId, useState } from 'react';
import {
  type AnalyticsChoice,
  type Consent,
  type Purpose,
  type Purposes,
  stopAsking,
  writeConsent,
} from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

export const chooseAnalytics = (analytics: AnalyticsChoice) => {
  writeConsent(deviceStorage(), analytics);
  stopAsking();
};

export function ConsentChoiceButton({
  analytics,
  children,
}: {
  analytics: AnalyticsChoice;
  children: ReactNode;
}) {
  return (
    <Button variant="outline" size="sm" onClick={() => chooseAnalytics(analytics)}>
      {children}
    </Button>
  );
}

export const purposeNames: Record<Purpose, string> = { analytics: 'Analytics', ads: 'Ads' };
export const answerLabels: Record<AnalyticsChoice, string> = {
  granted: 'Allow',
  denied: 'No thanks',
};

export function ConsentGrid({
  purposes,
  pressed,
  onChoose,
}: {
  purposes: Purpose[];
  pressed: Partial<Consent>;
  onChoose: (purpose: Purpose, choice: AnalyticsChoice) => void;
}) {
  const id = useId();
  return (
    <div className="mt-2.5 grid grid-cols-[auto_1fr_1fr] items-center gap-2 [&_button]:px-3">
      {purposes.map((purpose) => (
        <div key={purpose} role="group" aria-labelledby={`${id}${purpose}`} className="contents">
          <span id={`${id}${purpose}`} className="font-display text-base">
            {purposeNames[purpose]}
          </span>
          {(['granted', 'denied'] as const).map((choice) => (
            <Button
              key={choice}
              variant="outline"
              size="sm"
              aria-pressed={pressed[purpose] === choice}
              onClick={() => onChoose(purpose, choice)}
            >
              {pressed[purpose] === choice && <Icon name="check" size={18} />}
              {answerLabels[choice]}
            </Button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function ConsentQuestions({ purposes }: { purposes: Purpose[] }) {
  const [answers, setAnswers] = useState<Partial<Purposes>>({});
  const choose = (purpose: Purpose, choice: AnalyticsChoice) => {
    const next = { ...answers, [purpose]: choice };
    writeConsent(deviceStorage(), { [purpose]: choice });
    setAnswers(next);
    if (purposes.every((asked) => next[asked])) stopAsking();
  };
  return <ConsentGrid purposes={purposes} pressed={answers} onChoose={choose} />;
}
