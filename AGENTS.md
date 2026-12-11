# Project notes

Only app: `apps/web-react` (multi-clinic model: VetTempo platform, clinics with owner/vet members and linked clients; active clinic in `ClinicProvider` + localStorage `vettempo-clinic`). Feature list: `apps/web-react/FEATURES.md`.
The old Flutter app (and its Cloud Functions) is archived on the `archive/mobile-flutter` branch.

## Conventions
- UI text goes through `t()` from `src/i18n` (pt + en dictionaries in `src/i18n/pt.ts` / `en.ts`; en is type-checked for missing keys). Language is per device (localStorage) and switching reloads.
- Shared helpers: `lib/format.ts` (dates, labels, `errorMessage`), `components/ui/Confirm.tsx` (`useConfirm`),
  `components/ui/Menu.tsx`, `components/ui/MonthGrid.tsx`. Use them instead of `window.confirm` or new formatters.
- Any UI/UX change: follow `apps/web-react/DESIGN.md` plus the `frontend-design` and `interface-kit`
  skills (`~/.agents/skills/`).
- UX rules for every action: async buttons show `loading`, disable their siblings, and guard
  re-entry (one click = one call = one toast). Never switch context (active clinic, page, tab)
  as a side effect of an action; add the result and point to it with an anchored hint
  (`@radix-ui/react-popover`, see `ClinicSwitcher` `ClinicHint`). Tooltips are hover/focus-only
  labels and never carry information the user needs on touch.
- Data hooks: `useClinic`, `useClinicMembers`, `useClinicClients`, `useClinicRooms`, `useClinicRequests`, `useClients` (wrapper), `useRooms`, `useRequests`, `useVetAppointments` (clinic-scoped).

## Verification
- Typecheck: `npm run typecheck --workspace @vetplus/web`
- Unit tests: `npm test` (root, all workspaces)
- Build: `npm run build`
- Firestore rules tests (needs Java + firebase-tools):
  `firebase emulators:exec --only firestore --project demo-vetplus "npm run test:rules"`
- Cloud Functions (`functions/`, standalone package, not in workspaces):
  `npm --prefix functions run build`, `npm --prefix functions test`
- Deploy functions: `firebase deploy --only functions`. One-time setup:
  `firebase functions:secrets:set GOOGLE_OAUTH_CLIENT_SECRET` and
  `GOOGLE_OAUTH_CLIENT_ID` in `functions/.env.vetplus-digital`.
- `npm run lint` is broken (eslint not installed).
- Storage rules call `firestore.get()` (clinic branding uploads). That needs the Storage service agent
  `service-997739068545@gcp-sa-firebasestorage.iam.gserviceaccount.com` to have
  `roles/firebaserules.firestoreServiceAgent` (granted 2026-11-27); without it uploads fail with
  `storage/unauthorized`.

## Workflow preference
- Commit messages: no "Generated with Devin" line and no "Co-Authored-By: Devin" trailer.
- The user tests on the live site: after every finished change, commit, push to `main` and run
  `npm run deploy` (plus `firebase deploy --only firestore|storage` when rules/indexes change)
  without asking.

## Deploy
- Firebase Hosting site `vettempo-app` (project vetplus-digital, deploy target `app`):
  `npm run deploy` (root) builds with base `/` (Firebase config from `apps/web-react/.env.local`)
  and runs `firebase deploy --only hosting:app`.
- Live URL: https://app.vettempo.com (`https://vettempo-app.web.app` still works as the Firebase
  default domain).
- Cache headers (firebase.json): `/index.html` + `*.html` are `no-cache` (new releases reach open
  tabs immediately — no stale JS), hashed `/assets/**` is `immutable` for a year, `/brand/**` and
  icons get 1 day.
- GitHub Pages (https://ferrodude.github.io/flutter_vet_app/) is now only a redirect stub that
  forwards to app.vettempo.com (keeps already-printed QR tags `/t/:petId` working). Publish it
  once with `npm run deploy:gh-redirect`; edit `TARGET` in `scripts/gh-pages-redirect/index.html`
  to flip it.
- Landing site: Firebase Hosting site `vettempo-site` (target `landing`), static files in
  `sites/landing/` (PT + EN coming-soon page, privacy policy, 404). `npm run deploy:landing`.
  `/t/:id` 302-redirects to `https://app.vettempo.com/t/:id` — QR tags point here.
  Live on vettempo.com (DNS at my.dominios.pt: A @ → 199.36.158.100, TXT `hosting-site=vettempo-site`);
  www.vettempo.com CNAME → vettempo-site.web.app, Firebase redirects it to the apex. The
  *.web.app/*.firebaseapp.com fallback hosts JS-redirect to vettempo.com. The app's
  `/privacidade.html` 301s to the landing policy.
- Landing app screenshots (`sites/landing/shots/{pt,en}/*.webp`) are real app components rendered
  with mock data by the dev-only harness `apps/web-react/landing-shots.html` (+ `src/landing-shots/`).
  After UI changes, regenerate with `node scripts/landing-shots.mjs` (installs pinned playwright +
  sharp into %TEMP% on first run). Print QR for vettempo.com: `sites/landing/qr/vettempo-qr.{svg,png}`.
- Custom domain app.vettempo.com (DNS at my.dominios.pt: CNAME app → vettempo-app.web.app). If the
  domain/subdomain ever changes, update: Firebase Hosting custom domain + DNS, Firebase Auth
  authorized domains, Google OAuth JS origins, `APP_URL` in `functions/src/gcal/sync.ts`, `TARGET`
  in `scripts/gh-pages-redirect/*.html`, and `VITE_TAG_BASE_URL` (QR tags — set to
  https://vettempo.com in `apps/web-react/.env.production`).
- Router uses `basename={import.meta.env.BASE_URL}`; never hardcode `/` for asset or SW paths.

## Auth emails
- Every app email (vet invite, client access, forgot password) is the Firebase Auth **Password
  reset** template (`sendPasswordResetEmail`), sent from `noreply@vettempo.com` (custom sender
  domain verified 2026-12; SPF/DKIM records at my.dominios.pt).
- Template source: `scripts/email-templates/password-reset.html` (static bilingual PT/EN, uses
  `%LINK%`/`%EMAIL%`). Firebase blocks body/subject edits in the console: changes go through
  Firebase Support (case 10436438) with the subject + full HTML.

## Accounts
- No in-app sign-up. Rules forbid self-created profiles.
- Vets: `GOOGLE_CLOUD_PROJECT=vetplus-digital npm run create-vet -- <email> "<name>"` creates the
  staff user but does NOT attach a clinic — membership is added by a clinic owner via the
  `createClinicVet` callable. Uses the gcloud Application Default Credentials
  (`gcloud auth application-default login` once, with the project owner's Google account).
  No service-account key file needed.
- Clients: added by clinic staff in the app (`clinicService.addClinicClient` callable).
