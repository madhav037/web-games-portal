# Legal pages are drafted in the web app, behind one draft switch, with an email Contact address

Status: provisional (spec #135, planned 2026-12-10 without a grilling; the owner keeps or changes it)

The site needs a privacy policy, terms and a contact page before the beta, because Google asks for a linked privacy policy before it puts the sign-in app in production status, and technical design §15 promises that data processing is listed in a privacy policy. Nobody on the team is a lawyer, and the owner owns legal pages and compliance. We therefore ship the three Legal pages as hand-written pages in the web app (`/privacy`, `/terms`, `/contact`), written in TSX with one shared layout and no new package. One constant, `legalDraft` in `apps/web/lib/legal.ts`, shows the Draft notice on all three, marks them `noindex, follow` and keeps them out of the sitemap until the owner turns it off after a legal review. Facts only the owner can supply (legal name, postal address, governing law, hosting provider, DMCA agent) stay as visible `[owner: …]` placeholders and are never invented.

The Contact address is an email address from a new web env value, `CONTACT_EMAIL`, shown as a `mailto:` link. It may be empty while `SITE_INDEXING` is off, and the web app refuses to start with indexing on and no address, so we cannot launch without a way to be reached.

The privacy policy describes only what the code does today. From now on, a change that adds or changes a data flow (a cookie, a vendor, a stored field about a Player, analytics or ads) updates `/privacy` and its last-updated date in the same PR, the same way diagrams stay true.

## Considered options

- **A contact form with an API endpoint that emails us through Resend.** Rejected for now: it would store or send personal data typed by people who may be under 13, needs spam and abuse protection, and adds an endpoint, a rate limit and a mail template, for no gain over a `mailto:` link at our size. Reversible later behind the same Contact page.
- **MDX or a Markdown renderer for the text.** Rejected: a new package for three pages that change rarely; TSX keeps the text reviewable in a PR with no build change.
- **A hosted policy generator (Termly, iubenda and similar).** Rejected: a new vendor, usually paid, and it would describe a generic site instead of what our code stores.
- **Publishing the drafts as final and indexable.** Rejected: an unreviewed policy presented as final is worse than a clearly marked draft.

## Consequences

- The legal pages make no API calls and render during an API outage.
- The cookie-consent and GA4 spec is the first to follow the "keep the policy true" rule.
- Launching the pages is a one-line PR (`legalDraft = false`) after the owner fills the placeholders and the review is done.
