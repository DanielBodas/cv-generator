# Original CV — MongoDB and version history

Original visual renderer and section controls are preserved from main (`02b50c7`). The branch removes public CV JSON from the current source tree/build, instead loading the exact master config and section data from a dedicated MongoDB database `cvstudio_data`. The existing profile photo is served only by the authenticated `/api/photo` function. Previous Git history and production are unchanged; making the repository private is a separate access decision.

## Data model
- `workspaces`: one owner document with the working draft `{masterConfig, sectionsData}` and a revision for automatic saves.
- `versions`: immutable snapshots of each named version, including the original import. Restoring first creates a safety snapshot of the current draft. No history is overwritten.
- The original editor, PDF print, data editing, layouts and customization all remain. ATS development is deliberately postponed.

## Deployment
`npm ci`, `npm run preflight`. Preview branch `feature/cv-mongodb-history` requires server-side variables `CV_ALLOWED_EMAIL`, `CV_ORIGIN` (HTTPS origin), `CV_MONGODB_URI` (scoped DB account), `CV_DB_NAME=cvstudio_data`, `CV_AUTH_SECRET` and `CV_PREVIEW_KEY_HASH` (SHA-256 of a strong unique preview code). Production requires `CV_DB_NAME=cvstudio_data`, independent Google web client configuration and secret; the preview code cannot work in production. No mock fallback or public JSON. Never commit private CV values.

## Access audit
`access_logs` stores successful login/logout events, authenticated method, session ID, timestamp and coarse OS/browser. Google logs verified email; shared code cannot identify a person and is explicitly shown unverified. Passwords, codes, raw user agents and IPs are not stored. Only the authenticated CV owner can view latest 100 events. Older session cookies require a fresh login after audit activation.

## Google sign-in
Configure a Google OAuth web client with the Authorized JavaScript origin for the exact production domain. No client secret or redirect URI is needed for GIS popup ID-token verification. Set `CV_GOOGLE_CLIENT_ID` only in Production. The protected Preview uses code auth with five attempts per 15-minute window and the same private CV database with first-edit safeguards. The production environment is Google-only, validates verified owner email and audience, and uses a signed five-minute nonce cookie to bind the credential to the login page. Production must use independent auth secret, origin and scoped MongoDB credentials; never enable preview code there.

Preview intentionally uses the same durable CV database as production. The branch is protected by Vercel and code authentication with a five-attempt rate limit. The interface identifies real data; each development session creates an immutable safety snapshot before its first edit. Revision checks reject stale writes; restoration also saves the current draft.
