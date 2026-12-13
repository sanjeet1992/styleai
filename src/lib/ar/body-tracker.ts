/**
 * Extension point for real-time AR try-on.
 * Today: NoopBodyTracker (no pose data → the camera page shows an honest placement guide).
 * Later: implement with an on-device pose model (e.g. MediaPipe Pose Landmarker / TF.js MoveNet)
 * or a vendor AR SDK, and feed landmarks into a garment-warping renderer (WebGL).
 * Keep inference on-device so live video never leaves the user's phone.
 */
export interface PoseLandmark {
  name: "left_shoulder" | "right_shoulder" | "left_hip" | "right_hip" | "nose";
  x: number; // 0..1 of video width
  y: number; // 0..1 of video height
  score: number;
}

export interface BodyTracker {
  readonly name: string;
  readonly available: boolean;
  start(video: HTMLVideoElement, onPose: (landmarks: PoseLandmark[]) => void): Promise<void>;
  stop(): void;
}

export class NoopBodyTracker implements BodyTracker {
  readonly name = "none";
  readonly available = false;
  async start(): Promise<void> {}
  stop(): void {}
}

export function createBodyTracker(): BodyTracker {
  return new NoopBodyTracker();
}
