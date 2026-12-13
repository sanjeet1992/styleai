/**
 * Real-time body tracking for the AR camera try-on.
 * MediaPipe Pose Landmarker (lite) runs fully on-device — live video never leaves the phone.
 * Assets are self-hosted: /mediapipe/wasm/* and /models/pose_landmarker_lite.task (see scripts/setup-ar-assets.mjs).
 */
export interface Point {
  x: number; // 0..1 of video width
  y: number; // 0..1 of video height
  v: number; // visibility 0..1
}

export interface Pose {
  leftShoulder: Point;
  rightShoulder: Point;
  leftHip: Point;
  rightHip: Point;
  leftKnee: Point;
  rightKnee: Point;
  leftAnkle: Point;
  rightAnkle: Point;
}

export interface BodyTracker {
  readonly name: string;
  load(): Promise<void>;
  detect(video: HTMLVideoElement, timestampMs: number): Pose | null;
  stop(): void;
}

// MediaPipe pose landmark indices
const IDX = { leftShoulder: 11, rightShoulder: 12, leftHip: 23, rightHip: 24, leftKnee: 25, rightKnee: 26, leftAnkle: 27, rightAnkle: 28 } as const;

type Landmarker = { detectForVideo(v: HTMLVideoElement, t: number): { landmarks: { x: number; y: number; visibility?: number }[][] }; close(): void };

export class MediaPipeBodyTracker implements BodyTracker {
  readonly name = "mediapipe-pose-lite";
  private landmarker: Landmarker | null = null;
  private smoothed: Pose | null = null;

  async load(): Promise<void> {
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const opts = (delegate: "GPU" | "CPU") => ({
      baseOptions: { modelAssetPath: "/models/pose_landmarker_lite.task", delegate },
      runningMode: "VIDEO" as const,
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    try {
      this.landmarker = (await PoseLandmarker.createFromOptions(fileset, opts("GPU"))) as unknown as Landmarker;
    } catch {
      this.landmarker = (await PoseLandmarker.createFromOptions(fileset, opts("CPU"))) as unknown as Landmarker;
    }
  }

  detect(video: HTMLVideoElement, timestampMs: number): Pose | null {
    if (!this.landmarker || video.readyState < 2) return null;
    const lm = this.landmarker.detectForVideo(video, timestampMs).landmarks[0];
    if (!lm) {
      this.smoothed = null;
      return null;
    }
    const raw = Object.fromEntries(Object.entries(IDX).map(([k, i]) => [k, { x: lm[i]!.x, y: lm[i]!.y, v: lm[i]!.visibility ?? 1 }])) as unknown as Pose;
    this.smoothed = smooth(this.smoothed, raw, 0.45);
    return this.smoothed;
  }

  stop(): void {
    this.landmarker?.close();
    this.landmarker = null;
    this.smoothed = null;
  }
}

/** Exponential smoothing to stop the garment jittering frame to frame. */
export function smooth(prev: Pose | null, next: Pose, alpha: number): Pose {
  if (!prev) return next;
  const out = {} as Pose;
  for (const k of Object.keys(next) as (keyof Pose)[]) {
    out[k] = { x: prev[k].x + (next[k].x - prev[k].x) * alpha, y: prev[k].y + (next[k].y - prev[k].y) * alpha, v: next[k].v };
  }
  return out;
}

/** Garment anchor points in the 400×500 SVG coordinate system used by our cut-outs. */
interface Anchor {
  by: "shoulders" | "hips";
  /** SVG y of the anchor line, and SVG width that the body span should cover. */
  y: number;
  width: number;
  /** body span → garment width multiplier */
  widthFactor: number;
  /** SVG y of the hem, and which body landmark the hem should reach (stretches vertically). */
  hemY: number;
  hemTo: "hips" | "knees" | "ankles";
  lift: number; // move the anchor up by this fraction of the body span (neckline / waistband)
}

const ANCHORS: Record<string, Anchor> = {
  "t-shirts": { by: "shoulders", y: 90, width: 120, widthFactor: 1.12, hemY: 400, hemTo: "hips", lift: 0.12 },
  sportswear: { by: "shoulders", y: 90, width: 120, widthFactor: 1.1, hemY: 400, hemTo: "hips", lift: 0.12 },
  "casual-wear": { by: "shoulders", y: 90, width: 120, widthFactor: 1.12, hemY: 400, hemTo: "hips", lift: 0.12 },
  tops: { by: "shoulders", y: 90, width: 120, widthFactor: 1.05, hemY: 400, hemTo: "hips", lift: 0.12 },
  shirts: { by: "shoulders", y: 85, width: 100, widthFactor: 1.08, hemY: 410, hemTo: "hips", lift: 0.12 },
  hoodies: { by: "shoulders", y: 95, width: 100, widthFactor: 1.18, hemY: 410, hemTo: "hips", lift: 0.18 },
  jackets: { by: "shoulders", y: 85, width: 110, widthFactor: 1.18, hemY: 420, hemTo: "hips", lift: 0.12 },
  "formal-wear": { by: "shoulders", y: 85, width: 110, widthFactor: 1.15, hemY: 420, hemTo: "hips", lift: 0.12 },
  "ethnic-wear": { by: "shoulders", y: 80, width: 100, widthFactor: 1.08, hemY: 430, hemTo: "knees", lift: 0.12 },
  dresses: { by: "shoulders", y: 70, width: 70, widthFactor: 0.78, hemY: 420, hemTo: "knees", lift: 0.05 },
  jeans: { by: "hips", y: 80, width: 130, widthFactor: 1.45, hemY: 420, hemTo: "ankles", lift: 0.25 },
  trousers: { by: "hips", y: 80, width: 130, widthFactor: 1.45, hemY: 420, hemTo: "ankles", lift: 0.25 },
  skirts: { by: "hips", y: 110, width: 100, widthFactor: 1.5, hemY: 380, hemTo: "knees", lift: 0.25 },
};

export function supportsAr(category: string): boolean {
  return category in ANCHORS;
}

/** Whether the parts of the body this garment needs are in frame. */
export function poseReady(pose: Pose | null, category: string): boolean {
  const a = ANCHORS[category];
  if (!pose || !a) return false;
  const need = a.by === "shoulders" ? [pose.leftShoulder, pose.rightShoulder, pose.leftHip, pose.rightHip] : [pose.leftHip, pose.rightHip];
  return need.every((p) => p.v > 0.5 && p.x > -0.05 && p.x < 1.05 && p.y > -0.05 && p.y < 1.05);
}

/** Draw the garment on a canvas the same pixel size as the video frame. */
export function drawGarment(g: CanvasRenderingContext2D, garment: HTMLImageElement, pose: Pose, category: string, w: number, h: number): void {
  const a = ANCHORS[category];
  if (!a) return;
  const px = (p: Point) => ({ x: p.x * w, y: p.y * h });
  const [L, R] = a.by === "shoulders" ? [px(pose.leftShoulder), px(pose.rightShoulder)] : [px(pose.leftHip), px(pose.rightHip)];
  const span = Math.hypot(L.x - R.x, L.y - R.y);
  if (span < 10) return;
  const angle = Math.atan2(L.y - R.y, L.x - R.x); // subject's left is image-right on an unmirrored frame
  const mid = { x: (L.x + R.x) / 2, y: (L.y + R.y) / 2 - span * a.lift };

  const sx = (span * a.widthFactor) / a.width;
  const midOf = (p: Point, q: Point) => ({ y: ((p.y + q.y) / 2) * h, v: Math.min(p.v, q.v) });
  const hem = a.hemTo === "hips" ? midOf(pose.leftHip, pose.rightHip) : a.hemTo === "knees" ? midOf(pose.leftKnee, pose.rightKnee) : midOf(pose.leftAnkle, pose.rightAnkle);
  let sy = sx;
  if (hem.v > 0.5 && hem.y > mid.y) {
    const target = (hem.y - mid.y) / Math.max(Math.cos(angle), 0.6);
    sy = Math.min(Math.max(target / (a.hemY - a.y), sx * 0.35), sx * 2.5);
  }
  g.save();
  g.translate(mid.x, mid.y);
  g.rotate(angle);
  g.scale(sx, sy);
  g.drawImage(garment, -200, -a.y, 400, 500);
  g.restore();
}
