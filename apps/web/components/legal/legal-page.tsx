import type { ReactNode } from 'react';
import { formatUpdated, legalDraft } from '../../lib/legal';
import { Icon } from '../ui/icon';

export type LegalSection = { id: string; title: string; body: ReactNode };

type Props = {
  title: string;
  updated: string;
  sections: LegalSection[];
  intro?: ReactNode;
  contents?: boolean;
};

function DraftNotice() {
  return (
    <p
      role="note"
      className="mt-3.5 flex max-w-[64ch] items-center gap-2.5 rounded-md border-line border-ink bg-panel px-3.5 py-2.5 font-extrabold"
    >
      <span className="flex-none rounded-sm px-2.5 py-1 font-display font-bold sun-surface">
        Draft
      </span>
      <span>
        <span className="sr-only">{': '}</span>owner and legal review before launch.
      </span>
    </p>
  );
}

function Contents({ sections }: { sections: LegalSection[] }) {
  return (
    <ol className="list-decimal pl-5 marker:font-extrabold marker:text-soft max-lg:pb-3">
      {sections.map(({ id, title }) => (
        <li key={id}>
          <a
            href={`#${id}`}
            className="inline-flex min-h-11 items-center font-bold text-ink underline-offset-3 hover:underline lg:min-h-9"
          >
            {title}
          </a>
        </li>
      ))}
    </ol>
  );
}

export function LegalPage({ title, updated, sections, intro, contents = true }: Props) {
  return (
    <main className="page-container pt-4 pb-6">
      <h1 className="text-display-xl">{title}</h1>
      <p className="mt-2.5 text-sm font-extrabold text-soft">
        Last updated <time dateTime={updated}>{formatUpdated(updated)}</time>
      </p>
      {legalDraft && <DraftNotice />}
      <div
        className={
          contents
            ? 'mt-4 lg:mt-8 lg:grid lg:grid-cols-[260px_minmax(0,64ch)] lg:items-start lg:gap-14'
            : 'mt-6'
        }
      >
        {contents && (
          <nav
            aria-label="On this page"
            className="border-b-line border-ink lg:sticky lg:top-4 lg:border-r-line lg:border-b-0 lg:border-skeleton lg:pr-6"
          >
            <details className="group lg:hidden">
              <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
                <span className="display-title">On this page</span>
                <Icon name="chevron" size={20} className="group-open:rotate-180" />
              </summary>
              <Contents sections={sections} />
            </details>
            <div className="max-lg:hidden">
              <p className="mb-2 display-title">On this page</p>
              <Contents sections={sections} />
            </div>
          </nav>
        )}
        <div className="max-w-[64ch]">
          {intro}
          {sections.map(({ id, title: heading, body }) => (
            <section
              key={id}
              id={id}
              aria-labelledby={`${id}-heading`}
              className="mt-8 scroll-mt-4 lg:first:mt-0 [&_li+li]:mt-1.5 [&_p+p]:mt-2.5 [&_p+ul]:mt-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul+p]:mt-2.5"
            >
              <h2 id={`${id}-heading`} className="mb-2.5 text-display-md">
                {heading}
              </h2>
              {body}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
