import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextRequest, NextResponse } from "next/server";

type SqliteBatch = [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]];

export async function PUT(request: NextRequest) {
  const { env } = await getCloudflareContext({ async: true });
  const db = getDb(env.DB);

  const body = (await request.json()) as Array<{ id: number; position: number }>;
  if (!body.length) return NextResponse.json({ ok: true });

  const statements = body.map((item) =>
    db
      .update(schema.movies)
      .set({ binderPosition: item.position })
      .where(eq(schema.movies.id, item.id))
  );

  await db.batch(statements as unknown as SqliteBatch);

  return NextResponse.json({ ok: true });
}
