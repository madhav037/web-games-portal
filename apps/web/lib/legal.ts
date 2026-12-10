import { readContactEmail, readSiteIndexing } from './env';

export const legalDraft = true;

export const privacyPath = '/privacy';

export const legalPages = [{ path: privacyPath, label: 'Privacy', updated: '2026-12-10' }];

const updatedDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });

export const formatUpdated = (isoDate: string) => updatedDate.format(new Date(isoDate));

export const contactEmail = () =>
  readContactEmail(process.env.CONTACT_EMAIL, readSiteIndexing(process.env.SITE_INDEXING));
