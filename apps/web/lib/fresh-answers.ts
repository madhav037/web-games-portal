export interface FreshAnswers {
  changed(): void;
  ask<T>(load: () => Promise<T>, apply: (answer: T) => void): Promise<void>;
}

export function freshAnswers(): FreshAnswers {
  let asks = 0;
  let changes = 0;
  const ask = async <T>(load: () => Promise<T>, apply: (answer: T) => void): Promise<void> => {
    const mine = ++asks;
    const since = changes;
    const answer = await load();
    if (mine !== asks) return;
    if (since !== changes) return ask(load, apply);
    apply(answer);
  };
  return {
    changed: () => {
      changes += 1;
    },
    ask,
  };
}
