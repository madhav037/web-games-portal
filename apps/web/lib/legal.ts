import { readContactEmail, readSiteIndexing } from './env';

export const legalDraft = true;

export const privacyPath = '/privacy';

export const privacyWithAdsUpdated = '2026-12-23';

export const termsPage = { path: '/terms', label: 'Terms', updated: '2026-12-10' };

export const contactPage = { path: '/contact', label: 'Contact', updated: '2026-12-10' };

export const legalPages = [
  { path: privacyPath, label: 'Privacy', updated: '2026-12-20' },
  termsPage,
  contactPage,
];

const updatedDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });

export const formatUpdated = (isoDate: string) => updatedDate.format(new Date(isoDate));

export const contactEmail = () =>
  readContactEmail(process.env.CONTACT_EMAIL, readSiteIndexing(process.env.SITE_INDEXING));
