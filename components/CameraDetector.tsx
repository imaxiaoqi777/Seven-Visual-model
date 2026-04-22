"use client";

import {
  Alert,
  Badge,
  Button,
  Card,
  Descriptions,
  Empty,
  Flex,
  List,
  App as AntdApp,
  Space,
  Statistic,
  Switch,
  Tag,
  Typography
} from "antd";
import {
  CameraOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  ReloadOutlined
} from "@ant-design/icons";
import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LivenessBox, LivenessStatus, useLivenessDetector } from "@/hooks/useLivenessDetector";
import { DetectedObject, useObjectDetector } from "@/hooks/useObjectDetector";

type ThreatLevel = "none" | "low" | "medium" | "high" | "critical";

type ThreatConfig = {
  id: number;
  objectLabel: string;
  displayName: string;
  threatLevel: ThreatLevel;
  alertMessage: string;
  enabled: boolean;
};

type CameraConfig = {
  id: number;
  name: string;
  location: string;
  sourceType: "browser" | "rtsp" | "http";
  streamUrl: string;
  enabled: boolean;
};

type ThreatSnapshot = {
  id: number;
  objectLabel: string;
  displayName: string;
  threatLevel: Exclude<ThreatLevel, "none">;
  alertMessage: string;
  confidence: number;
  imageData: string;
  capturedAt: string;
};

type DetectionRecord = {
  id: number;
  confidence: number;
};

type ObjectSummary = {
  label: string;
  displayName: string;
  count: number;
  bestScore: number;
  threatLevel: ThreatLevel;
};

const { Text, Title } = Typography;
const SNAPSHOT_COOLDOWN_MS = 12000;

const THREAT_RANK: Record<ThreatLevel, number> = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4
};

const THREAT_META: Record<ThreatLevel, { label: string; color: string }> = {
  none: { label: "无", color: "default" },
  low: { label: "低", color: "green" },
  medium: { label: "中", color: "gold" },
  high: { label: "高", color: "volcano" },
  critical: { label: "严重", color: "red" }
};

const LIVENESS_META: Record<LivenessStatus, { color: string; label: string }> = {
  disabled: { color: "default", label: "未开启" },
  idle: { color: "default", label: "等待开始" },
  loading: { color: "processing", label: "加载中" },
  "no-face": { color: "warning", label: "未见人脸" },
  checking: { color: "blue", label: "检测中" },
  passed: { color: "success", label: "已通过" },
  error: { color: "error", label: "异常" }
};

async function readApiJson<T>(response: Response): Promise<T> {
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error ?? "请求失败");
  }

  return data as T;
}

function summarizeObjects(objects: DetectedObject[], configMap: Map<string, ThreatConfig>) {
  const summaryMap = new Map<string, ObjectSummary>();

  for (const object of objects) {
    const config = configMap.get(object.label);
    const threatLevel = config?.enabled ? config.threatLevel : "none";
    const existing = summaryMap.get(object.label);

    if (existing) {
      existing.count += 1;
      existing.bestScore = Math.max(existing.bestScore, object.score);
      existing.threatLevel =
        THREAT_RANK[threatLevel] > THREAT_RANK[existing.threatLevel] ? threatLevel : existing.threatLevel;
      continue;
    }

    summaryMap.set(object.label, {
      label: object.label,
      displayName: config?.displayName || object.displayName,
      count: 1,
      bestScore: object.score,
      threatLevel
    });
  }

  return Array.from(summaryMap.values()).sort((a, b) => {
    const threatDiff = THREAT_RANK[b.threatLevel] - THREAT_RANK[a.threatLevel];
    return threatDiff || b.bestScore - a.bestScore;
  });
}

function formatTime(value: string | Date) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(new Date(value));
}

function getBoxStyle(object: DetectedObject): CSSProperties {
  return {
    left: `${object.box?.x ?? 0}%`,
    top: `${object.box?.y ?? 0}%`,
    width: `${object.box?.width ?? 0}%`,
    height: `${object.box?.height ?? 0}%`
  };
}

function getBoxClass(level: ThreatLevel) {
  return `detection-box level-${level}`;
}

function getLivenessBoxStyle(box: LivenessBox): CSSProperties {
  return {
    left: `${box.x}%`,
    top: `${box.y}%`,
    width: `${box.width}%`,
    height: `${box.height}%`
  };
}

export default function CameraDetector() {
  const { notification } = AntdApp.useApp();
  const {
    videoRef,
    isRunning,
    isLoading,
    objects,
    error: cameraError,
    startDetection,
    stopDetection
  } = useObjectDetector();

  const activeRecordsRef = useRef<Record<string, DetectionRecord>>({});
  const pendingRecordsRef = useRef<Set<string>>(new Set());
  const lastCaptureRef = useRef<Record<string, number>>({});
  const lastNoticeRef = useRef<Record<string, number>>({});
  const [configs, setConfigs] = useState<ThreatConfig[]>([]);
  const [cameras, setCameras] = useState<CameraConfig[]>([]);
  const [snapshots, setSnapshots] = useState<ThreatSnapshot[]>([]);
  const [systemError, setSystemError] = useState<string | null>(null);
  const [livenessEnabled, setLivenessEnabled] = useState(false);
  const liveness = useLivenessDetector({
    enabled: livenessEnabled,
    isRunning,
    videoRef
  });
  const pageError = cameraError || systemError || (livenessEnabled ? liveness.error : null);

  const currentCamera = useMemo(
    () => cameras.find((camera) => camera.enabled) ?? cameras[0] ?? null,
    [cameras]
  );
  const configMap = useMemo(() => new Map(configs.map((config) => [config.objectLabel, config])), [configs]);
  const objectSummaries = useMemo(() => summarizeObjects(objects, configMap), [configMap, objects]);
  const visibleBoxes = objects.filter((object) => object.box).slice(0, 16);
  const threatObjects = useMemo(
    () =>
      objects
        .map((object) => ({ object, config: configMap.get(object.label) }))
        .filter(
          (item): item is { object: DetectedObject; config: ThreatConfig } =>
            Boolean(item.config?.enabled && item.config.threatLevel !== "none")
        )
        .sort((a, b) => {
          const threatDiff = THREAT_RANK[b.config.threatLevel] - THREAT_RANK[a.config.threatLevel];
          return threatDiff || b.object.score - a.object.score;
        }),
    [configMap, objects]
  );
  const primaryThreat = threatObjects[0];

  const loadPageData = useCallback(async () => {
    try {
      const [configData, cameraData, snapshotData] = await Promise.all([
        fetch("/api/threat-configs").then((response) => readApiJson<{ configs: ThreatConfig[] }>(response)),
        fetch("/api/cameras").then((response) => readApiJson<{ cameras: CameraConfig[] }>(response)),
        fetch("/api/snapshots?limit=6").then((response) => readApiJson<{ snapshots: ThreatSnapshot[] }>(response))
      ]);

      setConfigs(configData.configs);
      setCameras(cameraData.cameras);
      setSnapshots(snapshotData.snapshots);
      setSystemError(null);
    } catch (error) {
      setSystemError(error instanceof Error ? error.message : "加载数据失败");
    }
  }, []);

  const captureThreatFrame = useCallback(
    async (object: DetectedObject, config: ThreatConfig) => {
      const video = videoRef.current;

      if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
        return;
      }

      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext("2d");

      if (!context) {
        return;
      }

      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      context.lineWidth = Math.max(3, canvas.width / 360);
      context.font = `${Math.max(18, canvas.width / 44)}px Arial`;
      context.textBaseline = "top";

      for (const detectedObject of objects.filter((item) => item.box)) {
        const detectedConfig = configMap.get(detectedObject.label);
        const level = detectedConfig?.enabled ? detectedConfig.threatLevel : "none";
        const box = detectedObject.box;

        if (!box) {
          continue;
        }

        const x = (box.x / 100) * canvas.width;
        const y = (box.y / 100) * canvas.height;
        const width = (box.width / 100) * canvas.width;
        const height = (box.height / 100) * canvas.height;
        const color = level === "critical" || level === "high" ? "#ff4d5f" : "#1677ff";
        const label = `${detectedConfig?.displayName || detectedObject.displayName} ${Math.round(
          detectedObject.score * 100
        )}%`;

        context.strokeStyle = color;
        context.fillStyle = color;
        context.strokeRect(x, y, width, height);
        context.fillRect(x, Math.max(0, y - 30), context.measureText(label).width + 18, 28);
        context.fillStyle = "#fff";
        context.fillText(label, x + 8, Math.max(0, y - 25));
      }

      const timeLabel = new Intl.DateTimeFormat("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      }).format(new Date());

      context.fillStyle = "rgba(0, 0, 0, 0.7)";
      context.fillRect(0, 0, canvas.width, 52);
      context.fillStyle = "#ffffff";
      context.fillText(`${config.alertMessage} / ${timeLabel}`, 18, 15);

      const response = await fetch("/api/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          objectLabel: config.objectLabel,
          displayName: config.displayName,
          threatLevel: config.threatLevel,
          alertMessage: config.alertMessage,
          confidence: object.score,
          imageData: canvas.toDataURL("image/jpeg", 0.86),
          detectedObjects: objects
        })
      });
      const data = await readApiJson<{ snapshot: ThreatSnapshot }>(response);

      setSnapshots((current) => [data.snapshot, ...current].slice(0, 6));
    },
    [configMap, objects, videoRef]
  );

  const syncHistoryRecords = useCallback(async () => {
    const currentMap = new Map<string, DetectedObject>();

    for (const object of objects) {
      const existing = currentMap.get(object.label);

      if (!existing || object.score > existing.score) {
        currentMap.set(object.label, object);
      }
    }

    for (const [label, record] of Object.entries(activeRecordsRef.current)) {
      const currentObject = currentMap.get(label);

      if (currentObject) {
        record.confidence = Math.max(record.confidence, currentObject.score);
        continue;
      }

      delete activeRecordsRef.current[label];
      fetch(`/api/history/${record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confidence: record.confidence })
      }).catch(() => undefined);
    }

    for (const [label, object] of currentMap.entries()) {
      if (activeRecordsRef.current[label] || pendingRecordsRef.current.has(label)) {
        continue;
      }

      pendingRecordsRef.current.add(label);
      const config = configMap.get(label);

      try {
        const response = await fetch("/api/history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cameraId: currentCamera?.id ?? null,
            cameraName: currentCamera?.name ?? "本地摄像头",
            objectLabel: label,
            displayName: config?.displayName || object.displayName,
            threatLevel: config?.enabled ? config.threatLevel : "none",
            confidence: object.score
          })
        });
        const data = await readApiJson<{ record: DetectionRecord }>(response);
        activeRecordsRef.current[label] = data.record;
      } catch {
        // 历史记录失败不阻断实时检测。
      } finally {
        pendingRecordsRef.current.delete(label);
      }
    }
  }, [configMap, currentCamera, objects]);

  useEffect(() => {
    loadPageData();
  }, [loadPageData]);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    syncHistoryRecords();
  }, [isRunning, syncHistoryRecords]);

  useEffect(() => {
    if (isRunning) {
      return;
    }

    for (const record of Object.values(activeRecordsRef.current)) {
      fetch(`/api/history/${record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confidence: record.confidence })
      }).catch(() => undefined);
    }

    activeRecordsRef.current = {};
    pendingRecordsRef.current.clear();
  }, [isRunning]);

  useEffect(() => {
    if (!isRunning || !primaryThreat) {
      return;
    }

    const key = primaryThreat.config.objectLabel;
    const now = Date.now();
    const lastCaptureAt = lastCaptureRef.current[key] ?? 0;

    if (now - lastCaptureAt < SNAPSHOT_COOLDOWN_MS) {
      return;
    }

    lastCaptureRef.current[key] = now;
    captureThreatFrame(primaryThreat.object, primaryThreat.config).catch((error) => {
      setSystemError(error instanceof Error ? error.message : "保存告警截图失败");
    });
  }, [captureThreatFrame, isRunning, primaryThreat]);

  useEffect(() => {
    if (!isRunning || !primaryThreat) {
      return;
    }

    const key = primaryThreat.config.objectLabel;
    const now = Date.now();
    const lastNoticeAt = lastNoticeRef.current[key] ?? 0;

    if (now - lastNoticeAt < 6000) {
      return;
    }

    lastNoticeRef.current[key] = now;
    notification.warning({
      message: primaryThreat.config.alertMessage,
      description: `${primaryThreat.config.displayName} / ${
        THREAT_META[primaryThreat.config.threatLevel].label
      }危 / ${Math.round(primaryThreat.object.score * 100)}%`,
      placement: "topRight"
    });
  }, [isRunning, notification, primaryThreat]);

  return (
    <Space className="page-stack home-monitor" direction="vertical" size={12}>
      {pageError && <Alert message={pageError} showIcon type="error" />}

      <div className="monitor-layout">
        <Card
          className="video-card monitor-video-card"
          title={
            <Space>
              <CameraOutlined />
              <span>{currentCamera?.name ?? "本地摄像头"}</span>
              <Badge color={isRunning ? "green" : "default"} text={isRunning ? "分析中" : "未启动"} />
            </Space>
          }
          extra={
            <Space wrap>
              <Space align="center" className="liveness-toggle" size={6}>
                <Text type="secondary">活体</Text>
                <Switch
                  checked={livenessEnabled}
                  disabled={isLoading}
                  onChange={setLivenessEnabled}
                  size="small"
                />
              </Space>
              <Button icon={<ReloadOutlined />} onClick={loadPageData} size="small">
                刷新
              </Button>
              <Button
                disabled={isRunning || isLoading}
                icon={<PlayCircleOutlined />}
                onClick={startDetection}
                size="small"
                type="primary"
              >
                开始分析
              </Button>
              <Button
                danger
                disabled={!isRunning && !isLoading}
                icon={<PauseCircleOutlined />}
                onClick={stopDetection}
                size="small"
              >
                停止
              </Button>
            </Space>
          }
        >
          <div className="video-shell">
            <video ref={videoRef} autoPlay muted playsInline aria-label="摄像头实时画面" />

            {!isRunning && !isLoading ? (
              <div className="video-empty-state">
                <Title level={3}>摄像头未启动</Title>
                <Text type="secondary">点击“开始分析”后读取浏览器摄像头</Text>
              </div>
            ) : null}

            <div className="detection-layer" aria-hidden="true">
              {visibleBoxes.map((object) => {
                const config = configMap.get(object.label);
                const level = config?.enabled ? config.threatLevel : "none";

                return (
                  <span className={getBoxClass(level)} key={object.id} style={getBoxStyle(object)}>
                    <em>
                      {config?.displayName || object.displayName} {Math.round(object.score * 100)}%
                    </em>
                  </span>
                );
              })}
            </div>

            {livenessEnabled && liveness.faceBox ? (
              <span
                className={`liveness-box status-${liveness.status}`}
                style={getLivenessBoxStyle(liveness.faceBox)}
              >
                <em>{liveness.message}</em>
              </span>
            ) : null}

            <time className="video-time">{formatTime(new Date())}</time>
          </div>
        </Card>

        <aside className="monitor-sidebar">
          <div className="metric-compact-grid">
            <Card>
              <Statistic title="当前目标" value={objects.length} />
            </Card>
            <Card>
              <Statistic title="告警目标" value={threatObjects.length} valueStyle={{ color: "#ff4d4f" }} />
            </Card>
            <Card>
              <Statistic title="威胁项" value={configs.filter((item) => item.threatLevel !== "none").length} />
            </Card>
          </div>

          <Card className="monitor-card result-card" title="实时分析结果">
            {objectSummaries.length ? (
              <List
                dataSource={objectSummaries.slice(0, 6)}
                renderItem={(item) => (
                  <List.Item>
                    <Flex align="center" className="result-row" justify="space-between">
                      <Space size={8}>
                        <Tag color={THREAT_META[item.threatLevel].color}>
                          {THREAT_META[item.threatLevel].label}
                        </Tag>
                        <div>
                          <Text strong>{item.displayName}</Text>
                          <br />
                          <Text type="secondary">{item.label}</Text>
                        </div>
                      </Space>
                      <Space size={6}>
                        <Text>{Math.round(item.bestScore * 100)}%</Text>
                        <Tag color="blue">x{item.count}</Tag>
                      </Space>
                    </Flex>
                  </List.Item>
                )}
              />
            ) : (
              <Empty description="暂无识别结果" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>

          <Card className="monitor-card info-card" title="模型信息">
            <Descriptions column={1} size="small">
              <Descriptions.Item label="模型">EfficientDet-Lite0</Descriptions.Item>
              <Descriptions.Item label="推理方式">本地浏览器</Descriptions.Item>
              <Descriptions.Item label="检测间隔">约 700ms</Descriptions.Item>
              <Descriptions.Item label="活体检测">
                <Tag color={LIVENESS_META[liveness.status].color}>
                  {livenessEnabled ? liveness.message : LIVENESS_META.disabled.label}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="位置">{currentCamera?.location || "未配置"}</Descriptions.Item>
            </Descriptions>
            {livenessEnabled ? (
              <div className="liveness-evidence-row">
                <Tag color={liveness.evidence.blink ? "success" : "default"}>眨眼</Tag>
                <Tag color={liveness.evidence.mouthOpen ? "success" : "default"}>张嘴</Tag>
                <Tag color={liveness.evidence.headTurn ? "success" : "default"}>转头</Tag>
              </div>
            ) : null}
          </Card>

          <Card
            className="monitor-card recent-card"
            extra={
              <Button href="/snapshots" size="small" type="link">
                全部
              </Button>
            }
            title="最近截图"
          >
            {snapshots.length ? (
              <div className="recent-snapshot-list">
                {snapshots.slice(0, 4).map((snapshot) => (
                  <article className="recent-snapshot-item" key={snapshot.id}>
                    <img
                      alt={`${snapshot.displayName} 告警截图`}
                      className="recent-snapshot-thumb"
                      src={snapshot.imageData}
                    />
                    <div className="recent-snapshot-info">
                      <div className="recent-snapshot-title">
                        <Text strong>{snapshot.displayName}</Text>
                        <Tag color={THREAT_META[snapshot.threatLevel].color}>
                          {THREAT_META[snapshot.threatLevel].label}
                        </Tag>
                      </div>
                      <Text className="recent-snapshot-message" type="secondary">
                        {snapshot.alertMessage}
                      </Text>
                      <time>{formatTime(snapshot.capturedAt)}</time>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <Empty description="暂无截图" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>
        </aside>
      </div>
    </Space>
  );
}
