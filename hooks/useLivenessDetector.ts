"use client";

import { RefObject, useCallback, useEffect, useRef, useState } from "react";

const LIVENESS_INTERVAL_MS = 220;
const BLINK_THRESHOLD = 0.45;
const MOUTH_OPEN_THRESHOLD = 0.35;
const HEAD_TURN_DELTA_THRESHOLD = 0.08;
const HEAD_TURN_ABSOLUTE_THRESHOLD = 0.16;

type NormalizedLandmark = {
  x: number;
  y: number;
  z?: number;
};

type BlendshapeCategory = {
  categoryName?: string;
  score?: number;
};

type FaceLandmarkerResult = {
  faceLandmarks?: NormalizedLandmark[][];
  faceBlendshapes?: Array<{
    categories?: BlendshapeCategory[];
  }>;
};

type MediaPipeFaceLandmarker = {
  detectForVideo: (videoFrame: HTMLVideoElement, timestampMs: number) => FaceLandmarkerResult;
  close: () => void;
};

export type LivenessStatus = "disabled" | "idle" | "loading" | "no-face" | "checking" | "passed" | "error";

export type LivenessEvidence = {
  blink: boolean;
  mouthOpen: boolean;
  headTurn: boolean;
};

export type LivenessBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type UseLivenessDetectorOptions = {
  enabled: boolean;
  isRunning: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
};

const EMPTY_EVIDENCE: LivenessEvidence = {
  blink: false,
  mouthOpen: false,
  headTurn: false
};

function getBlendshapeScore(categories: BlendshapeCategory[] | undefined, names: string[]) {
  return (
    categories?.find((category) => names.includes(category.categoryName ?? ""))?.score ??
    0
  );
}

function getFaceBox(landmarks: NormalizedLandmark[]): LivenessBox {
  const xs = landmarks.map((landmark) => landmark.x);
  const ys = landmarks.map((landmark) => landmark.y);
  const minX = Math.max(0, Math.min(...xs));
  const minY = Math.max(0, Math.min(...ys));
  const maxX = Math.min(1, Math.max(...xs));
  const maxY = Math.min(1, Math.max(...ys));

  return {
    x: minX * 100,
    y: minY * 100,
    width: Math.max(0, (maxX - minX) * 100),
    height: Math.max(0, (maxY - minY) * 100)
  };
}

function getNoseOffsetRatio(landmarks: NormalizedLandmark[]) {
  const faceBox = getFaceBox(landmarks);
  const nose = landmarks[1] ?? landmarks[4] ?? landmarks[0];

  if (!nose || faceBox.width <= 0) {
    return 0;
  }

  const faceCenterX = faceBox.x + faceBox.width / 2;
  return (nose.x * 100 - faceCenterX) / faceBox.width;
}

function getCompletedCount(evidence: LivenessEvidence) {
  return Number(evidence.blink) + Number(evidence.mouthOpen) + Number(evidence.headTurn);
}

function getStatusMessage(status: LivenessStatus, evidence: LivenessEvidence) {
  if (status === "disabled") {
    return "未开启";
  }

  if (status === "idle") {
    return "等待开始分析";
  }

  if (status === "loading") {
    return "活体模型加载中";
  }

  if (status === "no-face") {
    return "未检测到人脸";
  }

  if (status === "passed") {
    return "活体通过";
  }

  if (status === "error") {
    return "活体检测异常";
  }

  const pendingActions = [
    evidence.blink ? null : "眨眼",
    evidence.mouthOpen ? null : "张嘴",
    evidence.headTurn ? null : "转头"
  ].filter(Boolean);

  return pendingActions.length ? `请${pendingActions.slice(0, 2).join("或")}` : "检测中";
}

export function useLivenessDetector({ enabled, isRunning, videoRef }: UseLivenessDetectorOptions) {
  const landmarkerRef = useRef<MediaPipeFaceLandmarker | null>(null);
  const intervalRef = useRef<number | null>(null);
  const evidenceRef = useRef<LivenessEvidence>({ ...EMPTY_EVIDENCE });
  const neutralNoseOffsetRef = useRef<number | null>(null);

  const [status, setStatus] = useState<LivenessStatus>("disabled");
  const [message, setMessage] = useState("未开启");
  const [evidence, setEvidence] = useState<LivenessEvidence>({ ...EMPTY_EVIDENCE });
  const [faceBox, setFaceBox] = useState<LivenessBox | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback((nextStatus: LivenessStatus) => {
    evidenceRef.current = { ...EMPTY_EVIDENCE };
    neutralNoseOffsetRef.current = null;
    setEvidence({ ...EMPTY_EVIDENCE });
    setFaceBox(null);
    setError(null);
    setStatus(nextStatus);
    setMessage(getStatusMessage(nextStatus, EMPTY_EVIDENCE));
  }, []);

  const createFaceLandmarker = useCallback(async () => {
    if (landmarkerRef.current) {
      return landmarkerRef.current;
    }

    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const landmarker = (await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: "/models/face_landmarker.task"
      },
      minFaceDetectionConfidence: 0.5,
      minFacePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
      numFaces: 1,
      outputFaceBlendshapes: true,
      runningMode: "VIDEO"
    })) as MediaPipeFaceLandmarker;

    landmarkerRef.current = landmarker;
    return landmarker;
  }, []);

  const detectLivenessOnce = useCallback(() => {
    const video = videoRef.current;
    const landmarker = landmarkerRef.current;

    if (!enabled || !isRunning || !video || !landmarker) {
      return;
    }

    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) {
      return;
    }

    const result = landmarker.detectForVideo(video, performance.now());
    const landmarks = result.faceLandmarks?.[0];

    if (!landmarks?.length) {
      setFaceBox(null);
      setStatus("no-face");
      setMessage(getStatusMessage("no-face", evidenceRef.current));
      return;
    }

    const categories = result.faceBlendshapes?.[0]?.categories;
    const blinkScore = Math.max(
      getBlendshapeScore(categories, ["eyeBlinkLeft"]),
      getBlendshapeScore(categories, ["eyeBlinkRight"])
    );
    const mouthScore = Math.max(
      getBlendshapeScore(categories, ["jawOpen"]),
      getBlendshapeScore(categories, ["mouthOpen"])
    );
    const noseOffset = getNoseOffsetRatio(landmarks);

    if (neutralNoseOffsetRef.current === null) {
      neutralNoseOffsetRef.current = noseOffset;
    }

    const evidenceNext: LivenessEvidence = {
      blink: evidenceRef.current.blink || blinkScore >= BLINK_THRESHOLD,
      mouthOpen: evidenceRef.current.mouthOpen || mouthScore >= MOUTH_OPEN_THRESHOLD,
      headTurn:
        evidenceRef.current.headTurn ||
        Math.abs(noseOffset - neutralNoseOffsetRef.current) >= HEAD_TURN_DELTA_THRESHOLD ||
        Math.abs(noseOffset) >= HEAD_TURN_ABSOLUTE_THRESHOLD
    };
    const passed = evidenceNext.blink && (evidenceNext.mouthOpen || evidenceNext.headTurn);
    const nextStatus: LivenessStatus = passed ? "passed" : "checking";

    evidenceRef.current = evidenceNext;
    setEvidence(evidenceNext);
    setFaceBox(getFaceBox(landmarks));
    setStatus(nextStatus);
    setMessage(getStatusMessage(nextStatus, evidenceNext));
  }, [enabled, isRunning, videoRef]);

  useEffect(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (!enabled) {
      reset("disabled");
      return;
    }

    if (!isRunning) {
      reset("idle");
      return;
    }

    let cancelled = false;
    setStatus("loading");
    setMessage(getStatusMessage("loading", evidenceRef.current));

    createFaceLandmarker()
      .then(() => {
        if (cancelled) {
          return;
        }

        detectLivenessOnce();
        intervalRef.current = window.setInterval(detectLivenessOnce, LIVENESS_INTERVAL_MS);
      })
      .catch((createError) => {
        if (cancelled) {
          return;
        }

        const nextError = createError instanceof Error ? createError.message : "加载活体检测模型失败";
        setError(nextError);
        setStatus("error");
        setMessage(nextError);
      });

    return () => {
      cancelled = true;

      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [createFaceLandmarker, detectLivenessOnce, enabled, isRunning, reset]);

  useEffect(() => {
    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }

      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  return {
    enabled,
    error,
    evidence,
    faceBox,
    message,
    progress: getCompletedCount(evidence),
    status
  };
}
