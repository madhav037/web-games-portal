'use client';

import type { AdminGameDetail, GameText } from '@wgp/api-contract/admin';
import { ApiError } from '@wgp/api-contract/api-error';
import { useId, useState } from 'react';
import { adminApi } from '../../lib/admin';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { fieldClassName } from '../ui/field';
import { closeSheet, Sheet } from '../ui/sheet';
import { useAdminRefusal } from './admin-shell';
import type { SaveGame } from './admin-game-page';
import { ErrorLine } from './admin-states';

const maxLength = 2000;
const count = (text: string) => text.trim().length.toLocaleString('en-US');

export function GameTextCard({ game, save: saveGame }: { game: AdminGameDetail; save: SaveGame }) {
  const refused = useAdminRefusal();
  const sheetTitleId = useId();
  const [description, setDescription] = useState(game.descriptionOverride ?? '');
  const [howToPlay, setHowToPlay] = useState(game.howToPlayOverride ?? '');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'saved' | 'failed' | 'changed'>();

  const save = async (text: Omit<GameText, 'updatedAt'>) => {
    const shown = { description, howToPlay };
    setBusy(true);
    setStatus(undefined);
    try {
      const saved = await saveGame(() =>
        adminApi().setGameText(game.slug, { ...text, updatedAt: game.updatedAt }),
      );
      const unlessEdited = (before: string, answer: string | null) => (current: string) =>
        current === before ? (answer ?? '') : current;
      setDescription(unlessEdited(shown.description, saved.descriptionOverride));
      setHowToPlay(unlessEdited(shown.howToPlay, saved.howToPlayOverride));
      setStatus('saved');
    } catch (error) {
      if (refused(error)) return;
      setStatus(error instanceof ApiError && error.code === 'GAME_CHANGED' ? 'changed' : 'failed');
    } finally {
      setBusy(false);
    }
  };

  const tooLong = [description, howToPlay].some((text) => text.trim().length > maxLength);
  const hasOurs = game.descriptionOverride !== null || game.howToPlayOverride !== null;
  return (
    <Card>
      <h2 className="text-display-sm">Text on the Game page</h2>
      <p className="text-sm text-soft">
        Plain text, up to 2,000 characters each. Line breaks are kept. Feed syncs never change ours.
      </p>
      <TextPair
        title="Description"
        feedName={game.feedName}
        feedText={game.description}
        value={description}
        onValue={setDescription}
      />
      <TextPair
        title="How to play"
        feedName={game.feedName}
        feedText={game.howToPlay}
        value={howToPlay}
        onValue={setHowToPlay}
      />
      {status === 'failed' ? (
        <ErrorLine>Couldn’t save. Your text is still here; try again.</ErrorLine>
      ) : null}
      {status === 'changed' ? (
        <ErrorLine>
          This Game changed after you opened it, so nothing was saved. Your text is still here: save
          again to use it, or reload the page to see what changed.
        </ErrorLine>
      ) : null}
      <p role="status" className="text-sm font-bold">
        {status === 'saved' ? 'Saved. Players see it within minutes.' : ''}
      </p>
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="ink"
          size="sm"
          disabled={busy || tooLong}
          onClick={() => save({ description, howToPlay })}
        >
          Save text
        </Button>
        {hasOurs ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirming(true)}>
            Clear our text…
          </Button>
        ) : null}
      </div>
      {confirming ? (
        <Sheet titleId={sheetTitleId} title="Clear our text?" onClose={() => setConfirming(false)}>
          <p className="mt-2 text-soft">
            Our description and how-to-play are deleted, and the Game page goes back to the Feed’s
            text within minutes. This can’t be undone.
          </p>
          <div className="mt-5 grid gap-2.5 md:grid-cols-2">
            <Button variant="outline" onClick={closeSheet}>
              Keep our text
            </Button>
            <Button
              variant="ink"
              onClick={(event) => {
                closeSheet(event);
                void save({ description: null, howToPlay: null });
              }}
            >
              Clear our text
            </Button>
          </div>
        </Sheet>
      ) : null}
    </Card>
  );
}

function TextPair({
  title,
  feedName,
  feedText,
  value,
  onValue,
}: {
  title: string;
  feedName: string;
  feedText: string | null;
  value: string;
  onValue: (value: string) => void;
}) {
  const id = useId();
  const over = value.trim().length - maxLength;
  return (
    <section className="grid gap-2" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="font-display text-lg">
        {title}
      </h3>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="grid content-start gap-1.5">
          <p className="text-sm font-extrabold text-soft">From the Feed ({feedName})</p>
          <p className="rounded-md bg-skeleton px-3.5 py-3 whitespace-pre-line">
            {feedText ?? 'The Feed has no text here.'}
          </p>
          {feedText ? (
            <div>
              <Button variant="text" onClick={() => onValue(feedText)}>
                Start from the Feed’s text
              </Button>
            </div>
          ) : null}
        </div>
        <div className="grid content-start gap-1.5">
          <label id={`${id}-label`} htmlFor={`${id}-ours`} className="text-sm font-extrabold">
            Ours (Players see this)
          </label>
          <textarea
            id={`${id}-ours`}
            aria-labelledby={`${id}-title ${id}-label`}
            aria-invalid={over > 0}
            aria-describedby={over > 0 ? `${id}-error` : undefined}
            placeholder="Empty: Players see the Feed’s text"
            value={value}
            onChange={(event) => onValue(event.target.value)}
            className={`${fieldClassName} min-h-33 resize-y py-3 text-base aria-invalid:border-tomato`}
          />
          {over > 0 ? (
            <ErrorLine id={`${id}-error`}>
              {`${count(value)} of 2,000 characters. Cut ${over.toLocaleString('en-US')} to save.`}
            </ErrorLine>
          ) : (
            <span className="justify-self-end text-sm font-extrabold text-soft">
              {`${count(value)} / 2,000`}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
