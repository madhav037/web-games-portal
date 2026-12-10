# The admin two-factor set-up shows a QR code drawn in the browser by `qrcode`

The admin panel's two-factor set-up first offered only an `otpauth://` link and a key to type by hand. Typing a 32-letter key from a computer screen into a phone is slow and error-prone, and the owner asked for a QR code. The page now draws a QR code of the same `otpauth://` link with the `qrcode` package (MIT, no runtime dependencies in the browser build). The page loads the package with a dynamic import, so it never reaches the public pages' JavaScript. The code is drawn in the browser as a data URL, so the secret never goes to a third-party QR service. The link and the typed key stay as fallbacks.

## Considered options

- **A hosted QR image API.** Rejected: it would send the TOTP secret to a third party.
- **Server-side rendering in the API.** Rejected: it would add an endpoint and still put the secret in a response body, for no gain over drawing it in the browser.
