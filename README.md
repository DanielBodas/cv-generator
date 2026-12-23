# CV Studio V2

V2 separates the master career record from version-specific selections and style. Import V1's backup `{masterConfig, sectionsData}` to preserve the text of the original sections. The initial local version contains fictional demo data, and Vite does not copy old personal JSON or photographs to its output. The original source remains on main and the old ATS branch. No private data should be committed.

`npm ci`, `npm run preflight`, `npm run dev`. Export PDF through the browser print dialog; text stays selectable. ATS format is text-first, not a guarantee of matching or ranking.

Preview: only the `feature/cv-studio` branch with Vercel Preview, `CV_DB_NAME=cvstudio_preview`, `CV_PREVIEW_KEY_HASH` (SHA-256 of a strong unique preview code), `CV_MONGODB_URI` (dedicated account with readWrite only in preview DB), `CV_AUTH_SECRET` (random server-side 32+ characters), `CV_ALLOWED_EMAIL` and `CV_ORIGIN` (HTTPS branch origin). The production configuration requires `CV_GOOGLE_CLIENT_ID` (registered Google web client), separate `CV_DB_NAME=cvstudio_production` and distinct secrets; preview code cannot work in production. API fails closed with missing or mismatched settings. Sessions have signed HttpOnly Secure cookies; updates are revision checked to protect concurrent edits. Demo data remains local and is not automatically uploaded when signing in.
