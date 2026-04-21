"use client";

import { DeleteOutlined, EyeOutlined, ReloadOutlined } from "@ant-design/icons";
import { Button, Card, Empty, Image, List, Modal, Popconfirm, Space, Tag, Typography, message } from "antd";
import { useCallback, useEffect, useState } from "react";

type ThreatLevel = "low" | "medium" | "high" | "critical";

type ThreatSnapshot = {
  id: number;
  objectLabel: string;
  displayName: string;
  threatLevel: ThreatLevel;
  alertMessage: string;
  confidence: number;
  imageData: string;
  capturedAt: string;
};

const THREAT_META: Record<ThreatLevel, { label: string; color: string }> = {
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

function formatTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(new Date(value));
}

export default function SnapshotsPage() {
  const [snapshots, setSnapshots] = useState<ThreatSnapshot[]>([]);
  const [selectedSnapshot, setSelectedSnapshot] = useState<ThreatSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [messageApi, contextHolder] = message.useMessage();

  const loadSnapshots = useCallback(async () => {
    setLoading(true);

    try {
      const data = await fetch("/api/snapshots?limit=60").then((response) =>
        readApiJson<{ snapshots: ThreatSnapshot[] }>(response)
      );
      setSnapshots(data.snapshots);
    } catch (error) {
      messageApi.error(error instanceof Error ? error.message : "加载截图失败");
    } finally {
      setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    loadSnapshots();
  }, [loadSnapshots]);

  const handleDelete = async (snapshot: ThreatSnapshot) => {
    try {
      await fetch(`/api/snapshots/${snapshot.id}`, { method: "DELETE" }).then((response) =>
        readApiJson<{ ok: true }>(response)
      );
      messageApi.success("删除成功");
      setSnapshots((current) => current.filter((item) => item.id !== snapshot.id));
      setSelectedSnapshot((current) => (current?.id === snapshot.id ? null : current));
    } catch (error) {
      messageApi.error(error instanceof Error ? error.message : "删除截图失败");
    }
  };

  return (
    <Space className="page-stack" direction="vertical" size={16}>
      {contextHolder}
      <Card
        title="截图管理"
        extra={
          <Space wrap>
            <Button icon={<ReloadOutlined />} onClick={loadSnapshots}>
              刷新
            </Button>
            <Popconfirm
              disabled={snapshots.length === 0}
              okButtonProps={{ danger: true }}
              onConfirm={async () => {
                try {
                  const data = await fetch("/api/snapshots", { method: "DELETE" }).then((response) =>
                    readApiJson<{ ok: true; deletedCount: number }>(response)
                  );

                  setSnapshots([]);
                  setSelectedSnapshot(null);
                  messageApi.success(`已删除 ${data.deletedCount} 张截图`);
                } catch (error) {
                  messageApi.error(error instanceof Error ? error.message : "全部删除失败");
                }
              }}
              title="确认删除全部截图？"
            >
              <Button danger disabled={snapshots.length === 0} icon={<DeleteOutlined />}>
                全部删除
              </Button>
            </Popconfirm>
          </Space>
        }
      >
        {snapshots.length ? (
          <List
            className="snapshot-list"
            dataSource={snapshots}
            grid={{ gutter: 16, xxl: 4, xl: 3, lg: 3, md: 2, sm: 1, xs: 1 }}
            loading={loading}
            pagination={{ hideOnSinglePage: true, pageSize: 8, size: "small" }}
            renderItem={(snapshot) => (
              <List.Item>
                <Card
                  cover={<img alt={`${snapshot.displayName} 截图`} src={snapshot.imageData} />}
                  actions={[
                    <Button
                      icon={<EyeOutlined />}
                      key="preview"
                      onClick={() => setSelectedSnapshot(snapshot)}
                      type="link"
                    >
                      预览
                    </Button>,
                    <Popconfirm key="delete" onConfirm={() => handleDelete(snapshot)} title="确认删除该截图？">
                      <Button danger icon={<DeleteOutlined />} type="link">
                        删除
                      </Button>
                    </Popconfirm>
                  ]}
                >
                  <Card.Meta
                    description={
                      <Space direction="vertical" size={4}>
                        <Typography.Text>{snapshot.alertMessage}</Typography.Text>
                        <Typography.Text type="secondary">{formatTime(snapshot.capturedAt)}</Typography.Text>
                      </Space>
                    }
                    title={
                      <Space>
                        <span>{snapshot.displayName}</span>
                        <Tag color={THREAT_META[snapshot.threatLevel].color}>
                          {THREAT_META[snapshot.threatLevel].label}
                        </Tag>
                      </Space>
                    }
                  />
                </Card>
              </List.Item>
            )}
          />
        ) : (
          <Empty description="暂无告警截图" />
        )}
      </Card>

      <Modal footer={null} onCancel={() => setSelectedSnapshot(null)} open={Boolean(selectedSnapshot)} width={960}>
        {selectedSnapshot ? (
          <Space className="page-stack" direction="vertical" size={12}>
            <Image alt="截图预览" preview={false} src={selectedSnapshot.imageData} width="100%" />
            <Typography.Title level={5}>{selectedSnapshot.alertMessage}</Typography.Title>
            <Typography.Text type="secondary">{formatTime(selectedSnapshot.capturedAt)}</Typography.Text>
          </Space>
        ) : null}
      </Modal>
    </Space>
  );
}
