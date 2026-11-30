# Elyne's tracker

A calm, light-mode task tracker for every semester, in a lilac palette
(Raven Black, Gothic Plum, Faded Iris, Royal Lilac, Lavender), built from my
"Task Tracker and Update" Google Sheet.

**Stack:** Next.js 16 (App Router, React 19, TypeScript) · REST API in route handlers · Drizzle ORM on
SQLite / libSQL · TanStack Query · zod · jose (signed session cookie) · dnd-kit · self-hosted fonts
(Cormorant Garamond for headings, Manrope for text).

## Run it

Needs Node 20.9 or newer.

```bash
npm install
npm run setup     # asks for a password, writes .env, creates the database, imports the sheet
npm run dev       # http://localhost:3000
```

For the faster production build: `npm run build && npm start`.

## What it does

- **Hello, Elyne.** Rate your day with one of five faces. The greeting answers with what's due next,
  anything past its date, your focus time today, and a nudge to sleep when it's late. A strip of dots
  remembers the last two weeks, and tonight's moon phase is drawn beside it.
- **Folders.** Semester 2, Semester 3 (with Semester 3 Exams inside) and Semester 4, plus
  **+ New semester**, which suggests the next number and copies the columns of a folder you pick.
  Drag a folder onto another to tuck it inside; drop it on **Home** in the path above a folder's title
  to bring it back out. Dragging works with a mouse, by touch (press and hold), and by keyboard
  (Space to pick up, arrows, Space to drop).
- **Tables like the sheet.** Each folder keeps its sheet's exact columns. Sort by any header, filter
  by Open, Due this week, Past due or Done, by course, or by search. Switch to **Board** to drag cards
  between Not started, In Progress, In Review and Done.
- **Task popup.** Every categorical column is a dropdown (with *Add a new option…*). Past Due is
  worked out like the sheet's formula; a date without a time counts as the end of that day. Each task
  has a checklist, and links in a description can become checklist steps with one click. Mark done,
  duplicate, move to another folder, delete (with undo), or start a focus session on it.
- **Quick add** (press **Q**): type `FP ML report fri 23:59 #machine-learning !high @aldi` and it
  fills the date, time, course, priority and lecturer for you. Understands *today, tonight, tomorrow,
  besok, mon–sun, senin–minggu, next week, in 3 days, 3 dec, 5/12, 2026-12-03, 9pm, 23:59*.
- **Calendar:** a month of deadlines with your mood on each day; add a task straight onto a date.
- **Insights:** mood over 30 days, focused minutes, tasks finished each week, and tasks by course and
  type, each with a table view.
- **Focus candle** (bottom right, or **T**): 25-minute focus or 5-minute rest. Sessions are saved, so
  your focused minutes show up on Home and in Insights.
- **Settings:** download or restore a backup, start over from the sheet data, a trash with restore,
  and a calendar feed with reminders for Google Calendar or Apple Calendar.

Keyboard: `/` search · `Q` quick add · `N` new task in this folder · `T` candle ·
`G` then `H`/`C`/`I`/`S` to jump · `Ctrl/⌘+Enter` save · `?` all shortcuts.

## Scripts

| Command | Does |
| --- | --- |
| `npm run setup` | First-time setup: `.env`, database, sheet import |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` / `npm run lint` | Checks |
| `npm run db:migrate` | Apply migrations in `drizzle/` |
| `npm run db:generate` | Create a migration after editing `src/db/schema.ts` |
| `npm run db:seed` | Import the sheet into an empty database |
| `npm run db:reset` | Replace folders and tasks with the sheet data (moods and focus history stay) |
| `npm run db:studio` | Browse the database in Drizzle Studio |

## How it's put together

```
src/
  app/
    (app)/            pages behind the login: home, folders/[id], calendar, insights, settings
    api/              REST API (route handlers), every route checks the session
    login/            sign-in page
  proxy.ts            sends signed-out visitors to /login (Next 16's replacement for middleware)
  db/                 Drizzle schema, client, seed logic
  server/             data access (repo.ts), CSV and calendar-feed builders, route helpers
  client/             fetch wrapper and TanStack Query hooks (optimistic updates)
  components/         UI: shell, home, folders, folder table and board, task popup, calendar, insights
  lib/                shared logic: dates and Past Due, quick-add parser, folder tree, moon phase
drizzle/              SQL migrations
data/seed/            the Google Sheet export used for the first import
scripts/              setup, migrate and seed commands
```

API, all JSON and all behind the session cookie:
`GET /api/workspace` · `POST /api/tasks` · `PATCH|DELETE /api/tasks/:id` · `POST /api/tasks/:id/restore` ·
`POST /api/folders` · `PATCH|DELETE /api/folders/:id` · `POST /api/folders/:id/restore` ·
`GET /api/folders/:id/export` (CSV) · `GET /api/moods` · `PUT /api/moods/:day` · `GET|POST /api/focus` ·
`PATCH /api/focus/:id` · `GET|POST /api/backup` · `POST /api/backup/reset` · `GET|DELETE /api/trash` ·
`GET /api/ics` (calendar feed; `?token=` for calendar apps).

Deleting moves things to the trash (soft delete), so undo and restore always work.

## Your data

The Google Sheet was imported once (30 Nov 2026); from here the website is the tracker. The database
is `data/tracker.db` on your computer and is not committed to git. Download a backup from Settings now
and then. **Export CSV** on any folder gives a file that pastes back into Google Sheets.

## Put it online

Free hosting on **Vercel**, with the database on **Turso** (hosted SQLite).

- `vercel.json` runs `npm run db:migrate` before every build, so new tables and columns reach the
  online database by themselves. It also runs the app in Tokyo (`hnd1`), next to a Turso database in
  Tokyo. If your database lives somewhere else, change `regions` to the Vercel region nearest to it.
- Online, the app talks to Turso over HTTPS with the pure-JavaScript libSQL client, so no native
  module has to load on Vercel. Locally it keeps using the `data/tracker.db` file.

1. **Turso:** create a database named `tracker` in Tokyo, then copy its URL (`libsql://…`) and create a
   token that never expires. With the CLI: `brew install tursodatabase/tap/turso`, `turso auth signup`,
   `turso db create tracker`, `turso db show tracker --url`, `turso db tokens create tracker -e never`.
2. **Vercel:** import this GitHub repo and add these environment variables before the first deploy:
   `APP_PASSWORD`, `SESSION_SECRET`, `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `APP_TIMEZONE`, `ICS_TOKEN`.
   Make new random values for the two secrets with `openssl rand -hex 32`.
3. **Your data:** run the app locally, open **Settings → Download a backup (.json)**, then sign in to the
   live site and use **Settings → Restore from a backup file**.

After that, every `git push` to `main` deploys again. The live database is the real one from then
on; the local file is a separate copy for trying things out.

Once it's online, the calendar-feed link in Settings works as a subscription in Google Calendar
(Other calendars → From URL) or Apple Calendar (File → New Calendar Subscription).
