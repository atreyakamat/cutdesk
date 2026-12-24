import type { DesignObject, Transform } from "../doc/types";
import { backgroundMask, hasTransparency } from "./mask";
import { traceImage, type TraceResult } from "./trace";

const WORK_PX = 640;

export interface ImageOutline extends Transform {
  d: string;
  /** The artwork with its solid backdrop made transparent, if it had one. */
  artSrc?: string;
}

/** Largest side kept when rewriting artwork, in pixels. */
const ART_PX = 2000;

/** A PNG copy of `img` without its solid backdrop, or undefined if it has none. */
function withoutBackdrop(img: HTMLImageElement): string | undefined {
  const k = Math.min(1, ART_PX / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return undefined;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  if (hasTransparency(pixels)) return undefined;
  const mask = backgroundMask(pixels);
  if (!mask) return undefined;
  for (let p = 0; p < mask.length; p++) if (!mask[p]) pixels.data[p * 4 + 3] = 0;
  ctx.putImageData(pixels, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * Put a traced outline on the mat so it lines up with its artwork, following the
 * artwork's position, rotation and flips. The trace must have been made at the
 * artwork's displayed (unflipped) size.
 */
export function placeOutline(art: Transform, trace: TraceResult): ImageOutline {
  const s = trace.mmPerPx;
  const sx = art.scaleX < 0 ? -1 : 1;
  const sy = art.scaleY < 0 ? -1 : 1;
  const r = (art.rotation * Math.PI) / 180;
  const lx = (trace.originX - trace.pad) * s * sx;
  const ly = (trace.originY - trace.pad) * s * sy;
  return {
    d: trace.d,
    x: art.x + Math.cos(r) * lx - Math.sin(r) * ly,
    y: art.y + Math.sin(r) * lx + Math.cos(r) * ly,
    rotation: art.rotation,
    scaleX: s * sx,
    scaleY: s * sy,
  };
}

/** Trace an image object's silhouette, grown by `borderMm`. Browser only. */
export async function imageOutline(obj: DesignObject, borderMm: number): Promise<ImageOutline> {
  if (obj.geo.kind !== "image") throw new Error("Not an image.");
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Couldn't open that image."));
    img.src = obj.geo.kind === "image" ? obj.geo.src : "";
  });

  const widthMm = obj.geo.width * Math.abs(obj.scaleX);
  const heightMm = obj.geo.height * Math.abs(obj.scaleY);
  const k = WORK_PX / Math.max(widthMm, heightMm);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(widthMm * k));
  canvas.height = Math.max(1, Math.round(heightMm * k));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser can't read image pixels.");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const trace = traceImage(ctx.getImageData(0, 0, canvas.width, canvas.height), {
    mode: "outline",
    source: "auto",
    threshold: 128,
    invert: false,
    offsetMm: borderMm,
    fillHoles: true,
    smoothing: 2,
    widthMm,
  });
  return { ...placeOutline(obj, trace), artSrc: withoutBackdrop(img) };
}
