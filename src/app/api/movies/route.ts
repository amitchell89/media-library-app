import { getDb, schema } from "@/db";
import { like, eq, or, and, sql, desc, asc, inArray } from "drizzle-orm";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextRequest, NextResponse } from "next/server";
import { autoAssignBinder } from "@/lib/binder-config";

export async function GET(request: NextRequest) {
  const { env } = await getCloudflareContext({ async: true });
  const db = getDb(env.DB);

  const params = request.nextUrl.searchParams;
  const search = params.get("search");
  const genre = params.get("genre");
  const medium = params.get("medium");
  const decade = params.get("decade");
  const maxRuntime = params.get("maxRuntime");
  const unwatchedDays = params.get("unwatchedDays");
  const onWatchlist = params.get("onWatchlist");
  const binder = params.get("binder");
  const status = params.get("status");
  const priority = params.get("priority");
  const sort = params.get("sort") || "title";
  const order = params.get("order") || "asc";

  let query = db.select().from(schema.movies).$dynamic();

  const conditions = [];

  if (search) {
    const searchTerm = `%${search}%`;
    conditions.push(
      or(
        like(schema.movies.title, searchTerm),
        like(schema.movies.director, searchTerm),
        like(schema.movies.leadActors, searchTerm),
        like(schema.movies.binderCategory, searchTerm)
      )
    );
  }

  if (genre) {
    const genres = genre.split(",").filter(Boolean);
    conditions.push(
      genres.length > 1
        ? inArray(schema.movies.genre, genres)
        : eq(schema.movies.genre, genres[0])
    );
  }

  if (medium) {
    conditions.push(eq(schema.movies.medium, medium));
  }

  if (decade) {
    const decadeConds = decade
      .split(",")
      .filter(Boolean)
      .map((d) => {
        if (d === "pre1960") return sql`year < 1960`;
        const start = parseInt(d);
        return isNaN(start)
          ? null
          : sql`(year >= ${start} AND year < ${start + 10})`;
      })
      .filter((c) => c !== null);
    if (decadeConds.length === 1) {
      conditions.push(decadeConds[0]);
    } else if (decadeConds.length > 1) {
      conditions.push(or(...decadeConds));
    }
  }

  if (maxRuntime) {
    const mins = parseInt(maxRuntime);
    if (!isNaN(mins)) {
      conditions.push(sql`runtime IS NOT NULL AND runtime <= ${mins}`);
    }
  }

  if (unwatchedDays) {
    const days = parseInt(unwatchedDays);
    if (!isNaN(days)) {
      // Not watched within the window — matched by library id or TMDB id,
      // since discover-logged watches may predate the library entry.
      conditions.push(sql`NOT EXISTS (
        SELECT 1 FROM watch_log w
        WHERE (w.movie_id = movies.id OR (w.tmdb_id IS NOT NULL AND w.tmdb_id = movies.tmdb_id))
          AND w.watched_at >= date('now', ${"-" + days + " days"})
      )`);
    }
  }

  if (binder) {
    conditions.push(eq(schema.movies.binderId, parseInt(binder)));
  }

  if (status) {
    conditions.push(eq(schema.movies.status, status));
  }

  if (priority) {
    conditions.push(eq(schema.movies.wishlistPriority, priority));
  }

  if (onWatchlist) {
    conditions.push(sql`EXISTS (
      SELECT 1 FROM watchlist wl
      WHERE wl.movie_id = movies.id
         OR (wl.tmdb_id IS NOT NULL AND wl.tmdb_id = movies.tmdb_id)
    )`);
  }

  if (conditions.length > 0) {
    query = query.where(and(...conditions));
  }

  const sortColumn =
    sort === "year"
      ? schema.movies.year
      : sort === "genre"
        ? schema.movies.genre
        : sort === "tomatometer"
          ? schema.movies.tomatometer
          : schema.movies.title;

  query = query.orderBy(
    order === "desc" ? desc(sortColumn) : asc(sortColumn)
  );

  const movies = await query;
  return NextResponse.json(movies);
}

export async function POST(request: NextRequest) {
  const { env } = await getCloudflareContext({ async: true });
  const db = getDb(env.DB);

  const body = (await request.json()) as Record<string, unknown>;

  // A disc that takes up a slot needs a binder, otherwise it lands in the
  // library but shows up in no binder at all. Anything the caller sets
  // explicitly wins.
  const takesASlot = body.status === "owned" || body.binderSavePlace === true;
  if (takesASlot && body.binderId == null) {
    const guess = autoAssignBinder({
      title: String(body.title || ""),
      genre: (body.genre as string | null) ?? null,
      director: (body.director as string | null) ?? null,
    });
    if (guess) {
      body.binderId = guess.binderId;
      body.binderCategory = body.binderCategory ?? guess.category;
    }
  }

  const result = await db.insert(schema.movies).values(body as any).returning();
  return NextResponse.json(result[0], { status: 201 });
}
