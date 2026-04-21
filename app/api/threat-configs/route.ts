import { NextResponse } from "next/server";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import { getDb, mapThreatConfig, ThreatLevel } from "@/lib/db";

const THREAT_LEVELS = new Set(["none", "low", "medium", "high", "critical"]);

type ThreatConfigPayload = {
  objectLabel?: string;
  displayName?: string;
  threatLevel?: ThreatLevel;
  alertMessage?: string;
  enabled?: boolean;
};

function normalizeObjectLabel(label?: string) {
  return label?.trim().toLowerCase() ?? "";
}

function toErrorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "数据库请求失败";
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function GET() {
  try {
    const db = await getDb();
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT * FROM threat_configs ORDER BY FIELD(threat_level, 'critical', 'high', 'medium', 'low', 'none'), object_label ASC"
    );

    return NextResponse.json({ configs: rows.map(mapThreatConfig) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as ThreatConfigPayload;
    const objectLabel = normalizeObjectLabel(payload.objectLabel);
    const displayName = payload.displayName?.trim() || objectLabel;
    const threatLevel = payload.threatLevel ?? "none";
    const alertMessage = payload.alertMessage?.trim() || `检测到 ${displayName}`;
    const enabled = payload.enabled ?? true;

    if (!objectLabel) {
      return NextResponse.json({ error: "objectLabel 不能为空" }, { status: 400 });
    }

    if (!THREAT_LEVELS.has(threatLevel)) {
      return NextResponse.json({ error: "威胁等级不合法" }, { status: 400 });
    }

    const db = await getDb();
    await db.query<ResultSetHeader>(
      `
        INSERT INTO threat_configs
          (object_label, display_name, threat_level, alert_message, enabled)
        VALUES
          (:objectLabel, :displayName, :threatLevel, :alertMessage, :enabled)
        ON DUPLICATE KEY UPDATE
          display_name = VALUES(display_name),
          threat_level = VALUES(threat_level),
          alert_message = VALUES(alert_message),
          enabled = VALUES(enabled)
      `,
      {
        objectLabel,
        displayName,
        threatLevel,
        alertMessage,
        enabled: enabled ? 1 : 0
      }
    );

    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT * FROM threat_configs WHERE object_label = :objectLabel LIMIT 1",
      { objectLabel }
    );

    return NextResponse.json({ config: mapThreatConfig(rows[0]) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
