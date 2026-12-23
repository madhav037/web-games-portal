import { clearGuestRatings } from './guest-ratings';
import { clearRecentGames } from './recent-games';

export type AgeAnswer = 'adult' | 'refused';

export const ageAnswerKey = 'age-answer';
export const signedInKey = 'signed-in';
const accountAge = 13;
const listeners = new Set<() => void>();

export function readAgeAnswer(storage: Storage | undefined): AgeAnswer | undefined {
  try {
    const answer = storage?.getItem(ageAnswerKey);
    return answer === 'adult' || answer === 'refused' ? answer : undefined;
  } catch {
    return undefined;
  }
}

export function saveAgeAnswer(storage: Storage | undefined, answer: AgeAnswer): void {
  try {
    storage?.setItem(ageAnswerKey, answer);
  } catch (error) {
    console.warn('This browser would not keep the age answer', error);
  }
}

export function ageAnswerFor(birthYear: number, thisYear: number): AgeAnswer {
  return thisYear - birthYear - 1 >= accountAge ? 'adult' : 'refused';
}

export function avatarLetter(email: string | null): string {
  return email?.charAt(0).toUpperCase() || '?';
}

export function libraryCountLine({
  favorites,
  recentlyPlayed,
}: {
  favorites: number;
  recentlyPlayed: number;
}): string {
  return `${favorites} ${favorites === 1 ? 'Favorite' : 'Favorites'} · ${recentlyPlayed} Recently played`;
}

export function readSignedInLetter(storage: Storage | undefined): string | null {
  try {
    return storage?.getItem(signedInKey) ?? null;
  } catch {
    return null;
  }
}

function writeSignedIn(storage: Storage | undefined, letter: string | null): void {
  try {
    if (letter === null) storage?.removeItem(signedInKey);
    else storage?.setItem(signedInKey, letter);
  } catch (error) {
    console.warn('This browser would not keep the sign-in hint', error);
  }
  showSignedIn(letter);
  listeners.forEach((listener) => listener());
}

function showSignedIn(letter: string | null): void {
  if (typeof document === 'undefined') return;
  if (letter === null) delete document.documentElement.dataset.signedIn;
  else document.documentElement.dataset.signedIn = '';
}

export function rememberSignedIn(storage: Storage | undefined, email: string | null): void {
  writeSignedIn(storage, avatarLetter(email));
}

export function forgetSignedIn(storage: Storage | undefined): void {
  const wasSignedIn = readSignedInLetter(storage) !== null;
  writeSignedIn(storage, null);
  if (!wasSignedIn) return;
  clearRecentGames(storage);
  clearGuestRatings(storage);
}

export function subscribeToSignedIn(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== signedInKey && event.key !== null) return;
    showSignedIn(event.key === null ? null : event.newValue);
    listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}
