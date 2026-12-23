import { describe, expect, it, vi } from 'vitest';
import { freshAnswers } from './fresh-answers';

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

describe('freshAnswers', () => {
  it('applies an answer when nothing changed while it was asked', async () => {
    const answers = freshAnswers();
    const apply = vi.fn();
    await answers.ask(() => Promise.resolve('server'), apply);
    expect(apply).toHaveBeenCalledWith('server');
  });

  it('asks again instead of applying an answer that a local change outdated', async () => {
    const answers = freshAnswers();
    const first = deferred<string>();
    const load = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce('after change');
    const apply = vi.fn();
    const asked = answers.ask(load, apply);
    answers.changed();
    first.resolve('before change');
    await asked;
    expect(load).toHaveBeenCalledTimes(2);
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith('after change');
  });

  it('drops an answer once a newer ask has started', async () => {
    const answers = freshAnswers();
    const older = deferred<string>();
    const newer = deferred<string>();
    const apply = vi.fn();
    const first = answers.ask(() => older.promise, apply);
    const second = answers.ask(() => newer.promise, apply);
    newer.resolve('newer');
    await second;
    older.resolve('older');
    await first;
    expect(apply.mock.calls).toEqual([['newer']]);
  });

  it('passes a failed ask on to the caller', async () => {
    const answers = freshAnswers();
    await expect(answers.ask(() => Promise.reject(new Error('down')), vi.fn())).rejects.toThrow(
      'down',
    );
  });
});
