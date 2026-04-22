# Seven 视觉模型（1.0.0）/Seven-Visual-model（1.0.0）

一个基于浏览器摄像头的本地实时目标检测与告警管理平台。项目使用 Next.js App Router、TypeScript、MediaPipe Object Detector 和 MySQL 构建，支持实时摄像头画面分析、目标识别、威胁等级配置、告警截图、截图管理、历史记录和摄像头配置。

本项目不调用付费 AI 接口，目标检测模型在浏览器端通过 MediaPipe WASM 本地运行。


## 项目截图
2026-4-22更新活体检测截图
<img width="1888" height="906" alt="image" src="https://github.com/user-attachments/assets/c2046ee0-ff9c-4204-a601-96e1ea7cb2b5" />

2026-4-21初始化项目截图
<img width="1920" height="1080" alt="44d1561379593be78cf68502d59fa9fe" src="https://github.com/user-attachments/assets/aa6e3fb5-4457-41cc-a6ec-f99693663b1e" />
<img width="1920" height="1080" alt="6fae14f2d640c9f7cd590f31f8a65ae5" src="https://github.com/user-attachments/assets/3e7c830c-7cca-4ff0-8ee3-87cdfb671540" />

<img width="1920" height="1080" alt="8514087fd035ec657a47e1badc79b37b" src="https://github.com/user-attachments/assets/80a4c935-882f-4d13-9941-6b9331bf454f" />

<img width="1920" height="1080" alt="d643482bddb812c5c8082b284586e140" src="https://github.com/user-attachments/assets/4421b7d3-efad-4f9f-b716-c704a26a6f3a" />
<img width="1920" height="1080" alt="a85af96172db6f90839a8c0d911b40b3" src="https://github.com/user-attachments/assets/a52cae65-4bde-4b70-9cd6-8df0b06204e5" />
<img width="1920" height="1080" alt="9c3a6b717961e4d774a8b1d424e26171" src="https://github.com/user-attachments/assets/935377ad-7198-4ac5-9ef3-e9f2926ef98a" />


## 功能特性

- 实时摄像头检测：通过浏览器 `getUserMedia` 获取摄像头画面。
- 本地目标检测：使用 MediaPipe Object Detector + EfficientDet-Lite0 模型进行推理。
- 多目标识别：支持 COCO 常见物体类别，例如人、车辆、手机、电脑、刀具、剪刀等。
- 威胁等级配置：可为不同物体设置 `无 / 低 / 中 / 高 / 严重` 威胁等级。
- 告警提醒：检测到配置为威胁项的物体时弹出告警提醒。
- 告警截图：自动截取带时间、目标框、告警信息的画面并保存。
- 活体检测开关：可选开启基于人脸关键点的动作式活体检测。
- 截图管理：支持查看、预览、删除单张截图、删除全部截图。
- 历史记录：记录目标进入时间、离开时间、停留时长和最高置信度。
- 摄像头管理：可配置摄像头名称、位置、来源类型和启用状态。
- 响应式界面：桌面端为监控仪表盘布局，移动端为纵向内容流。

## 技术栈

| 分类 | 技术 |
| --- | --- |
| 前端框架 | Next.js 16 App Router |
| UI 框架 | React 19、Ant Design 6 |
| 开发语言 | TypeScript |
| 目标检测 | MediaPipe Tasks Vision |
| 检测模型 | EfficientDet-Lite0 `efficientdet_lite0_uint8.tflite` |
| 活体检测 | MediaPipe Face Landmarker `face_landmarker.task` |
| 摄像头能力 | Browser MediaDevices API / `getUserMedia` |
| 数据库 | MySQL 8+ |
| 数据库驱动 | mysql2 |
| 样式 | CSS Modules 思路的全局样式 + Ant Design Theme Token |
| 构建工具 | Next.js Turbopack |

## 项目架构

```mermaid
flowchart LR
  Camera[浏览器摄像头] --> Hook[useObjectDetector]
  Hook --> MediaPipe[MediaPipe Object Detector]
  MediaPipe --> UI[实时分析页面]
  UI --> Alert[告警提醒]
  UI --> Snapshot[Canvas 告警截图]
  Snapshot --> API[Next.js API Routes]
  UI --> History[进入/离开历史]
  History --> API
  API --> MySQL[(MySQL)]
  Admin[管理页面] --> API
```

核心流程：

1. 用户点击“开始分析”。
2. 浏览器请求摄像头权限并读取视频流。
3. `useObjectDetector` 按固定间隔调用 MediaPipe 模型推理。
4. 检测结果在视频上绘制目标框。
5. 命中威胁配置后触发告警提醒，并生成截图保存到 MySQL。
6. 目标进入和离开事件写入历史记录表。

## 目录结构

```text
.
├── app
│   ├── api                    # Next.js API Routes
│   │   ├── cameras             # 摄像头配置接口
│   │   ├── history             # 检测历史接口
│   │   ├── snapshots           # 告警截图接口
│   │   └── threat-configs      # 威胁配置接口
│   ├── cameras                 # 摄像头管理页面
│   ├── history                 # 历史记录页面
│   ├── snapshots               # 截图管理页面
│   ├── threats                 # 威胁管理页面
│   ├── globals.css             # 全局样式与响应式布局
│   ├── layout.tsx              # App 根布局
│   └── page.tsx                # 首页实时分析
├── components
│   ├── AppProviders.tsx        # Ant Design 主题与上下文
│   ├── AppShell.tsx            # 页面外壳与导航
│   └── CameraDetector.tsx      # 实时检测主组件
├── hooks
│   └── useObjectDetector.ts    # 摄像头读取与 MediaPipe 推理 Hook
├── lib
│   └── db.ts                   # MySQL 连接、建表、数据映射
├── scripts
│   └── prepare-mediapipe-assets.mjs
└── public
    ├── mediapipe/wasm          # 安装后生成，MediaPipe WASM 文件
    └── models                  # 安装后生成，检测模型文件
```

## 页面说明

| 路由 | 说明 |
| --- | --- |
| `/` | 实时视觉分析首页，展示摄像头画面、检测结果、模型信息、最近截图 |
| `/history` | 查看目标进入、离开和停留时长记录 |
| `/threats` | 配置物体威胁等级和告警文案 |
| `/snapshots` | 管理告警截图，支持预览、删除、全部删除 |
| `/cameras` | 管理摄像头名称、位置、来源类型和启用状态 |

## 数据库设计

项目启动 API 时会自动创建数据库和表。

默认数据库名：

```text
vision_analysis_system
```

主要数据表：

| 表名 | 用途 |
| --- | --- |
| `threat_configs` | 物体标签、显示名称、威胁等级、告警信息 |
| `threat_snapshots` | 告警截图、置信度、截图时间、检测对象 JSON |
| `detection_records` | 目标进入/离开历史、停留时长、最高置信度 |
| `cameras` | 摄像头名称、位置、来源类型、启用状态 |
| `system_events` | 系统事件预留表 |

默认会初始化一些威胁配置，例如：

- `person`：行人，中危
- `car`：车辆，低危
- `truck`：卡车，中危
- `knife`：刀具，严重
- `scissors`：剪刀，高危
- `cell phone`：手机，无威胁
- `laptop`：笔记本电脑，无威胁

## API 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/threat-configs` | 获取威胁配置 |
| `POST` | `/api/threat-configs` | 新增或更新威胁配置 |
| `PUT` | `/api/threat-configs/:id` | 修改威胁配置 |
| `DELETE` | `/api/threat-configs/:id` | 删除威胁配置 |
| `GET` | `/api/snapshots` | 获取告警截图 |
| `POST` | `/api/snapshots` | 保存告警截图 |
| `DELETE` | `/api/snapshots` | 删除全部截图 |
| `DELETE` | `/api/snapshots/:id` | 删除单张截图 |
| `GET` | `/api/history` | 获取历史记录 |
| `POST` | `/api/history` | 创建目标进入记录 |
| `PATCH` | `/api/history/:id` | 更新目标离开时间和停留时长 |
| `GET` | `/api/cameras` | 获取摄像头配置 |
| `POST` | `/api/cameras` | 新增摄像头配置 |
| `PUT` | `/api/cameras/:id` | 修改摄像头配置 |
| `DELETE` | `/api/cameras/:id` | 删除摄像头配置 |

## 环境要求

- Node.js 20+
- MySQL 8+
- 支持摄像头访问的现代浏览器
  - Chrome
  - Edge
  - Safari

摄像头权限要求：

- `localhost` 可以直接访问摄像头。
- 局域网 IP 访问时，部分浏览器要求 HTTPS 安全上下文，否则 `getUserMedia` 会被拦截。
- iOS Safari 建议使用 HTTPS，并确保页面中的视频元素带有 `playsInline`。

## 快速开始

### 1. 克隆项目

```bash
git clone <your-repo-url>
cd <your-project-name>
```

### 2. 安装依赖

```bash
npm install
```

安装完成后会自动执行：

```bash
npm run prepare:mediapipe
```

该脚本会完成两件事：

- 复制 MediaPipe WASM 文件到 `public/mediapipe/wasm`
- 下载 EfficientDet-Lite0 模型到 `public/models`

### 3. 配置数据库

项目默认使用：

```text
host: 127.0.0.1
port: 3306
user: root
password: 123456
database: vision_analysis_system
```

推荐在本地创建 `.env.local` 覆盖数据库配置：

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=123456
```

数据库 `vision_analysis_system` 和相关表会在接口首次访问时自动创建。

### 4. 启动开发服务

```bash
npm run dev
```

访问：

```text
http://localhost:3000
```

### 5. 局域网访问

```bash
npm run dev:lan
```

然后在同一局域网设备访问：

```text
http://你的电脑IP:3000
```

注意：如果手机浏览器拒绝摄像头权限，通常是因为局域网 HTTP 不属于安全上下文，需要改用 HTTPS。

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动本地开发服务 |
| `npm run dev:lan` | 允许局域网设备访问开发服务 |
| `npm run build` | 构建生产版本 |
| `npm run start` | 启动生产服务 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run prepare:mediapipe` | 准备 MediaPipe WASM 和模型文件 |

## 目标检测说明

当前使用 MediaPipe 官方 Object Detector 示例模型：

```text
efficientdet_lite0_uint8.tflite
```

如果在实时分析页面开启“活体”开关，系统会额外加载：

```text
face_landmarker.task
```

当前活体检测属于动作式检测：通过人脸关键点和表情系数识别眨眼、张嘴、转头等动作证据。它用于演示和轻量级场景，不等同于金融级红外/深度摄像头活体检测。

### 活体检测注意事项

- 活体检测使用的是 `MediaPipe Face Landmarker + face_landmarker.task`，属于在原有目标检测之外新增的独立检测链路，不是 EfficientDet-Lite0 模型自带能力。
- 页面中的“活体”开关默认关闭，只有手动打开后才会额外加载人脸关键点模型并进行眨眼、张嘴、转头等动作判断。
- 该方案只基于普通 RGB 摄像头画面，不需要红外摄像头、深度摄像头或额外硬件，但抗照片、屏幕翻拍、视频回放攻击的能力有限。
- `public/models/face_landmarker.task` 和 `public/models/efficientdet_lite0_uint8.tflite` 不提交到仓库，安装依赖后会通过 `npm run prepare:mediapipe` 自动下载。
- 局域网手机访问摄像头时，浏览器通常要求 HTTPS 安全上下文；如果摄像头无法打开，优先检查权限、HTTPS 和模型文件是否准备完成。

检测 Hook 位于：

```text
hooks/useObjectDetector.ts
```

关键参数：

```ts
maxResults: 20
runningMode: "VIDEO"
scoreThreshold: 0.45
```

检测节流：

```ts
const DETECTION_INTERVAL_MS = 700;
```

也就是说，项目不会每一帧都推理，而是约每 700ms 推理一次，用来降低浏览器主线程压力。

## 当前能力边界

- 当前摄像头检测主要基于浏览器本地摄像头。
- 摄像头管理页支持配置 `browser / rtsp / http` 类型，但实时页面当前实际使用的是浏览器摄像头流。
- 告警截图以 Base64 文本形式存入 MySQL，适合演示和轻量使用；生产环境建议改成对象存储或本地文件存储，并在数据库中保存 URL。
- MediaPipe EfficientDet-Lite0 适合轻量实时检测，但不是安防级高精度模型。
- 浏览器端推理性能受设备 CPU/GPU、浏览器和摄像头分辨率影响。

## 开源前建议

- 不要提交 `node_modules`、`.next`、本地日志和 `.env.local`。
- `public/mediapipe` 和 `public/models` 是安装后生成资源，已经建议通过脚本生成。
- 如果要公开仓库，可以把 `package.json` 中的 `"private": true` 改成 `"private": false` 或移除。
- 建议补充项目截图到 README，例如：

```md
![实时分析页面](docs/images/home.png)
![截图管理页面](docs/images/snapshots.png)
```

## 适合二开的方向

- 接入 HTTPS，优化局域网和移动端摄像头访问。
- 支持 RTSP/HTTP 视频流转码后接入浏览器播放。
- 将截图从 MySQL `LONGTEXT` 改为对象存储。
- 增加用户登录、角色权限和操作审计。
- 支持多摄像头实时切换和多路分析。
- 替换为自训练 TFLite 模型，识别业务专用物品。
- 增加 WebSocket，将告警实时推送到大屏或移动端。

## License

建议使用 MIT License。开源前可在仓库根目录添加 `LICENSE` 文件。
