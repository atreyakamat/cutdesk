import { describe, expect, it } from "vitest";
import { placeOutline } from "./imageOutline";
import { backgroundMask } from "./mask";
import { traceImage, type TraceResult } from "./trace";

/** A square of `art` colour in the middle of a solid `bg` square. */
function picture(bg: number[], art: number[], size = 40) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const inside = x >= 10 && x < 30 && y >= 10 && y < 30;
      data.set([...(inside ? art : bg), 255], (y * size + x) * 4);
    }
  return { width: size, height: size, data };
}

const opts = { mode: "outline", source: "auto", threshold: 128, invert: false, offsetMm: 0, fillHoles: true, smoothing: 0, widthMm: 40 } as const;

describe("backgroundMask", () => {
  it.each([
    ["white", [255, 255, 255], [240, 200, 40]],
    ["dark", [18, 22, 18], [218, 119, 86]],
  ])("cuts the artwork out of a %s backdrop", (_, bg, art) => {
    const mask = backgroundMask(picture(bg, art))!;
    expect(mask.reduce((n, v) => n + v, 0)).toBe(400);
    const r = traceImage(picture(bg, art), opts);
    expect(r.pathWidth).toBeGreaterThan(17);
    expect(r.pathWidth).toBeLessThan(23);
  });

  it("gives up when the edges aren't one colour", () => {
    const img = picture([255, 255, 255], [0, 0, 0]);
    for (let x = 0; x < 40; x++) for (let y = 0; y < 40; y++) img.data[(y * 40 + x) * 4] = (x * 37 + y * 91) % 256;
    expect(backgroundMask(img)).toBeNull();
  });
});

describe("placeOutline", () => {
  const trace = { d: "M0 0", originX: 2, originY: 3, pad: 6, mmPerPx: 0.5 } as TraceResult;
  const art = { x: 100, y: 50, rotation: 0, scaleX: 1, scaleY: 1 };

  it("offsets the outline from the artwork's corner", () => {
    expect(placeOutline(art, trace)).toMatchObject({ x: 98, y: 48.5, scaleX: 0.5, scaleY: 0.5 });
  });

  it("follows rotation and flips", () => {
    const turned = placeOutline({ ...art, rotation: 90 }, trace);
    expect(turned.x).toBeCloseTo(101.5);
    expect(turned.y).toBeCloseTo(48);
    expect(placeOutline({ ...art, scaleX: -1 }, trace)).toMatchObject({ x: 102, scaleX: -0.5 });
  });
});
