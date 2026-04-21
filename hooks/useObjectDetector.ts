"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const DETECTION_INTERVAL_MS = 700;

type MediaPipeCategory = {
  categoryName?: string;
  displayName?: string;
  score?: number;
};

type MediaPipeBoundingBox = {
  originX?: number;
  originY?: number;
  width?: number;
  height?: number;
};

type MediaPipeDetection = {
  categories?: MediaPipeCategory[];
  boundingBox?: MediaPipeBoundingBox;
};

type MediaPipeDetectionResult = {
  detections?: MediaPipeDetection[];
};

type MediaPipeObjectDetector = {
  detectForVideo: (
    videoFrame: HTMLVideoElement,
    timestampMs: number
  ) => MediaPipeDetectionResult;
  close: () => void;
};

export type DetectedObject = {
  id: string;
  label: string;
  displayName: string;
  score: number;
  box?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
};

const LABEL_ZH_CN: Record<string, string> = {
  person: "人",
  bicycle: "自行车",
  car: "汽车",
  motorcycle: "摩托车",
  airplane: "飞机",
  bus: "公交车",
  train: "火车",
  truck: "卡车",
  boat: "船",
  "traffic light": "交通灯",
  "fire hydrant": "消防栓",
  "stop sign": "停止标志",
  "parking meter": "停车计时器",
  bench: "长椅",
  bird: "鸟",
  cat: "猫",
  dog: "狗",
  horse: "马",
  sheep: "羊",
  cow: "牛",
  elephant: "大象",
  bear: "熊",
  zebra: "斑马",
  giraffe: "长颈鹿",
  backpack: "背包",
  umbrella: "雨伞",
  handbag: "手提包",
  tie: "领带",
  suitcase: "行李箱",
  frisbee: "飞盘",
  skis: "滑雪板",
  snowboard: "单板滑雪板",
  "sports ball": "球",
  kite: "风筝",
  "baseball bat": "棒球棒",
  "baseball glove": "棒球手套",
  skateboard: "滑板",
  surfboard: "冲浪板",
  "tennis racket": "网球拍",
  bottle: "瓶子",
  "wine glass": "酒杯",
  cup: "杯子",
  fork: "叉子",
  knife: "刀",
  spoon: "勺子",
  bowl: "碗",
  banana: "香蕉",
  apple: "苹果",
  sandwich: "三明治",
  orange: "橙子",
  broccoli: "西兰花",
  carrot: "胡萝卜",
  "hot dog": "热狗",
  pizza: "披萨",
  donut: "甜甜圈",
  cake: "蛋糕",
  chair: "椅子",
  couch: "沙发",
  "potted plant": "盆栽",
  bed: "床",
  "dining table": "餐桌",
  toilet: "马桶",
  tv: "电视",
  laptop: "笔记本电脑",
  mouse: "鼠标",
  remote: "遥控器",
  keyboard: "键盘",
  "cell phone": "手机",
  microwave: "微波炉",
  oven: "烤箱",
  toaster: "烤面包机",
  sink: "水槽",
  refrigerator: "冰箱",
  book: "书",
  clock: "时钟",
  vase: "花瓶",
  scissors: "剪刀",
  "teddy bear": "泰迪熊",
  "hair drier": "吹风机",
  toothbrush: "牙刷"
};

function normalizeLabel(label?: string) {
  return label?.trim().toLowerCase() ?? "";
}

function toDisplayName(label: string) {
  return LABEL_ZH_CN[label] ?? label;
}

function getCameraErrorMessage(error: unknown) {
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "浏览器拒绝了摄像头权限，请在地址栏或浏览器设置中允许摄像头访问。";
  }

  if (error instanceof DOMException && error.name === "NotFoundError") {
    return "没有找到可用摄像头，请确认设备已连接并且没有被其他应用占用。";
  }

  if (error instanceof DOMException && error.name === "NotReadableError") {
    return "摄像头暂时无法读取，可能正在被其他应用占用。";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "启动摄像头失败，请检查浏览器权限和设备状态。";
}

function waitForVideoMetadata(video: HTMLVideoElement) {
  // 等到浏览器拿到真实视频尺寸后，再把画面交给模型推理。
  if (video.readyState >= HTMLMediaElement.HAVE_METADATA && video.videoWidth > 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error("等待摄像头画面超时，请重试。"));
    }, 10000);

    const handleLoadedMetadata = () => {
      cleanup();
      resolve();
    };

    const handleError = () => {
      cleanup();
      reject(new Error("摄像头视频加载失败，请重试。"));
    };

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("error", handleError);
    };

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("error", handleError);
  });
}

function readDetectedObjects(
  result: MediaPipeDetectionResult,
  videoWidth: number,
  videoHeight: number
): DetectedObject[] {
  const detections = result.detections ?? [];

  return detections
    .map((detection, index): DetectedObject | null => {
      const category = detection.categories?.[0];
      const label = normalizeLabel(category?.categoryName ?? category?.displayName);
      const box = detection.boundingBox;

      if (!label) {
        return null;
      }

      return {
        id: `${label}-${index}`,
        label,
        displayName: toDisplayName(label),
        score: category?.score ?? 0,
        box:
          box &&
          box.originX !== undefined &&
          box.originY !== undefined &&
          box.width !== undefined &&
          box.height !== undefined
            ? {
                x: (box.originX / videoWidth) * 100,
                y: (box.originY / videoHeight) * 100,
                width: (box.width / videoWidth) * 100,
                height: (box.height / videoHeight) * 100
              }
            : undefined
      };
    })
    .filter((item): item is DetectedObject => item !== null)
    .sort((a, b) => b.score - a.score);
}

export function useObjectDetector() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const detectorRef = useRef<MediaPipeObjectDetector | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<number | null>(null);
  const runIdRef = useRef(0);

  const [isRunning, setIsRunning] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [objects, setObjects] = useState<DetectedObject[]>([]);
  const [error, setError] = useState<string | null>(null);

  const stopDetection = useCallback(() => {
    runIdRef.current += 1;

    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setObjects([]);
    setIsRunning(false);
    setIsLoading(false);
  }, []);

  const createObjectDetector = useCallback(async () => {
    if (detectorRef.current) {
      return detectorRef.current;
    }

    // 动态导入让 MediaPipe 只在浏览器端加载，避免服务端渲染阶段访问浏览器 API。
    const { FilesetResolver, ObjectDetector } = await import("@mediapipe/tasks-vision");

    const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const detector = (await ObjectDetector.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: "/models/efficientdet_lite0_uint8.tflite"
      },
      maxResults: 20,
      runningMode: "VIDEO",
      scoreThreshold: 0.45
    })) as MediaPipeObjectDetector;

    detectorRef.current = detector;
    return detector;
  }, []);

  const detectOnce = useCallback(() => {
    const video = videoRef.current;
    const detector = detectorRef.current;

    if (!video || !detector) {
      return;
    }

    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) {
      return;
    }

    // 这里按固定间隔调用，不跟随每一帧，避免浏览器主线程压力过大。
    const result = detector.detectForVideo(video, performance.now());
    setObjects(readDetectedObjects(result, video.videoWidth, video.videoHeight));
  }, []);

  const startDetection = useCallback(async () => {
    if (isRunning || isLoading) {
      return;
    }

    const video = videoRef.current;

    if (!video) {
      setError("视频组件还没有准备好，请稍后再试。");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("当前浏览器不支持摄像头访问，请使用新版 Chrome、Edge 或 Safari。");
      return;
    }

    setError(null);
    setObjects([]);
    setIsLoading(true);

    const currentRunId = runIdRef.current + 1;
    runIdRef.current = currentRunId;
    const isCurrentRun = () => runIdRef.current === currentRunId;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: "environment",
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });

      if (!isCurrentRun()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;

      await waitForVideoMetadata(video);
      await video.play();
      await createObjectDetector();

      if (!isCurrentRun()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      setIsRunning(true);
      setIsLoading(false);

      detectOnce();
      intervalRef.current = window.setInterval(detectOnce, DETECTION_INTERVAL_MS);
    } catch (startError) {
      if (!isCurrentRun()) {
        return;
      }

      stopDetection();
      setError(getCameraErrorMessage(startError));
    }
  }, [createObjectDetector, detectOnce, isLoading, isRunning, stopDetection]);

  useEffect(() => {
    return () => {
      stopDetection();
      detectorRef.current?.close();
      detectorRef.current = null;
    };
  }, [stopDetection]);

  return {
    videoRef,
    isRunning,
    isLoading,
    objects,
    error,
    startDetection,
    stopDetection
  };
}
