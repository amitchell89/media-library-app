import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextRequest, NextResponse } from "next/server";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { env } = await getCloudflareContext({ async: true });
  const db = getDb(env.DB);
  const { id } = await params;

  await db.delete(schema.watchlist).where(eq(schema.watchlist.id, parseInt(id)));
  return NextResponse.json({ ok: true });
}
