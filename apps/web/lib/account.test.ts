import { describe, expect, it } from 'vitest';
import {
  ageAnswerFor,
  avatarLetter,
  forgetSignedIn,
  libraryCountLine,
  readAgeAnswer,
  readSignedInLetter,
  rememberSignedIn,
  saveAgeAnswer,
} from './account';
import { memoryStorage } from './memory-storage';
import { readGuestRatings, setGuestRating } from './guest-ratings';
import { readRecentGames, rememberGame } from './recent-games';

describe('age answer on this device', () => {
  it('starts unanswered and keeps an answer once given', () => {
    const storage = memoryStorage();
    expect(readAgeAnswer(storage)).toBeUndefined();

    saveAgeAnswer(storage, 'refused');

    expect(readAgeAnswer(storage)).toBe('refused');
  });

  it('ignores anything that is not an answer', () => {
    expect(readAgeAnswer(memoryStorage({ 'age-answer': 'maybe' }))).toBeUndefined();
    expect(readAgeAnswer(undefined)).toBeUndefined();
  });

  it('counts a birth year as 13 or older only when every birthday in it is 13 years back', () => {
    expect(ageAnswerFor(2012, 2026)).toBe('adult');
    expect(ageAnswerFor(2013, 2026)).toBe('refused');
    expect(ageAnswerFor(2020, 2026)).toBe('refused');
    expect(ageAnswerFor(1950, 2026)).toBe('adult');
  });
});

describe('signed-in hint on this device', () => {
  it('shows the first character of the email, upper-cased', () => {
    expect(avatarLetter('sam@example.com')).toBe('S');
    expect(avatarLetter('7up@example.com')).toBe('7');
    expect(avatarLetter(null)).toBe('?');
  });

  it('remembers the letter at sign-in and forgets it at sign-out', () => {
    const storage = memoryStorage();
    expect(readSignedInLetter(storage)).toBeNull();

    rememberSignedIn(storage, 'sam@example.com');
    expect(readSignedInLetter(storage)).toBe('S');

    forgetSignedIn(storage);
    expect(readSignedInLetter(storage)).toBeNull();
  });

  it("clears the device's Recently played when a signed-in device forgets the Account", () => {
    const storage = memoryStorage();
    rememberSignedIn(storage, 'sam@example.com');
    rememberGame(storage, {
      slug: 'golf-orbit',
      title: 'Golf Orbit',
      thumbnailUrl: 'https://x/g.png',
    });

    forgetSignedIn(storage);

    expect(readRecentGames(storage)).toEqual([]);
  });

  it("clears the device's Guest Ratings when a signed-in device forgets the Account", () => {
    const storage = memoryStorage();
    setGuestRating(storage, 'golf-orbit', 1);
    rememberSignedIn(storage, 'sam@example.com');

    forgetSignedIn(storage);

    expect(readGuestRatings(storage)).toEqual([]);
  });

  it("keeps a Guest's Recently played when there was no Account to forget", () => {
    const storage = memoryStorage();
    rememberGame(storage, {
      slug: 'golf-orbit',
      title: 'Golf Orbit',
      thumbnailUrl: 'https://x/g.png',
    });

    forgetSignedIn(storage);

    expect(readRecentGames(storage).map(({ slug }) => slug)).toEqual(['golf-orbit']);
  });
});

describe('the Library counts on the account page', () => {
  it('counts Favorites and Recently played', () => {
    expect(libraryCountLine({ favorites: 6, recentlyPlayed: 12 })).toBe(
      '6 Favorites · 12 Recently played',
    );
  });

  it('names one Favorite in the singular', () => {
    expect(libraryCountLine({ favorites: 1, recentlyPlayed: 0 })).toBe(
      '1 Favorite · 0 Recently played',
    );
  });
});
