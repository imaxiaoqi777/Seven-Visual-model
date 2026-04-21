"use client";

import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Button, Card, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tag, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useState } from "react";

type ThreatLevel = "none" | "low" | "medium" | "high" | "critical";

type ThreatConfig = {
  id: number;
  objectLabel: string;
  displayName: string;
  threatLevel: ThreatLevel;
  alertMessage: string;
  enabled: boolean;
};

type ThreatForm = {
  objectLabel: string;
  displayName: string;
  threatLevel: ThreatLevel;
  alertMessage: string;
  enabled: boolean;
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

export default function ThreatsPage() {
  const [configs, setConfigs] = useState<ThreatConfig[]>([]);
  const [editingConfig, setEditingConfig] = useState<ThreatConfig | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm<ThreatForm>();
  const [messageApi, contextHolder] = message.useMessage();

  const loadConfigs = useCallback(async () => {
    setLoading(true);

    try {
      const data = await fetch("/api/threat-configs").then((response) =>
        readApiJson<{ configs: ThreatConfig[] }>(response)
      );
      setConfigs(data.configs);
    } catch (error) {
      messageApi.error(error instanceof Error ? error.message : "加载威胁配置失败");
    } finally {
      setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    loadConfigs();
  }, [loadConfigs]);

  const openCreateModal = () => {
    setEditingConfig(null);
    form.setFieldsValue({
      objectLabel: "",
      displayName: "",
      threatLevel: "none",
      alertMessage: "",
      enabled: true
    });
    setModalOpen(true);
  };

  const openEditModal = (config: ThreatConfig) => {
    setEditingConfig(config);
    form.setFieldsValue(config);
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    const values = await form.validateFields();
    const endpoint = editingConfig ? `/api/threat-configs/${editingConfig.id}` : "/api/threat-configs";
    const method = editingConfig ? "PUT" : "POST";

    try {
      await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      }).then((response) => readApiJson<{ config: ThreatConfig }>(response));

      messageApi.success("保存成功");
      setModalOpen(false);
      loadConfigs();
    } catch (error) {
      messageApi.error(error instanceof Error ? error.message : "保存失败");
    }
  };

  const handleDelete = async (config: ThreatConfig) => {
    try {
      await fetch(`/api/threat-configs/${config.id}`, { method: "DELETE" }).then((response) =>
        readApiJson<{ ok: true }>(response)
      );
      messageApi.success("删除成功");
      loadConfigs();
    } catch (error) {
      messageApi.error(error instanceof Error ? error.message : "删除失败");
    }
  };

  const columns: ColumnsType<ThreatConfig> = [
    {
      title: "物品标签",
      dataIndex: "objectLabel"
    },
    {
      title: "显示名称",
      dataIndex: "displayName"
    },
    {
      title: "威胁等级",
      dataIndex: "threatLevel",
      render: (level: ThreatLevel) => <Tag color={THREAT_META[level].color}>{THREAT_META[level].label}</Tag>
    },
    {
      title: "告警信息",
      dataIndex: "alertMessage",
      responsive: ["md"]
    },
    {
      title: "启用",
      dataIndex: "enabled",
      render: (enabled: boolean) => <Tag color={enabled ? "green" : "default"}>{enabled ? "启用" : "停用"}</Tag>
    },
    {
      title: "操作",
      render: (_, record) => (
        <Space>
          <Button icon={<EditOutlined />} onClick={() => openEditModal(record)} size="small">
            编辑
          </Button>
          <Popconfirm onConfirm={() => handleDelete(record)} title="确认删除该配置？">
            <Button danger icon={<DeleteOutlined />} size="small">
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <Space className="page-stack" direction="vertical" size={16}>
      {contextHolder}
      <Card
        title="威胁管理"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={loadConfigs}>
              刷新
            </Button>
            <Button icon={<PlusOutlined />} onClick={openCreateModal} type="primary">
              新增配置
            </Button>
          </Space>
        }
      >
        <Table
          columns={columns}
          dataSource={configs}
          loading={loading}
          pagination={{ pageSize: 10 }}
          rowKey="id"
          scroll={{ x: 760 }}
        />
      </Card>

      <Modal
        destroyOnHidden
        onCancel={() => setModalOpen(false)}
        onOk={handleSubmit}
        open={modalOpen}
        title={editingConfig ? "编辑威胁配置" : "新增威胁配置"}
      >
        <Form form={form} layout="vertical">
          <Form.Item label="物品标签" name="objectLabel" rules={[{ required: true, message: "请输入模型标签" }]}>
            <Input disabled={Boolean(editingConfig)} placeholder="person / knife / car" />
          </Form.Item>
          <Form.Item label="显示名称" name="displayName" rules={[{ required: true, message: "请输入显示名称" }]}>
            <Input placeholder="行人" />
          </Form.Item>
          <Form.Item label="威胁等级" name="threatLevel" rules={[{ required: true }]}>
            <Select
              options={Object.entries(THREAT_META).map(([value, meta]) => ({
                value,
                label: meta.label
              }))}
            />
          </Form.Item>
          <Form.Item label="告警信息" name="alertMessage" rules={[{ required: true, message: "请输入告警信息" }]}>
            <Input.TextArea autoSize={{ minRows: 2 }} />
          </Form.Item>
          <Form.Item label="启用告警" name="enabled" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
}
