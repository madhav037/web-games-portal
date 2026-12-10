import type { Mail } from '../../common/mailer.js';

export function signInEmail(to: string, link: string): Mail {
  return {
    to,
    subject: 'Your Playnest sign-in link',
    text: `Tap this link to sign in to Playnest. It works once, for 15 minutes, on any device:\n\n${link}\n\nDidn't ask for it? Ignore this email and nothing happens.\n`,
  };
}
