import type { Metadata } from "next";
import "antd/dist/reset.css";
import AppProviders from "@/components/AppProviders";
import AppShell from "@/components/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Seven视觉模型",
  description: "本地摄像头目标检测、威胁告警、截图管理和历史记录。"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
