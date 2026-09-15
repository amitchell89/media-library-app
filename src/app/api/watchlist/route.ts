import { getDb, schema } from "@/db";
import { eq, desc } from "drizzle-orm";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const { env } = await getCloudflareContext({ async: true });
  const db = getDb(env.DB);

  const params = request.nextUrl.searchParams;
  const movieId = params.get("movieId");
  const tmdbId = params.get("tmdbId");

  // Single-entry lookup, used by the detail pages to show toggle state.
  if (movieId || tmdbId) {
    const rows = await db
      .select()
      .from(schema.watchlist)
      .where(
        movieId
          ? eq(schema.watchlist.movieId, parseInt(movieId))
          : eq(schema.watchlist.tmdbId, parseInt(tmdbId!))
      )
      .limit(1);
    return NextResponse.json(rows[0] || null);
  }

  const rows = await db
    .select()
    .from(schema.watchlist)
    .leftJoin(schema.movies, eq(schema.watchlist.movieId, schema.movies.id))
    .orderBy(desc(schema.watchlist.createdAt), desc(schema.watchlist.id));

  return NextResponse.json(
    rows.map((r) => ({ ...r.watchlist, movie: r.movies }))
  );
}

export async function POST(request: NextRequest) {
  const { env } = await getCloudflareContext({ async: true });
  const db = getDb(env.DB);

  const body = (await request.json()) as {
    movieId?: number | null;
    tmdbId?: number | null;
    title: string;
    year?: number | null;
    posterUrl?: string | null;
    addedBy: string;
  };

  // One entry per movie: adding an existing one just hands the entry back.
  const existing = await db
    .select()
    .from(schema.watchlist)
    .where(
      body.movieId
        ? eq(schema.watchlist.movieId, body.movieId)
        : eq(schema.watchlist.tmdbId, body.tmdbId!)
    )
    .limit(1);
  if (existing.length > 0) {
    return NextResponse.json(existing[0]);
  }

  const result = await db
    .insert(schema.watchlist)
    .values({
      movieId: body.movieId ?? null,
      tmdbId: body.tmdbId ?? null,
      title: body.title,
      year: body.year ?? null,
      posterUrl: body.posterUrl ?? null,
      addedBy: body.addedBy,
    })
    .returning();

  return NextResponse.json(result[0], { status: 201 });
}
