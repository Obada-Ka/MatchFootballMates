# MatchFootballMates

A web app for a football club: players see upcoming matches, take one of the limited seats or join the waitlist, and follow their match scores with weekly, monthly and all-time totals and averages.

> Status: in development. The MVP is built in small steps, one pull request per step (see [Roadmap](#roadmap)).

## Features (MVP)

- **Sign in with Google.** No passwords; players pick the display name others see.
- **Public match list.** Anyone can see upcoming matches, kick-off time, location and free seats. Player names are shown only to signed-in users.
- **Matches.** Admins create, edit and cancel matches at `/admin/matches` (kick-off is entered in the club time zone). Everyone can browse `/matches` and open a match; player names are only sent to signed-in users. The landing page shows the next matches with an entrance animation.
- **Seats and waitlist.** Each match has a seat limit. When it is full, players join a waitlist; if someone cancels before kick-off, the first player waiting gets the seat automatically. Two people can never take the last seat at the same time.
- **Match scores.** Admins give each player one official score per match, from 1 to 10 in half points, with the position played. Scores can be corrected for 7 days after kick-off.
- **Stats.** A ranking with each player's matches, total points and average for the week, the month and all time, plus a full history page per player.
- **Roles.** Player, admin and super admin, checked by one central permission policy.
- **Languages.** German, English and Arabic (right to left).
- **Themes.** Light, dark and system.
- **Responsive.** Works from phone (375 px) to desktop (1440 px).

## Tech stack

| Part | Choice |
|---|---|
| App | Next.js (App Router), React, TypeScript (strict) |
| Styling | Tailwind CSS |
| Auth | Auth.js (NextAuth v5), Google provider, database sessions |
| Database | PostgreSQL 17 with Prisma |
| Languages | next-intl (`/de`, `/en`, `/ar`) |
| Tests | Vitest (unit and integration against real Postgres), Playwright (end to end) |

## Getting started

Requirements: Node.js 24, npm, Docker Desktop.

```bash
git clone git@github.com:Obada-Ka/MatchFootballMates.git
cd MatchFootballMates
npm install
npm run db:up        # start Postgres 17 (dev on 5432, tests on 5433) in Docker
npm run db:migrate   # apply migrations to the dev database
npm run dev
```

The app runs at http://localhost:3000. Sign-in and the other features are added step by step; their setup is documented here as each step lands.

Without environment variables the app uses these local Docker databases (non-secret, local only):

| Purpose | Default URL |
|---|---|
| Dev (`DATABASE_URL`, `DIRECT_URL`) | `postgresql://mfm:mfm@localhost:5432/mfm` |
| Tests (`TEST_DATABASE_URL`) | `postgresql://mfm:mfm@localhost:5433/mfm_test` |

Real deployments must set the variables below. Prisma 7 has one datasource URL: migrations use `DIRECT_URL` (then `DATABASE_URL`), the app uses `DATABASE_URL` through the `pg` driver adapter.

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm test` | Unit tests (Vitest) |
| `npm run test:integration` | Integration tests against the real test Postgres (needs Docker, run `npm run db:up` first) |
| `npm run db:up` | Start the dev and test databases in Docker |
| `npm run db:migrate` | Create and apply migrations in development |
| `npm run db:deploy` | Apply existing migrations |
| `npm run db:generate` | Generate the Prisma client (also runs on `npm install`) |
| `npm run test:e2e` | End-to-end tests (Playwright, production build, test database) |
| `npm run test:e2e:install` | Install the Playwright Chromium browser (once) |

## Environment variables

Set these in your environment or a local `.env` file. Never commit a real `.env` file.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Pooled Postgres connection used by the app |
| `DIRECT_URL` | Direct Postgres connection used by migrations |
| `TEST_DATABASE_URL` | Postgres database used by integration tests |
| `AUTH_SECRET` | Secret for Auth.js sessions |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Google OAuth client |
| `BOOTSTRAP_SUPER_ADMIN_EMAIL` | The email that becomes the first super admin on sign-up |
| `CLUB_TIME_ZONE` | Time zone for match times and weekly or monthly stats (default `Europe/Berlin`) |
| `DATABASE_POOL_MAX` | Optional pool size per server instance. Use `1` on Netlify with the Supabase transaction pooler |

## Permissions

There are three roles: `PLAYER`, `ADMIN` and `SUPER_ADMIN`. Each role includes everything the one before it can do.

| Action | Player | Admin | Super admin |
|---|:---:|:---:|:---:|
| `registration:join` | yes | yes | yes |
| `registration:cancelOwn` (own registration only) | yes | yes | yes |
| `stats:view` | yes | yes | yes |
| `history:view` | yes | yes | yes |
| `match:manage` | no | yes | yes |
| `registration:remove` | no | yes | yes |
| `attendance:mark` | no | yes | yes |
| `rating:write` (never for yourself) | no | yes | yes |
| `role:assign` (never for yourself) | no | no | yes |

Call sites name an action (`assertCan(actor, "match:manage", null)`), never a role. New personas only change the grant lists in `src/server/authz/policy.ts`. Failures are `DomainError`s with the code `UNAUTHENTICATED` or `FORBIDDEN`.

## Authentication

Sign-in is Google only (Auth.js v5, `next-auth@5.0.0-beta.32`, still a beta tag, with `@auth/prisma-adapter`). Sessions live in the database and last 30 days; the role is re-read on every request, so a role change applies at once. Only Google accounts with a verified email can sign in, and the email is stored in lowercase. Emails are never shown in the UI.

**The MVP sends no emails.** There is no email provider, no magic link and no password.

**Setup.**

1. In Google Cloud Console create an OAuth client of type *Web application*.
2. Add the authorized redirect URI `http://localhost:3000/api/auth/callback/google` (and the production URL later, same path).
3. Set `AUTH_SECRET` (generate one with `npx auth secret`; it prints the value, so do not commit it), `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`, and optionally `BOOTSTRAP_SUPER_ADMIN_EMAIL`, in `.env`. Behind a proxy or on a host that is not `localhost`, also set `AUTH_TRUST_HOST=true` (or `AUTH_URL`).

**Display names.** Google's name is used as the first display name. Anyone without a name is sent to `/<locale>/me` until they choose one (2 to 40 characters; names do not have to be unique). Everyone can change it there later.

**Private routes.** `/<locale>/me`, `/stats`, `/admin` and `/players` need a session. `src/proxy.ts` redirects requests without a session cookie to `/<locale>/login?callbackUrl=...` (no database call); the `(app)` layout and the server actions do the real check. The login page only follows same-origin relative `callbackUrl` values.

**First super admin.** The user whose email equals `BOOTSTRAP_SUPER_ADMIN_EMAIL` (case-insensitive) becomes `SUPER_ADMIN` when their account is created.

## Languages and themes

Every page lives under `/[locale]`: `/de`, `/en` and `/ar` (Arabic is right-to-left). A request without a prefix, such as `/` or `/matches`, is redirected by `src/proxy.ts` (next-intl) to the detected locale. Detection order: the `NEXT_LOCALE` cookie, then `Accept-Language` (first match among ar, en, de), then `de`. The language switcher sets the cookie and, for signed-in users, also saves the choice to `users.locale`. After sign-in the saved language is written back to the `NEXT_LOCALE` cookie, so the proxy never needs the database.

**Add a message key.** Add it to all three files: `messages/en.json`, `messages/de.json` and `messages/ar.json`. The types come from `en.json` (`src/i18n/global.d.ts`), so an unknown key is a type error, and `src/i18n/messages.test.ts` fails if the key sets or the ICU placeholders differ. Server components use `getTranslations`, client components `useTranslations`. Format numbers and dates with `src/lib/format.ts` (Arabic uses Western digits).

**Logical classes only.** Use `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s`, `border-e`, `rounded-s`, `rounded-e`. Never `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`, `border-l`, `border-r`, `rounded-l`, `rounded-r`. `src/lib/no-physical-classes.test.ts` enforces it.

**Themes.** Light, dark and system. The choice is stored in the `theme` cookie, and the server renders it as `<html data-theme>`, so there is no flash. Colours come only from semantic tokens (`bg-surface`, `text-accent-text`, ...) defined in `src/app/globals.css`; the values are mirrored in `src/lib/theme-tokens.ts` and checked for WCAG contrast. Do not use `dark:` variants or raw hex values in components. Because the layout reads the cookie, every route is rendered per request: `[locale]/layout.tsx` exports `instant = false` (Cache Components, no static shell).

**Page transitions.** Wrap the content of each `page.tsx` in `<PageTransition>` (not the layout). Links choose the direction: `<ForwardLink href="...">` or `<BackLink href="...">` from `src/components/direction-links.tsx`, or `<Link transitionTypes={["nav-forward"]}>` (`"nav-back"`) from `@/i18n/navigation`. The slides mirror in RTL and are off with reduced motion. Browser Back and Forward do not animate.

## Matches

- **Upcoming list rule.** `/matches` lists every match, scheduled or cancelled, with `kickoffAt >= now - 2 hours`, oldest kick-off first, 20 per page (`?page=`). A match that started less than two hours ago therefore still shows as "Started", and a cancelled match stays visible as "Cancelled" until that window has passed. Display status: cancelled, else started (kick-off reached), else full (seated >= capacity), else open.
- **Editing.** After kick-off only the notes can change; a cancelled match cannot be edited, and cancelling is final and idempotent. Lowering capacity below the seated count is refused. Raising it does not promote the waitlist yet (step 5).
- **Time zone.** The admin form's `datetime-local` value is read in `CLUB_TIME_ZONE`. A time that does not exist (spring-forward gap) is rejected; an ambiguous autumn time takes the earlier instant.
- **Privacy.** Player names are read from the database only for signed-in viewers, so they are not in the HTML or RSC payload of an anonymous request. Emails are never shown.
- **Landing animation.** Plain CSS keyframes in `globals.css`; `<Reveal>` plays the scroll-in animation once, only for content that starts below the fold after hydration. Everything is visible without JS, and `prefers-reduced-motion` turns all animation off.

## End-to-end tests

Playwright smoke tests in `tests/e2e` run against a production build (`next build` and `next start` on port 3210) and the real test Postgres, in Chromium at 375 px (`mobile`) and 1440 px (`desktop`). They cover browsing without an account, private-page redirects, seats and the waitlist, scores, stats, languages and themes, and page transitions and reduced motion. Each spec seeds its own rows (unique `e2e-...` ids) and removes them again; sign-in is a database session row plus the `authjs.session-token` cookie, so Google is never called.

```bash
npm run db:up            # Postgres for the tests on port 5433
npm run test:e2e:install # once: downloads Chromium (on Linux also its system packages)
npm run test:e2e         # builds the app, starts it, runs both projects
```

- The tests use the **test database** (port 5433, `TEST_DATABASE_URL`), never the dev database. They migrate it and empty its tables before the run.
- **Do not run them at the same time as `npm run test:integration`.** Both suites truncate that database. In CI they run in separate jobs, each with its own Postgres service.
- The server env (`DATABASE_URL` and dummy, non-secret `AUTH_*` values) is set inline in `playwright.config.ts`; no `.env` file is needed. `npm run test:e2e` builds first, so stop `npm run dev` before it (both write to `.next`). Set `CI=1` to skip the build and reuse an existing one.
- Failures keep a trace (`npx playwright show-trace test-results/<test>/trace.zip`). CI uploads `playwright-report` and `test-results` as an artifact when the job fails.

## Continuous integration

Every pull request and every push to `main` runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml) on GitHub Actions:

1. `npm ci`, which also generates the Prisma client
2. `npm run lint`
3. `npm run typecheck`
4. `npm test` (unit)
5. `npm run test:integration`, against a Postgres 17 service container
6. `npm run build`

A second job, **End-to-end tests**, runs in parallel on its own Postgres 17 service: it builds the app and runs the Playwright tests (see [End-to-end tests](#end-to-end-tests)).

A pull request is merged only when this check is green. Dependabot keeps the action versions up to date. Deployment to Netlify is the last roadmap step.

## Deploy to Netlify

Production runs on Netlify (Git integration) with Supabase Postgres.

**How it deploys**
- A merge to `main` deploys production. Every pull request gets a deploy preview.
- There are two Supabase projects: **production**, and **preview**, which all deploy previews share.
- `netlify.toml` sets Node 24. Production and deploy previews both run `npx prisma migrate deploy && npm run build`, each against its own database, because the database variables have a different value per deploy context. Branch deploys only build.
- A PR's migrations therefore reach the preview database before they are merged. If one breaks it, reset the preview project; production is never touched.
- Netlify adds its Next.js runtime (the OpenNext adapter) automatically.

**One-time setup**
1. **Supabase:** create **two** projects, for example `matchfootballmates` and `matchfootballmates-preview`. Both fit the free plan. From *Connect* in each, copy two connection strings:
   - **Transaction pooler** (port `6543`) for `DATABASE_URL`, used by the app.
   - **Session pooler** (port `5432`) for `DIRECT_URL`, used by migrations. The direct host is IPv6-only on the free plan, so use the session pooler.
2. **Google Cloud:** add `https://<your-site>.netlify.app/api/auth/callback/google` as an authorized redirect URI on the OAuth client (*Web application*).
3. **Netlify:** *Add new project → Import from GitHub*, pick this repo, and keep the build settings from `netlify.toml`.
4. **Netlify environment variables** (*Project configuration → Environment variables*). Never put these in the repo.

| Variable | Value |
|---|---|
| `DATABASE_URL` | transaction pooler URL (port 6543). **Production** value from the production project, **Deploy previews** value from the preview project |
| `DIRECT_URL` | session pooler URL (port 5432), with the same per-context split |
| `DATABASE_POOL_MAX` | `1` |
| `AUTH_SECRET` | output of `npx auth secret` |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | from the Google OAuth client |
| `AUTH_TRUST_HOST` | `true` |
| `BOOTSTRAP_SUPER_ADMIN_EMAIL` | your Google address, the first super admin |
| `CLUB_TIME_ZONE` | `Europe/Berlin` |

In Netlify, set the two database variables with **"Different value for each deploy context"**: Production gets the production project, and Deploy previews get the preview project. Leave Branch deploys empty. The other variables can share one value. Scoping variables to builds or functions needs a paid Netlify plan; per-context values work on the free plan.

**Previews and sign-in:** Google only accepts redirect URIs that were registered in advance, and every preview has its own URL. So previews can be browsed without signing in (landing page, match list, match pages), but Google sign-in won't work on them. Test signed-in flows locally or after merging.

**After the first deploy:** check that `/` redirects to a language, `/api/auth/providers` lists Google, signing in with the bootstrap address makes you super admin, and you can create a match and take a seat.

## Roadmap

Each step is its own branch and pull request, merged into `main` before the next one starts.

| Step | Scope | Status |
|---|---|---|
| 0 | Project scaffold: Next.js, TypeScript, Tailwind, Vitest | Done |
| 1 | Database: Postgres in Docker, Prisma schema, migrations, integration test setup | Done |
| 2 | Permission policy and domain errors | Done |
| 2b | Languages (de, en, ar with RTL) and themes (light, dark, system) | Done |
| 3 | Google sign-in, sessions, header, profile name | Done |
| 4 | Matches and the landing page | Done |
| 5 | Seats and waitlist | Planned |
| 6 | Attendance and match scores | Planned |
| 7 | Stats and player history | Planned |
| 8 | Role management | Planned |
| 9 | End-to-end tests | Done |
| 10 | Deploy to Netlify (production database, environment variables, Google OAuth redirect) | Planned |

## License

Not decided yet.
