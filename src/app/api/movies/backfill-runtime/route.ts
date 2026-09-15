import { getDb, schema } from "@/db";
import { eq, and, isNull, isNotNull } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse } from "next/server";

type SqliteBatch = [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]];

/**
 * Fills in `runtime` from TMDB for movies that predate the column, a batch
 * per call to stay under the Worker subrequest limit. POST repeatedly until
 * `remaining` reaches 0. New adds save their runtime at insert time, so this
 * is only needed for the historical backfill.
 */
export async function POST() {
  const { env } = await getCloudflareContext({ async: true });
  const apiKey = env.TMDB_API_KEY || process.env.TMDB_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "TMDB API key not configured" }, { status: 500 });
  }

  const db = getDb(env.DB);
  const pending = await db
    .select({ id: schema.movies.id, tmdbId: schema.movies.tmdbId })
    .from(schema.movies)
    .where(and(isNull(schema.movies.runtime), isNotNull(schema.movies.tmdbId)))
    .limit(30);

  if (pending.length === 0) {
    return NextResponse.json({ updated: 0, remaining: 0 });
  }

  const runtimes = await Promise.all(
    pending.map(async (m) => {
      const res = await fetch(
        `https://api.themoviedb.org/3/movie/${m.tmdbId}?api_key=${apiKey}`
      );
      if (!res.ok) return { id: m.id, runtime: null };
      const data = (await res.json()) as { runtime?: number };
      return { id: m.id, runtime: data.runtime || null };
    })
  );

  const updates = runtimes
    .filter((r) => r.runtime != null)
    .map((r) =>
      db
        .update(schema.movies)
        .set({ runtime: r.runtime })
        .where(eq(schema.movies.id, r.id))
    );

  if (updates.length > 0) {
    await db.batch(updates as unknown as SqliteBatch);
  }

  const left = await db
    .select({ id: schema.movies.id })
    .from(schema.movies)
    .where(and(isNull(schema.movies.runtime), isNotNull(schema.movies.tmdbId)));

  return NextResponse.json({
    updated: updates.length,
    fetched: pending.length,
    remaining: left.length - (pending.length - updates.length),
  });
}
