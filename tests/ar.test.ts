import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { drawGarment, poseReady, smooth, supportsAr, type Pose } from "../src/lib/ar/body-tracker";

const P = (x: number, y: number, v = 0.95) => ({ x, y, v });
const standing: Pose = {
  leftShoulder: P(0.6, 0.3), rightShoulder: P(0.4, 0.3),
  leftHip: P(0.57, 0.55), rightHip: P(0.43, 0.55),
  leftKnee: P(0.56, 0.75), rightKnee: P(0.44, 0.75),
  leftAnkle: P(0.56, 0.95), rightAnkle: P(0.44, 0.95),
};

function recorder() {
  const calls: { op: string; args: number[] }[] = [];
  const g = new Proxy({}, { get: (_t, op: string) => (...args: number[]) => void calls.push({ op, args }) }) as unknown as CanvasRenderingContext2D;
  return { g, calls };
}

describe("live AR placement", () => {
  it("knows which categories it can fit", () => {
    assert.ok(supportsAr("t-shirts") && supportsAr("jeans") && supportsAr("dresses"));
    assert.ok(!supportsAr("shoes") && !supportsAr("accessories"));
  });

  it("needs shoulders+hips for tops and only hips for bottoms", () => {
    const noShoulders = { ...standing, leftShoulder: P(0.6, 0.3, 0.1) };
    assert.equal(poseReady(standing, "t-shirts"), true);
    assert.equal(poseReady(noShoulders, "t-shirts"), false);
    assert.equal(poseReady(noShoulders, "jeans"), true);
    assert.equal(poseReady(null, "jeans"), false);
  });

  it("anchors a top at the shoulders, scaled to shoulder width and stretched to the hips", () => {
    const { g, calls } = recorder();
    drawGarment(g, {} as HTMLImageElement, standing, "t-shirts", 1000, 1000);
    const t = calls.find((c) => c.op === "translate")!.args;
    const s = calls.find((c) => c.op === "scale")!.args;
    const r = calls.find((c) => c.op === "rotate")!.args;
    assert.ok(Math.abs(t[0]! - 500) < 1, "centred between shoulders");
    assert.ok(t[1]! < 300, "lifted above the shoulder line to the neckline");
    assert.ok(Math.abs(s[0]! - (200 * 1.12) / 120) < 0.01, "width follows shoulder span");
    const hemY = t[1]! + (400 - 90) * s[1]!;
    assert.ok(Math.abs(hemY - 550) < 5, `hem lands on the hips (got ${hemY})`);
    assert.ok(Math.abs(r[0]!) < 0.01, "level shoulders → no rotation");
  });

  it("tilts with the shoulders and follows a moving body smoothly", () => {
    const tilted = { ...standing, leftShoulder: P(0.6, 0.34) };
    const { g, calls } = recorder();
    drawGarment(g, {} as HTMLImageElement, tilted, "shirts", 1000, 1000);
    assert.ok(calls.find((c) => c.op === "rotate")!.args[0]! > 0.1);
    const moved = { ...standing, leftShoulder: P(0.7, 0.3) };
    const s = smooth(standing, moved, 0.5);
    assert.ok(Math.abs(s.leftShoulder.x - 0.65) < 1e-9);
  });

  it("stretches trousers from waist to ankles", () => {
    const { g, calls } = recorder();
    drawGarment(g, {} as HTMLImageElement, standing, "jeans", 1000, 1000);
    const t = calls.find((c) => c.op === "translate")!.args;
    const [, sy] = calls.find((c) => c.op === "scale")!.args;
    const hemY = t[1]! + (420 - 80) * sy!;
    assert.ok(Math.abs(hemY - 950) < 5, `hem lands on the ankles (got ${hemY})`);
    assert.ok(t[1]! < 550, "waistband sits above the hip joints");
  });
});
