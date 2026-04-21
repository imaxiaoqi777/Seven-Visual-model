import { NextResponse } from "next/server";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import { getDb, mapThreatSnapshot, ThreatLevel } from "@/lib/db";

type SnapshotPayload = {
  objectLabel?: string;
  displayName?: string;
  threatLevel?: Exclude<ThreatLevel, "none">;
  alertMessage?: string;
  confidence?: number;
  imageData?: string;
  detectedObjects?: unknown;
};

const THREAT_LEVELS = new Set(["low", "medium", "high", "critical"]);

function toErrorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "数据库请求失败";
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 12), 60);
    const db = await getDb();
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT * FROM threat_snapshots ORDER BY captured_at DESC LIMIT :limit",
      { limit }
    );

    return NextResponse.json({ snapshots: rows.map(mapThreatSnapshot) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as SnapshotPayload;
    const objectLabel = payload.objectLabel?.trim().toLowerCase();
    const displayName = payload.displayName?.trim();
    const threatLevel = payload.threatLevel;
    const alertMessage = payload.alertMessage?.trim();
    const confidence = Number(payload.confidence ?? 0);
    const imageData = payload.imageData;

    if (!objectLabel || !displayName || !threatLevel || !alertMessage || !imageData) {
      return NextResponse.json({ error: "截图数据不完整" }, { status: 400 });
    }

    if (!THREAT_LEVELS.has(threatLevel)) {
      return NextResponse.json({ error: "威胁等级不合法" }, { status: 400 });
    }

    const db = await getDb();
    const [result] = await db.query<ResultSetHeader>(
      `
        INSERT INTO threat_snapshots
          (object_label, display_name, threat_level, alert_message, confidence, image_data, detected_objects)
        VALUES
          (:objectLabel, :displayName, :threatLevel, :alertMessage, :confidence, :imageData, CAST(:detectedObjects AS JSON))
      `,
      {
        objectLabel,
        displayName,
        threatLevel,
        alertMessage,
        confidence,
        imageData,
        detectedObjects: JSON.stringify(payload.detectedObjects ?? [])
      }
    );

    const [rows] = await db.query<RowDataPacket[]>("SELECT * FROM threat_snapshots WHERE id = :id LIMIT 1", {
      id: result.insertId
    });

    return NextResponse.json({ snapshot: mapThreatSnapshot(rows[0]) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE() {
  try {
    const db = await getDb();
    const [result] = await db.query<ResultSetHeader>("DELETE FROM threat_snapshots");

    return NextResponse.json({ ok: true, deletedCount: result.affectedRows });
  } catch (error) {
    return toErrorResponse(error);
  }
}
