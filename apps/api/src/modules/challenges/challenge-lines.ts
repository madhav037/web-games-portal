export const challengeLines = {
  'play-with-me': 'Play this with me',
  'try-this-one': 'You have to try this one',
  'your-turn': 'Your turn next!',
  'beat-me': 'Think you can beat me?',
} as const;

export type ChallengeLineKey = keyof typeof challengeLines;

export const challengeLineKeys = Object.keys(challengeLines) as ChallengeLineKey[];

export const challengeLineList = challengeLineKeys.map((key) => ({
  key,
  text: challengeLines[key],
}));
