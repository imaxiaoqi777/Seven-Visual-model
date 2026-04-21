import { NextResponse } from "next/server";
import { RowDataPacket } from "mysql2";
import { getDb, mapDetectionRecord } from "@/lib/db";

type HistoryUpdatePayload = {
  confidence?: number;
};

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

function toErrorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "数据库请求失败";
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const recordId = Number(id);
    const payload = (await request.json()) as HistoryUpdatePayload;

    if (!Number.isInteger(recordId)) {
      return NextResponse.json({ error: "历史记录 ID 不合法" }, { status: 400 });
    }

    const db = await getDb();
    await db.query(
      `
        UPDATE detection_records SET
          exited_at = NOW(),
          duration_ms = TIMESTAMPDIFF(MICROSECOND, entered_at, NOW()) DIV 1000,
          confidence = GREATEST(confidence, :confidence)
        WHERE id = :id AND exited_at IS NULL
      `,
      {
        id: recordId,
        confidence: payload.confidence ?? 0
      }
    );

    const [rows] = await db.query<RowDataPacket[]>("SELECT * FROM detection_records WHERE id = :id LIMIT 1", {
      id: recordId
    });

    if (!rows[0]) {
      return NextResponse.json({ error: "历史记录不存在" }, { status: 404 });
    }

    return NextResponse.json({ record: mapDetectionRecord(rows[0]) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
