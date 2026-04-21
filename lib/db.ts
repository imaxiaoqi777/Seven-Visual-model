import mysql, { Pool, RowDataPacket } from "mysql2/promise";

const DATABASE_NAME = "vision_analysis_system";

let pool: Pool | null = null;
let initialized = false;

export type ThreatLevel = "none" | "low" | "medium" | "high" | "critical";

export type ThreatConfig = {
  id: number;
  objectLabel: string;
  displayName: string;
  threatLevel: ThreatLevel;
  alertMessage: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ThreatSnapshot = {
  id: number;
  objectLabel: string;
  displayName: string;
  threatLevel: ThreatLevel;
  alertMessage: string;
  confidence: number;
  imageData: string;
  detectedObjects: unknown;
  capturedAt: string;
};

export type CameraConfig = {
  id: number;
  name: string;
  location: string;
  sourceType: "browser" | "rtsp" | "http";
  streamUrl: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DetectionRecord = {
  id: number;
  cameraId: number | null;
  cameraName: string;
  objectLabel: string;
  displayName: string;
  threatLevel: ThreatLevel;
  confidence: number;
  enteredAt: string;
  exitedAt: string | null;
  durationMs: number | null;
  createdAt: string;
};

function createPool() {
  return mysql.createPool({
    host: process.env.MYSQL_HOST ?? "127.0.0.1",
    port: Number(process.env.MYSQL_PORT ?? 3306),
    user: process.env.MYSQL_USER ?? "root",
    password: process.env.MYSQL_PASSWORD ?? "123456",
    database: DATABASE_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    namedPlaceholders: true,
    timezone: "+08:00"
  });
}

async function createDatabaseIfNeeded() {
  const bootstrapConnection = await mysql.createConnection({
    host: process.env.MYSQL_HOST ?? "127.0.0.1",
    port: Number(process.env.MYSQL_PORT ?? 3306),
    user: process.env.MYSQL_USER ?? "root",
    password: process.env.MYSQL_PASSWORD ?? "123456",
    timezone: "+08:00"
  });

  await bootstrapConnection.query(
    `CREATE DATABASE IF NOT EXISTS \`${DATABASE_NAME}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await bootstrapConnection.end();
}

async function initializeTables(connectionPool: Pool) {
  if (initialized) {
    return;
  }

  await connectionPool.query(`
    CREATE TABLE IF NOT EXISTS threat_configs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      object_label VARCHAR(120) NOT NULL UNIQUE,
      display_name VARCHAR(120) NOT NULL,
      threat_level ENUM('none', 'low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'none',
      alert_message VARCHAR(255) NOT NULL DEFAULT '',
      enabled TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connectionPool.query(`
    CREATE TABLE IF NOT EXISTS threat_snapshots (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      object_label VARCHAR(120) NOT NULL,
      display_name VARCHAR(120) NOT NULL,
      threat_level ENUM('low', 'medium', 'high', 'critical') NOT NULL,
      alert_message VARCHAR(255) NOT NULL,
      confidence DECIMAL(5, 4) NOT NULL,
      image_data LONGTEXT NOT NULL,
      detected_objects JSON NULL,
      captured_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_captured_at (captured_at),
      INDEX idx_object_label (object_label),
      INDEX idx_threat_level (threat_level)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connectionPool.query(`
    CREATE TABLE IF NOT EXISTS system_events (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      event_type VARCHAR(80) NOT NULL,
      event_payload JSON NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_created_at (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connectionPool.query(`
    CREATE TABLE IF NOT EXISTS cameras (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      location VARCHAR(160) NOT NULL DEFAULT '',
      source_type ENUM('browser', 'rtsp', 'http') NOT NULL DEFAULT 'browser',
      stream_url VARCHAR(500) NOT NULL DEFAULT '',
      enabled TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connectionPool.query(`
    CREATE TABLE IF NOT EXISTS detection_records (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      camera_id INT NULL,
      camera_name VARCHAR(120) NOT NULL DEFAULT '本地摄像头',
      object_label VARCHAR(120) NOT NULL,
      display_name VARCHAR(120) NOT NULL,
      threat_level ENUM('none', 'low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'none',
      confidence DECIMAL(5, 4) NOT NULL,
      entered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      exited_at TIMESTAMP NULL DEFAULT NULL,
      duration_ms BIGINT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_record_entered_at (entered_at),
      INDEX idx_record_object_label (object_label),
      INDEX idx_record_camera_id (camera_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await seedDefaultThreatConfigs(connectionPool);
  await seedDefaultCamera(connectionPool);
  initialized = true;
}

async function seedDefaultThreatConfigs(connectionPool: Pool) {
  const defaultConfigs = [
    ["person", "行人", "medium", "检测到人员进入监控区域", 1],
    ["car", "车辆", "low", "检测到车辆经过", 1],
    ["bus", "公交车", "low", "检测到大型车辆经过", 1],
    ["truck", "卡车", "medium", "检测到货运车辆进入区域", 1],
    ["bicycle", "自行车", "low", "检测到自行车经过", 1],
    ["motorcycle", "摩托车", "medium", "检测到摩托车进入区域", 1],
    ["knife", "刀具", "critical", "检测到刀具，高危告警", 1],
    ["scissors", "剪刀", "high", "检测到尖锐物品", 1],
    ["cell phone", "手机", "none", "检测到手机", 1],
    ["laptop", "笔记本电脑", "none", "检测到笔记本电脑", 1]
  ];

  await connectionPool.query(
    `
      INSERT IGNORE INTO threat_configs
        (object_label, display_name, threat_level, alert_message, enabled)
      VALUES ?
    `,
    [defaultConfigs]
  );
}

async function seedDefaultCamera(connectionPool: Pool) {
  await connectionPool.query(
    `
      INSERT INTO cameras (id, name, location, source_type, stream_url, enabled)
      VALUES (1, '本地摄像头', '浏览器设备', 'browser', '', 1)
      ON DUPLICATE KEY UPDATE id = id
    `
  );
}

export async function getDb() {
  if (!pool) {
    await createDatabaseIfNeeded();
    pool = createPool();
  }

  await initializeTables(pool);
  return pool;
}

export function mapThreatConfig(row: RowDataPacket): ThreatConfig {
  return {
    id: Number(row.id),
    objectLabel: row.object_label,
    displayName: row.display_name,
    threatLevel: row.threat_level,
    alertMessage: row.alert_message,
    enabled: Boolean(row.enabled),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString()
  };
}

export function mapThreatSnapshot(row: RowDataPacket): ThreatSnapshot {
  return {
    id: Number(row.id),
    objectLabel: row.object_label,
    displayName: row.display_name,
    threatLevel: row.threat_level,
    alertMessage: row.alert_message,
    confidence: Number(row.confidence),
    imageData: row.image_data,
    detectedObjects:
      typeof row.detected_objects === "string" ? JSON.parse(row.detected_objects) : row.detected_objects,
    capturedAt: new Date(row.captured_at).toISOString()
  };
}

export function mapCameraConfig(row: RowDataPacket): CameraConfig {
  return {
    id: Number(row.id),
    name: row.name,
    location: row.location,
    sourceType: row.source_type,
    streamUrl: row.stream_url,
    enabled: Boolean(row.enabled),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString()
  };
}

export function mapDetectionRecord(row: RowDataPacket): DetectionRecord {
  return {
    id: Number(row.id),
    cameraId: row.camera_id === null ? null : Number(row.camera_id),
    cameraName: row.camera_name,
    objectLabel: row.object_label,
    displayName: row.display_name,
    threatLevel: row.threat_level,
    confidence: Number(row.confidence),
    enteredAt: new Date(row.entered_at).toISOString(),
    exitedAt: row.exited_at ? new Date(row.exited_at).toISOString() : null,
    durationMs: row.duration_ms === null ? null : Number(row.duration_ms),
    createdAt: new Date(row.created_at).toISOString()
  };
}
