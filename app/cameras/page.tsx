"use client";

import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Button, Card, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tag, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useState } from "react";

type CameraConfig = {
  id: number;
  name: string;
  location: string;
  sourceType: "browser" | "rtsp" | "http";
  streamUrl: string;
  enabled: boolean;
};

type CameraForm = {
  name: string;
  location: string;
  sourceType: "browser" | "rtsp" | "http";
  streamUrl: string;
  enabled: boolean;
};

async function readApiJson<T>(response: Response): Promise<T> {
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error ?? "请求失败");
  }

  return data as T;
}

export default function CamerasPage() {
  const [cameras, setCameras] = useState<CameraConfig[]>([]);
  const [editingCamera, setEditingCamera] = useState<CameraConfig | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm<CameraForm>();
  const [messageApi, contextHolder] = message.useMessage();

  const loadCameras = useCallback(async () => {
    setLoading(true);

    try {
      const data = await fetch("/api/cameras").then((response) =>
        readApiJson<{ cameras: CameraConfig[] }>(response)
      );
      setCameras(data.cameras);
    } catch (error) {
      messageApi.error(error instanceof Error ? error.message : "加载摄像头失败");
    } finally {
      setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    loadCameras();
  }, [loadCameras]);

  const openCreateModal = () => {
    setEditingCamera(null);
    form.setFieldsValue({
      name: "",
      location: "",
      sourceType: "browser",
      streamUrl: "",
      enabled: true
    });
    setModalOpen(true);
  };

  const openEditModal = (camera: CameraConfig) => {
    setEditingCamera(camera);
    form.setFieldsValue(camera);
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    const values = await form.validateFields();
    const endpoint = editingCamera ? `/api/cameras/${editingCamera.id}` : "/api/cameras";
    const method = editingCamera ? "PUT" : "POST";

    try {
      await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      }).then((response) => readApiJson<{ camera: CameraConfig }>(response));

      messageApi.success("保存成功");
      setModalOpen(false);
      loadCameras();
    } catch (error) {
      messageApi.error(error instanceof Error ? error.message : "保存失败");
    }
  };

  const handleDelete = async (camera: CameraConfig) => {
    try {
      await fetch(`/api/cameras/${camera.id}`, { method: "DELETE" }).then((response) =>
        readApiJson<{ ok: true }>(response)
      );
      messageApi.success("删除成功");
      loadCameras();
    } catch (error) {
      messageApi.error(error instanceof Error ? error.message : "删除失败");
    }
  };

  const columns: ColumnsType<CameraConfig> = [
    {
      title: "名称",
      dataIndex: "name"
    },
    {
      title: "位置",
      dataIndex: "location",
      responsive: ["sm"]
    },
    {
      title: "来源",
      dataIndex: "sourceType",
      render: (value: CameraConfig["sourceType"]) => <Tag color="blue">{value}</Tag>
    },
    {
      title: "地址",
      dataIndex: "streamUrl",
      render: (value: string) => value || "浏览器摄像头",
      responsive: ["md"]
    },
    {
      title: "状态",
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
          <Popconfirm onConfirm={() => handleDelete(record)} title="确认删除该摄像头？">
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
        title="摄像头管理"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={loadCameras}>
              刷新
            </Button>
            <Button icon={<PlusOutlined />} onClick={openCreateModal} type="primary">
              新增摄像头
            </Button>
          </Space>
        }
      >
        <Table
          columns={columns}
          dataSource={cameras}
          loading={loading}
          pagination={{ pageSize: 10 }}
          rowKey="id"
          scroll={{ x: 720 }}
        />
      </Card>

      <Modal
        destroyOnHidden
        onCancel={() => setModalOpen(false)}
        onOk={handleSubmit}
        open={modalOpen}
        title={editingCamera ? "编辑摄像头" : "新增摄像头"}
      >
        <Form form={form} layout="vertical">
          <Form.Item label="名称" name="name" rules={[{ required: true, message: "请输入摄像头名称" }]}>
            <Input placeholder="本地摄像头" />
          </Form.Item>
          <Form.Item label="位置" name="location">
            <Input placeholder="入口 / 仓库 / 办公区" />
          </Form.Item>
          <Form.Item label="来源类型" name="sourceType" rules={[{ required: true }]}>
            <Select
              options={[
                { value: "browser", label: "浏览器摄像头" },
                { value: "rtsp", label: "RTSP 地址" },
                { value: "http", label: "HTTP 视频流" }
              ]}
            />
          </Form.Item>
          <Form.Item label="视频地址" name="streamUrl">
            <Input placeholder="浏览器摄像头可留空" />
          </Form.Item>
          <Form.Item label="启用" name="enabled" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
}
