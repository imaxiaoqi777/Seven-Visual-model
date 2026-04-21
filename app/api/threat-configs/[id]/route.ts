import { NextResponse } from "next/server";
import { RowDataPacket } from "mysql2";
import { getDb, mapThreatConfig, ThreatLevel } from "@/lib/db";

const THREAT_LEVELS = new Set(["none", "low", "medium", "high", "critical"]);

type ThreatConfigPayload = {
  displayName?: string;
  threatLevel?: ThreatLevel;
  alertMessage?: string;
  enabled?: boolean;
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

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const configId = Number(id);
    const payload = (await request.json()) as ThreatConfigPayload;

    if (!Number.isInteger(configId)) {
      return NextResponse.json({ error: "配置 ID 不合法" }, { status: 400 });
    }

    if (payload.threatLevel && !THREAT_LEVELS.has(payload.threatLevel)) {
      return NextResponse.json({ error: "威胁等级不合法" }, { status: 400 });
    }

    const db = await getDb();
    await db.query(
      `
        UPDATE threat_configs SET
          display_name = COALESCE(:displayName, display_name),
          threat_level = COALESCE(:threatLevel, threat_level),
          alert_message = COALESCE(:alertMessage, alert_message),
          enabled = COALESCE(:enabled, enabled)
        WHERE id = :id
      `,
      {
        id: configId,
        displayName: payload.displayName?.trim() || null,
        threatLevel: payload.threatLevel ?? null,
        alertMessage: payload.alertMessage?.trim() || null,
        enabled: payload.enabled === undefined ? null : payload.enabled ? 1 : 0
      }
    );

    const [rows] = await db.query<RowDataPacket[]>("SELECT * FROM threat_configs WHERE id = :id LIMIT 1", {
      id: configId
    });

    if (!rows[0]) {
      return NextResponse.json({ error: "配置不存在" }, { status: 404 });
    }

    return NextResponse.json({ config: mapThreatConfig(rows[0]) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const configId = Number(id);

    if (!Number.isInteger(configId)) {
      return NextResponse.json({ error: "配置 ID 不合法" }, { status: 400 });
    }

    const db = await getDb();
    await db.query("DELETE FROM threat_configs WHERE id = :id", { id: configId });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
