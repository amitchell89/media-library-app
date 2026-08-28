# Mitchy's Movies

A personal media library for a physical disc collection — what's owned, where each
disc lives in which binder, what's on the wishlist, and what's been watched.

Live at **https://mitchys-movies.aaronmitchellart.workers.dev**

**Stack:** Next.js (App Router) on Cloudflare Workers via [OpenNext](https://opennext.js.org/cloudflare),
Cloudflare D1 (SQLite) with Drizzle ORM, Tailwind CSS.

---

## Running locally

### 1. Install dependencies

```bash
npm install
```

### 2. Create the local database

`next dev` talks to a local SQLite copy of D1 (under `.wrangler/state/`), not the
production database. It starts out empty, so apply the migrations once:

```bash
npm run db:local
```

This runs every file in `migrations/` in order, including `0002_seed.sql`, so you
get the full catalog to work with (~625 movies, 3 binders).

The migrations are **not idempotent** — `0002_seed.sql` uses plain `INSERT`s and
`0003`–`0005` use `ALTER TABLE ADD COLUMN`, so a second run errors out. `npm run db:local`
stops at the first failure and leaves the database as it was, but to start over from
scratch:

```bash
npm run db:local:reset   # deletes .wrangler/state/v3/d1, then re-applies everything
```

### 3. Add a TMDB key (optional)

Only the Discover page and poster lookups need this. Everything else works without it.

```bash
echo 'TMDB_API_KEY=your_key_here' > .dev.vars
```

`.dev.vars` is gitignored. In production the key is a Worker secret
(`npx wrangler secret put TMDB_API_KEY`).

### 4. Start the dev server

```bash
npm run dev
```

Open http://localhost:3000. Edits hot-reload; changes write to the local database
only, so you can experiment freely without touching production.

### 5. Before pushing

```bash
npx tsc --noEmit   # type check
npm run lint       # eslint
npm run build      # full production build
```

> `npm run lint` also walks build output if `.open-next/` is present. Run
> `rm -rf .open-next` first for a clean report.

---

## Local database commands

Everything below takes `--local` for the dev database or `--remote` for production.

```bash
# Poke at the data
npx wrangler d1 execute reel-shelf-db --local --command "SELECT COUNT(*) FROM movies"

# Readable JSON output
npx wrangler d1 execute reel-shelf-db --local --json \
  --command "SELECT title, binder_position FROM movies WHERE binder_id = 2 ORDER BY binder_position" \
  | python3 -c "import sys,json;print(json.load(sys.stdin)[0]['results'])"

# Apply a new migration
npx wrangler d1 execute reel-shelf-db --local --file migrations/0008_whatever.sql
```

To run a migration against production, swap `--local` for `--remote`.

---

## Testing the binder layout

The binder page (http://localhost:3000/binders) models the real binders: 224 discs
each, split into two 112-disc sections, 4 discs per page, 28 pages per section. Pages
render the way the binder opens — first page of a section alone, then facing spreads,
last page of the section alone.

Worth checking by hand after changes:

- **Drag a disc onto another slot.** It should land in exactly that slot number, with
  everything in between shifting to make room. Reload the page — the new order persists.
- **Drag a disc onto an empty slot.** It moves to the end of the binder.
- **Resize the window.** Spreads flow into a grid — one per row on small screens, two
  from `lg`, three from `xl`.

Ordering lives in `movies.binder_position`. When it's `NULL` for a binder, the page
derives the order from `binder_category` using the curated cluster order in
`src/app/binders/page.tsx`. The first drag writes explicit positions for the whole
binder.

There is deliberately **no reset button in the UI** — one stray click would throw away
an afternoon of arranging. To start a binder over, clear its positions by hand with the
SQL below and it falls back to the automatic category order.

```bash
# Watch positions get written
npx wrangler d1 execute reel-shelf-db --local \
  --command "SELECT COUNT(binder_position) FROM movies WHERE binder_id = 2"

# Clear them again
npx wrangler d1 execute reel-shelf-db --local \
  --command "UPDATE movies SET binder_position = NULL WHERE binder_id = 2"
```

---

## Deploying

```bash
npm run deploy
```

Builds with OpenNext and pushes to Cloudflare Workers. Deploys go straight to the live
URL — there's no staging environment, so verify locally first.

Production data is separate from local: nothing you do in `npm run dev` reaches it, and
`npm run deploy` ships code only, never data. Schema changes need the migration run
against `--remote` explicitly.

---

## Project layout

```
src/
  app/
    page.tsx                  Library (owned discs, search, filter, grid/list)
    binders/                  Binder layout — pages, spreads, drag to reorder
    wishlist/                 Wishlist with drag-ranked priorities
    discover/                 TMDB search for anything not in the collection
    watch-log/                Watch history
    requests/                 Requests from other people
    movie/[id]/               Detail page for an owned disc
    movie/tmdb/[tmdbId]/      Detail page for a TMDB result
    api/                      Route handlers (D1 reads/writes, TMDB proxy)
  components/                 Shared UI
  db/
    schema.ts                 Drizzle schema — source of truth for table shape
    seed.ts, generate-seed-sql.ts, fetch-posters.ts
migrations/                   Ordered .sql files, applied by hand
wrangler.toml                 Worker name, D1 binding, assets
```

`src/db/schema.ts` describes the tables but does not create them — `migrations/` does.
Changing the schema means writing a migration too.
