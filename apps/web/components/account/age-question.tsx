'use client';

import { type FormEvent, type ReactNode, useId } from 'react';
import { type AgeAnswer, ageAnswerFor, saveAgeAnswer } from '../../lib/account';
import { deviceStorage } from '../../lib/device-list';
import { Button } from '../ui/button';
import { Field, fieldClassName } from '../ui/field';

const oldestYear = 1920;

export const ageQuestion = 'What year were you born?';

export function AgeQuestion({
  onAnswer,
  skip,
}: {
  onAnswer: (answer: AgeAnswer) => void;
  skip?: ReactNode;
}) {
  const id = useId();
  const thisYear = new Date().getFullYear();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const year = Number(new FormData(event.currentTarget).get('year'));
    if (!year) return;
    const answer = ageAnswerFor(year, thisYear);
    saveAgeAnswer(deviceStorage(), answer);
    onAnswer(answer);
  };

  return (
    <form onSubmit={submit} className="grid gap-3.5">
      <p className="text-soft">We ask once on this device and don't keep the year.</p>
      <Field id={id} label="Year">
        <select id={id} name="year" required defaultValue="" className={fieldClassName}>
          <option value="" disabled>
            Choose a year
          </option>
          {Array.from({ length: thisYear - oldestYear + 1 }, (_, index) => thisYear - index).map(
            (year) => (
              <option key={year}>{year}</option>
            ),
          )}
        </select>
      </Field>
      <Button variant="ink" type="submit">
        Next
      </Button>
      {skip}
    </form>
  );
}

export function NoAccountYet({ action }: { action: ReactNode }) {
  return (
    <div className="grid gap-3.5">
      <p>
        Accounts aren't available for you yet. Every game stays free to play, and Recently played
        keeps working on this device.
      </p>
      {action}
    </div>
  );
}
