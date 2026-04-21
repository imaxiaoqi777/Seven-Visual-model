import { NextResponse } from "next/server";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import { getDb, mapCameraConfig } from "@/lib/db";

type CameraPayload = {
  name?: string;
  location?: string;
  sourceType?: "browser" | "rtsp" | "http";
  streamUrl?: string;
  enabled?: boolean;
};

const SOURCE_TYPES = new Set(["browser", "rtsp", "http"]);

function toErrorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "数据库请求失败";
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function GET() {
  try {
    const db = await getDb();
    const [rows] = await db.query<RowDataPacket[]>("SELECT * FROM cameras ORDER BY id ASC");

    return NextResponse.json({ cameras: rows.map(mapCameraConfig) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as CameraPayload;
    const name = payload.name?.trim();
    const sourceType = payload.sourceType ?? "browser";

    if (!name) {
      return NextResponse.json({ error: "摄像头名称不能为空" }, { status: 400 });
    }

    if (!SOURCE_TYPES.has(sourceType)) {
      return NextResponse.json({ error: "摄像头来源类型不合法" }, { status: 400 });
    }

    const db = await getDb();
    const [result] = await db.query<ResultSetHeader>(
      `
        INSERT INTO cameras (name, location, source_type, stream_url, enabled)
        VALUES (:name, :location, :sourceType, :streamUrl, :enabled)
      `,
      {
        name,
        location: payload.location?.trim() ?? "",
        sourceType,
        streamUrl: payload.streamUrl?.trim() ?? "",
        enabled: payload.enabled ?? true ? 1 : 0
      }
    );

    const [rows] = await db.query<RowDataPacket[]>("SELECT * FROM cameras WHERE id = :id LIMIT 1", {
      id: result.insertId
    });

    return NextResponse.json({ camera: mapCameraConfig(rows[0]) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
