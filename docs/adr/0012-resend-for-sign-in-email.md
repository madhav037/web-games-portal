# Resend sends the sign-in emails

Email-link sign-in (T10) needs a transactional email vendor, which technical design §23 left open for month 2. Resend was chosen on 2026-12-10 from a comparison of Resend, Postmark, Amazon SES, Brevo, Mailgun and SendGrid [V 2026-12-10, vendor pricing pages]: it is free up to 3,000 emails a month (100 a day) and $20 a month up to 50,000; it has a plain JSON HTTP API, so the API calls it with `fetch` and adds no SDK package; and it has a US region. The sender sits behind one small mail-sending function, so a switch to another vendor touches one place.

Every vendor needs our own verified domain before it will mail real people; Resend's sandbox only mails the account owner's address. Until a domain is bought with the hosting decision (B13, T9/T16), sign-in is built and tested on localhost with the sandbox, and CI uses a small fake of Resend's API (`infra/ci`, like the fake Playgama). The API key is a secret in the env schema, never logged.

Considered and rejected: Postmark (100 a month free, manual account review); Amazon SES (cheapest at scale, but every request must be SigV4-signed, which means the AWS SDK, and leaving its sandbox needs a review); SendGrid (free plan retired in 2025); Mailgun (multipart form API); Brevo (account approval, EU vendor).
