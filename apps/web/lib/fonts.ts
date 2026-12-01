import { Fredoka, Nunito } from 'next/font/google';

const fredoka = Fredoka({
  weight: ['600', '700'],
  subsets: ['latin'],
  variable: '--font-fredoka',
});

const nunito = Nunito({
  weight: ['600', '700', '800'],
  subsets: ['latin'],
  variable: '--font-nunito',
});

export const fontVariables = `${fredoka.variable} ${nunito.variable}`;
