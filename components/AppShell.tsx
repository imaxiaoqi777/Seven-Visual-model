"use client";

import {
  AlertOutlined,
  CameraOutlined,
  HistoryOutlined,
  PictureOutlined,
  RadarChartOutlined
} from "@ant-design/icons";
import { Menu, Typography } from "antd";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";

const { Text } = Typography;

const menuItems = [
  {
    key: "/",
    icon: <RadarChartOutlined />,
    label: <Link href="/">实时分析</Link>
  },
  {
    key: "/history",
    icon: <HistoryOutlined />,
    label: <Link href="/history">历史记录</Link>
  },
  {
    key: "/threats",
    icon: <AlertOutlined />,
    label: <Link href="/threats">威胁管理</Link>
  },
  {
    key: "/snapshots",
    icon: <PictureOutlined />,
    label: <Link href="/snapshots">截图管理</Link>
  },
  {
    key: "/cameras",
    icon: <CameraOutlined />,
    label: <Link href="/cameras">摄像头管理</Link>
  }
];

function getSelectedKey(pathname: string) {
  if (pathname === "/") {
    return "/";
  }

  return menuItems.find((item) => item.key !== "/" && pathname.startsWith(item.key))?.key ?? "/";
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const selectedKeys = useMemo(() => [getSelectedKey(pathname)], [pathname]);

  return (
    <main className="app-stage">
      <section className="desktop-frame">
        <header className="window-bar">
          <div className="window-controls" aria-hidden="true">
            <span className="control-red" />
            <span className="control-yellow" />
            <span className="control-green" />
          </div>

          <div className="brand-block">
            <strong>Seven 视觉模型</strong>
            <Text type="secondary">Local Vision Console</Text>
          </div>

          <Menu className="app-menu" items={menuItems} mode="horizontal" selectedKeys={selectedKeys} />
        </header>

        <div className="app-content">{children}</div>
      </section>
    </main>
  );
}
