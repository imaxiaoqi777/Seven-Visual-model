"use client";

import { ReloadOutlined } from "@ant-design/icons";
import { Button, Card, Space, Table, Tag, Typography, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useState } from "react";

type ThreatLevel = "none" | "low" | "medium" | "high" | "critical";

type DetectionRecord = {
  id: number;
  cameraName: string;
  objectLabel: string;
  displayName: string;
  threatLevel: ThreatLevel;
  confidence: number;
  enteredAt: string;
  exitedAt: string | null;
  durationMs: number | null;
};

const THREAT_META: Record<ThreatLevel, { label: string; color: string }> = {
  none: { label: "无", color: "default" },
  low: { label: "低", color: "green" },
  medium: { label: "中", color: "gold" },
  high: { label: "高", color: "volcano" },
  critical: { label: "严重", color: "red" }
};

async function readApiJson<T>(response: Response): Promise<T> {
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error ?? "请求失败");
  }

  return data as T;
}

function formatTime(value: string | null) {
  if (!value) {
    return "进行中";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(new Date(value));
}

function formatDuration(durationMs: number | null) {
  if (durationMs === null) {
    return "进行中";
  }

  const seconds = Math.max(1, Math.round(durationMs / 1000));
  const minutes = Math.floor(seconds / 60);
  const restSeconds = seconds % 60;

  return minutes > 0 ? `${minutes}分${restSeconds}秒` : `${restSeconds}秒`;
}

export default function HistoryPage() {
  const [records, setRecords] = useState<DetectionRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [messageApi, contextHolder] = message.useMessage();

  const loadRecords = useCallback(async () => {
    setLoading(true);

    try {
      const data = await fetch("/api/history?limit=300").then((response) =>
        readApiJson<{ records: DetectionRecord[] }>(response)
      );

      setRecords(data.records);
    } catch (error) {
      messageApi.error(error instanceof Error ? error.message : "加载历史记录失败");
    } finally {
      setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const columns: ColumnsType<DetectionRecord> = [
    {
      title: "目标",
      dataIndex: "displayName",
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{record.displayName}</Typography.Text>
          <Typography.Text type="secondary">{record.objectLabel}</Typography.Text>
        </Space>
      )
    },
    {
      title: "摄像头",
      dataIndex: "cameraName",
      responsive: ["md"]
    },
    {
      title: "威胁等级",
      dataIndex: "threatLevel",
      render: (level: ThreatLevel) => <Tag color={THREAT_META[level].color}>{THREAT_META[level].label}</Tag>
    },
    {
      title: "最高置信度",
      dataIndex: "confidence",
      render: (value: number) => `${Math.round(value * 100)}%`,
      sorter: (a, b) => a.confidence - b.confidence,
      responsive: ["sm"]
    },
    {
      title: "进入时间",
      dataIndex: "enteredAt",
      render: formatTime,
      sorter: (a, b) => new Date(a.enteredAt).getTime() - new Date(b.enteredAt).getTime()
    },
    {
      title: "离开时间",
      dataIndex: "exitedAt",
      render: formatTime,
      responsive: ["lg"]
    },
    {
      title: "停留时长",
      dataIndex: "durationMs",
      render: formatDuration
    }
  ];

  return (
    <Space className="page-stack" direction="vertical" size={16}>
      {contextHolder}
      <Card
        title="历史记录"
        extra={
          <Button icon={<ReloadOutlined />} onClick={loadRecords}>
            刷新
          </Button>
        }
      >
        <Table
          columns={columns}
          dataSource={records}
          loading={loading}
          pagination={{ pageSize: 12, showSizeChanger: true }}
          rowKey="id"
          scroll={{ x: 760 }}
        />
      </Card>
    </Space>
  );
}
