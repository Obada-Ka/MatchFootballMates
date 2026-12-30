# MatchFootballMates

A web app for a football club: players see upcoming matches, take one of the limited seats or join the waitlist, and follow their match scores with weekly, monthly and all-time totals and averages.

> Status: in development. The MVP is built in small steps, one pull request per step (see [Roadmap](#roadmap)).

## Features (MVP)

- **Sign in with Google.** No passwords; players pick the display name others see.
- **Public match list.** Anyone can see upcoming matches, kick-off time, location and free seats. Player names are shown only to signed-in users.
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
# create a .env file with the variables listed below
```

The app itself is added step by step; setup commands (install, database, dev server, tests) are documented here as each step lands.

## Environment variables

Put these in a `.env` file in the project root. Never commit a real `.env` file.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Pooled Postgres connection used by the app |
| `DIRECT_URL` | Direct Postgres connection used by migrations |
| `TEST_DATABASE_URL` | Postgres database used by integration tests |
| `AUTH_SECRET` | Secret for Auth.js sessions |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Google OAuth client |
| `BOOTSTRAP_SUPER_ADMIN_EMAIL` | The email that becomes the first super admin on sign-up |
| `CLUB_TIME_ZONE` | Time zone for match times and weekly or monthly stats (default `Europe/Berlin`) |

## Roadmap

Each step is its own branch and pull request, merged into `main` before the next one starts.

| Step | Scope | Status |
|---|---|---|
| 0 | Project scaffold: Next.js, TypeScript, Tailwind, Vitest | Planned |
| 1 | Database: Postgres in Docker, Prisma schema, migrations, integration test setup | Planned |
| 2 | Permission policy and domain errors | Planned |
| 2b | Languages (de, en, ar with RTL) and themes (light, dark, system) | Planned |
| 3 | Google sign-in, sessions, header, profile name | Planned |
| 4 | Matches and the landing page | Planned |
| 5 | Seats and waitlist | Planned |
| 6 | Attendance and match scores | Planned |
| 7 | Stats and player history | Planned |
| 8 | Role management | Planned |
| 9 | End-to-end tests | Planned |

## License

Not decided yet.
