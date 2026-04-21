import { createRequire } from "node:module";
import { mkdir, cp, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const require = createRequire(import.meta.url);

const projectRoot = process.cwd();
const publicDir = path.join(projectRoot, "public");
const wasmTargetDir = path.join(publicDir, "mediapipe", "wasm");
const modelTargetDir = path.join(publicDir, "models");
const modelFileName = "efficientdet_lite0_uint8.tflite";
const modelTargetPath = path.join(modelTargetDir, modelFileName);

const modelUrl =
  "https://storage.googleapis.com/mediapipe-tasks/object_detector/efficientdet_lite0_uint8.tflite";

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

async function downloadModel() {
  await mkdir(modelTargetDir, { recursive: true });

  if (await existsWithContent(modelTargetPath)) {
    console.log(`MediaPipe model already exists at ${path.relative(projectRoot, modelTargetPath)}`);
    return;
  }

  console.log("Downloading MediaPipe EfficientDet-Lite0 model...");
  const response = await fetch(modelUrl);

  if (!response.ok) {
    throw new Error(`Failed to download model: ${response.status} ${response.statusText}`);
  }

  const modelBuffer = Buffer.from(await response.arrayBuffer());
  await writeFile(modelTargetPath, modelBuffer);
  console.log(`MediaPipe model saved to ${path.relative(projectRoot, modelTargetPath)}`);
}

await copyWasmFiles();
await downloadModel();
