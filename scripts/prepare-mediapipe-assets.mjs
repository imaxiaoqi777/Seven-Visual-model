import { createRequire } from "node:module";
import { mkdir, cp, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const require = createRequire(import.meta.url);

const projectRoot = process.cwd();
const publicDir = path.join(projectRoot, "public");
const wasmTargetDir = path.join(publicDir, "mediapipe", "wasm");
const modelTargetDir = path.join(publicDir, "models");
const modelAssets = [
  {
    fileName: "efficientdet_lite0_uint8.tflite",
    label: "MediaPipe EfficientDet-Lite0 model",
    url: "https://storage.googleapis.com/mediapipe-tasks/object_detector/efficientdet_lite0_uint8.tflite"
  },
  {
    fileName: "face_landmarker.task",
    label: "MediaPipe Face Landmarker model",
    url: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task"
  }
];

async function existsWithContent(filePath) {
  try {
    const fileStat = await stat(filePath);
    return fileStat.isFile() && fileStat.size > 0;
  } catch {
    return false;
  }
}

async function copyWasmFiles() {
  const packageEntryPath = require.resolve("@mediapipe/tasks-vision");
  const packageRoot = path.dirname(packageEntryPath);
  const wasmSourceDir = path.join(packageRoot, "wasm");

  await mkdir(wasmTargetDir, { recursive: true });
  await cp(wasmSourceDir, wasmTargetDir, {
    recursive: true,
    force: true
  });

  console.log(`MediaPipe wasm assets copied to ${path.relative(projectRoot, wasmTargetDir)}`);
}

async function downloadModel({ fileName, label, url }) {
  await mkdir(modelTargetDir, { recursive: true });
  const modelTargetPath = path.join(modelTargetDir, fileName);

  if (await existsWithContent(modelTargetPath)) {
    console.log(`${label} already exists at ${path.relative(projectRoot, modelTargetPath)}`);
    return;
  }

  console.log(`Downloading ${label}...`);
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to download model: ${response.status} ${response.statusText}`);
  }

  const modelBuffer = Buffer.from(await response.arrayBuffer());
  await writeFile(modelTargetPath, modelBuffer);
  console.log(`${label} saved to ${path.relative(projectRoot, modelTargetPath)}`);
}

await copyWasmFiles();
for (const modelAsset of modelAssets) {
  await downloadModel(modelAsset);
}
