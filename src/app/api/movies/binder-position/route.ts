import { getDb, schema } from "@/db";
import { eq, and, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextRequest, NextResponse } from "next/server";

type SqliteBatch = [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]];

export async function PUT(request: NextRequest) {
  const { env } = await getCloudflareContext({ async: true });
  const db = getDb(env.DB);

  const body = (await request.json()) as Array<{ id: number; position: number }>;
  if (!body.length) return NextResponse.json({ ok: true });

  // IS NOT makes an already-correct position match zero rows, so a redundant
  // update costs a read (5M/day free) instead of a write (100K/day free).
  const statements = body.map((item) =>
    db
      .update(schema.movies)
      .set({ binderPosition: item.position })
      .where(
        and(
          eq(schema.movies.id, item.id),
          sql`binder_position IS NOT ${item.position}`
        )
      )
  );

  await db.batch(statements as unknown as SqliteBatch);

  return NextResponse.json({ ok: true });
}
