import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

function toErrorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "数据库请求失败";
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const snapshotId = Number(id);

    if (!Number.isInteger(snapshotId)) {
      return NextResponse.json({ error: "截图 ID 不合法" }, { status: 400 });
    }

    const db = await getDb();
    await db.query("DELETE FROM threat_snapshots WHERE id = :id", { id: snapshotId });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
