# The email link is a random stored token redeemed by a POST, and Passport handles Google only

Technical design §9.3 planned the email link as "a signed one-time token" through a Passport strategy. Decided on 2026-12-10 instead:

- **The token is random, not signed.** 256 random bits; only its hash is stored, in Redis, for 15 minutes, and redeeming it deletes it. Single use needs storage anyway, so a signature would add a key to manage and nothing else.
- **The link opens a confirm page; a button signs in.** The link goes to `/sign-in/confirm?token=…`, and a "Sign in" button POSTs the token. Mail scanners (such as Outlook Safe Links) open links on their own and would burn a GET-redeemed token, and a GET sign-in lets an attacker mail their own link to someone and sign them into the attacker's Account (login CSRF). The link still works on any device, not just the one that asked for it; the age question appears on the confirm page only when the link would create a new Account on a device with no age answer.
- **Passport is used for Google only** (`passport-google-oauth20`). An email-link Passport strategy would add a package for about two endpoints, so that flow is a plain auth service. Both flows end in the same session code. T10 (login lives in the API) is unchanged.

Entering an email always answers "Check your email", whether or not an Account exists, so sign-up and sign-in are one flow and the form does not reveal who has an Account. A Google sign-in whose verified email matches an Account links to that Account.

Diagram: `docs/diagrams/accounts.html` (open it from a local checkout; GitHub shows HTML as source).
