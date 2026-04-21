import { NextResponse } from "next/server";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import { getDb, mapDetectionRecord, ThreatLevel } from "@/lib/db";

type HistoryPayload = {
  cameraId?: number | null;
  cameraName?: string;
  objectLabel?: string;
  displayName?: string;
  threatLevel?: ThreatLevel;
  confidence?: number;
};

function toErrorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "数据库请求失败";
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 500);
    const db = await getDb();
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT * FROM detection_records ORDER BY entered_at DESC LIMIT :limit",
      { limit }
    );

    return NextResponse.json({ records: rows.map(mapDetectionRecord) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as HistoryPayload;
    const objectLabel = payload.objectLabel?.trim().toLowerCase();
    const displayName = payload.displayName?.trim();

    if (!objectLabel || !displayName) {
      return NextResponse.json({ error: "历史记录数据不完整" }, { status: 400 });
    }

    const db = await getDb();
    const [result] = await db.query<ResultSetHeader>(
      `
        INSERT INTO detection_records
          (camera_id, camera_name, object_label, display_name, threat_level, confidence, entered_at)
        VALUES
          (:cameraId, :cameraName, :objectLabel, :displayName, :threatLevel, :confidence, NOW())
      `,
      {
        cameraId: payload.cameraId ?? null,
        cameraName: payload.cameraName?.trim() || "本地摄像头",
        objectLabel,
        displayName,
        threatLevel: payload.threatLevel ?? "none",
        confidence: payload.confidence ?? 0
      }
    );

    const [rows] = await db.query<RowDataPacket[]>("SELECT * FROM detection_records WHERE id = :id LIMIT 1", {
      id: result.insertId
    });

    return NextResponse.json({ record: mapDetectionRecord(rows[0]) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
