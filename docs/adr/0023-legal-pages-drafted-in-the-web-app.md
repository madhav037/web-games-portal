# Legal pages are drafted in the web app, behind one draft switch, with an email Contact address

Status: provisional (spec #135, planned 2026-12-10 without a grilling). Built 2026-12-10 by #136–#139 on the integration branch `135-legal-pages`. The owner has not yet answered any of the provisional decisions below, so every one of them stays provisional until the owner keeps or changes it.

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

## Provisional decisions (owner: keep / change)

The spec's planner picked these without a grilling. Each is built as written; none is decided until the owner answers.

1. Contact is a shown email address (`mailto:`) from `CONTACT_EMAIL`, not a form.
2. `CONTACT_EMAIL` is optional while `SITE_INDEXING` is off (the pages say "being set up") and required when it is on.
3. The routes are `/privacy`, `/terms` and `/contact`.
4. The text lives in TSX components in the web app, with no MDX or Markdown package.
5. One switch, `legalDraft` in `apps/web/lib/legal.ts`, controls the Draft notice, `noindex` and the sitemap for all three pages together.
6. The Draft notice reads "Draft: owner and legal review before launch." and sits under the H1.
7. After the draft ends, the pages are indexable (under `SITE_INDEXING`) and listed in the pages sitemap.
8. The footer links appear on every page, the Game page included.
9. The sign-in sheet carries a "By signing in you agree to our Terms and Privacy policy" line with no checkbox. The design pick (#136, line A) puts it under the sign-in choices, on the sign-in step only, with both links opening in a new tab.
10. The policy describes only what is live today; each later data flow updates it in the same PR (the "keep the policy true" rule above).
11. The operator's legal name, postal address, governing law, hosting provider and DMCA agent stay as visible `[owner: …]` placeholders.
12. Children: general audience, not directed to under-13s; an under-13 Account we learn of is deleted; parents write to the Contact address.
13. US-first, with short California (CCPA/CPRA) and EU/UK (GDPR) rights sections, all handled through the Contact address.
14. Each page shows a last-updated date kept in `lib/legal.ts` (shown as a US long date, "December 10, 2026").
15. The Contact page makes no response-time promise.
16. English only.
17. The work is numbered spec 16 of month 2.

The design picks (#136) and the smaller choices made while building (#137–#139) are listed with "owner: keep / change" in the run log on #135.
