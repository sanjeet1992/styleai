#!/usr/bin/env node
// postinstall: self-host MediaPipe WASM + pose model under /public so the AR camera needs no third-party CDN.
import { cpSync, existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";

const WASM_SRC = "node_modules/@mediapipe/tasks-vision/wasm";
const MODEL = "public/models/pose_landmarker_lite.task";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task";

try {
  if (existsSync(WASM_SRC)) {
    mkdirSync("public/mediapipe/wasm", { recursive: true });
    cpSync(WASM_SRC, "public/mediapipe/wasm", { recursive: true });
    console.log("[ar] copied MediaPipe wasm → public/mediapipe/wasm");
  } else console.log("[ar] @mediapipe/tasks-vision not installed yet — skipping wasm copy");
  if (!existsSync(MODEL) || statSync(MODEL).size < 1_000_000) {
    mkdirSync("public/models", { recursive: true });
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`model download HTTP ${res.status}`);
    writeFileSync(MODEL, Buffer.from(await res.arrayBuffer()));
    console.log(`[ar] downloaded pose model (${statSync(MODEL).size} bytes)`);
  }
} catch (e) {
  // Never fail installs; the camera page falls back to the placement guide if assets are missing.
  console.warn("[ar] asset setup skipped:", e instanceof Error ? e.message : e);
}
