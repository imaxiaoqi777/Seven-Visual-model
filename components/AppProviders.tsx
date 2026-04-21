"use client";

import { App, ConfigProvider, theme } from "antd";
import zhCN from "antd/locale/zh_CN";

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: theme.darkAlgorithm,
        token: {
          colorPrimary: "#7051B8",
          borderRadius: 8,
          colorBgLayout: "#0A0A0D",
          colorBgContainer: "#1C1D22",
          colorBorder: "#2B2B34",
          colorText: "#D9D6E1",
          colorTextSecondary: "#85818D",
          colorSuccess: "#5EBC77",
          colorWarning: "#D6A23E",
          colorError: "#D85C6A",
          boxShadow: "0 18px 46px rgba(0, 0, 0, 0.38)"
        },
        components: {
          Layout: {
            headerBg: "#050506",
            siderBg: "#111216"
          },
          Card: {
            headerBg: "transparent"
          },
          Menu: {
            itemBg: "transparent",
            itemSelectedBg: "rgba(112, 81, 184, 0.18)",
            itemSelectedColor: "#BFA7FF"
          }
        }
      }}
    >
      <App>{children}</App>
    </ConfigProvider>
  );
}
