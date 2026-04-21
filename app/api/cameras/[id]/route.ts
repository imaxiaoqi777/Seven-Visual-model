import { NextResponse } from "next/server";
import { RowDataPacket } from "mysql2";
import { getDb, mapCameraConfig } from "@/lib/db";

type CameraPayload = {
  name?: string;
  location?: string;
  sourceType?: "browser" | "rtsp" | "http";
  streamUrl?: string;
  enabled?: boolean;
};

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

const SOURCE_TYPES = new Set(["browser", "rtsp", "http"]);

function toErrorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "数据库请求失败";
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const cameraId = Number(id);
    const payload = (await request.json()) as CameraPayload;

    if (!Number.isInteger(cameraId)) {
      return NextResponse.json({ error: "摄像头 ID 不合法" }, { status: 400 });
    }

    if (payload.sourceType && !SOURCE_TYPES.has(payload.sourceType)) {
      return NextResponse.json({ error: "摄像头来源类型不合法" }, { status: 400 });
    }

    const db = await getDb();
    await db.query(
      `
        UPDATE cameras SET
          name = COALESCE(:name, name),
          location = COALESCE(:location, location),
          source_type = COALESCE(:sourceType, source_type),
          stream_url = COALESCE(:streamUrl, stream_url),
          enabled = COALESCE(:enabled, enabled)
        WHERE id = :id
      `,
      {
        id: cameraId,
        name: payload.name?.trim() || null,
        location: payload.location?.trim() ?? null,
        sourceType: payload.sourceType ?? null,
        streamUrl: payload.streamUrl?.trim() ?? null,
        enabled: payload.enabled === undefined ? null : payload.enabled ? 1 : 0
      }
    );

    const [rows] = await db.query<RowDataPacket[]>("SELECT * FROM cameras WHERE id = :id LIMIT 1", {
      id: cameraId
    });

    if (!rows[0]) {
      return NextResponse.json({ error: "摄像头不存在" }, { status: 404 });
    }

    return NextResponse.json({ camera: mapCameraConfig(rows[0]) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const cameraId = Number(id);

    if (!Number.isInteger(cameraId)) {
      return NextResponse.json({ error: "摄像头 ID 不合法" }, { status: 400 });
    }

    const db = await getDb();
    await db.query("DELETE FROM cameras WHERE id = :id", { id: cameraId });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
