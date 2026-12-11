import { MINUTIA_NAMES } from "./names.ts";
import { RIDGE_PERIOD } from "./print.ts";
import { renderInk, wholePrint, type Region } from "./render.ts";
import type { Minutia, MinutiaKind, Point, Print } from "./types.ts";

/**
 * Turning prints into pictures on a canvas, with or without the answers drawn
 * on, and saving them as PNG files. Browser only.
 */

/**
 * A Classic image shows the whole fingertip; a Magnified image is a square
 * close-up where the minutiae are easy to see (GLOSSARY.md).
 */
export type ImageStyle = "classic" | "magnified";

/** How much of the print a Magnified image shows: about fifteen ridges across. */
export const MAGNIFIED_SIZE = 120;

/** Downloaded images: 1280 × 1600 pixels for Classic, 1200 × 1200 for Magnified. */
export const DOWNLOAD_SCALE: Record<ImageStyle, number> = { classic: 4, magnified: 10 };

/** The square a Magnified image shows, centred as near `center` as the print allows. */
export function closeUpAround(print: Print, center: Point): Region {
  const half = MAGNIFIED_SIZE / 2;
  const clamp = (value: number, max: number) => Math.min(Math.max(value - half, 0), max - MAGNIFIED_SIZE);
  return {
    left: clamp(center.x, print.width),
    top: clamp(center.y, print.height),
    width: MAGNIFIED_SIZE,
    height: MAGNIFIED_SIZE,
  };
}

/** Where a close-up starts: on the core if there is one, otherwise the middle. */
export function defaultCloseUpCenter(print: Print): Point {
  return print.answerKey.cores[0] ?? { x: print.width / 2, y: print.height * 0.45 };
}

export function regionFor(print: Print, style: ImageStyle, closeUpCenter: Point): Region {
  return style === "classic" ? wholePrint(print) : closeUpAround(print, closeUpCenter);
}

/** A short code and a colour for each kind of minutia, used in answer key images. */
export const MINUTIA_MARKS: Record<MinutiaKind, { code: string; color: string }> = {
  "ridge-ending": { code: "E", color: "#d62828" },
  bifurcation: { code: "B", color: "#1d5fd1" },
  "double-bifurcation": { code: "DB", color: "#7b2cbf" },
  trifurcation: { code: "T", color: "#8a5a00" },
  "short-ridge": { code: "SR", color: "#0a8f5a" },
  dot: { code: "D", color: "#e07a00" },
  enclosure: { code: "EN", color: "#c2185b" },
  bridge: { code: "BR", color: "#00838f" },
  spur: { code: "S", color: "#5d6b00" },
};

const CORE_COLOR = "#1b8a3a";
const DELTA_COLOR = "#d62828";
const COUNT_COLOR = "#d62828";

export interface DrawOptions {
  region: Region;
  scale: number;
  /** Draw the answer key over the print, with a legend underneath. */
  answers?: boolean;
  /** Minutiae to circle and number, as a "name the circled ones" question shows them. */
  circled?: Minutia[];
  /** Write each circled minutia's code beside its number: that question's answer key. */
  nameCircled?: boolean;
}

/** Draws a print onto a canvas, sizing the canvas to fit. */
export function drawPrint(
  canvas: HTMLCanvasElement,
  print: Print,
  { region, scale, answers, circled, nameCircled }: DrawOptions,
) {
  const width = Math.round(region.width * scale);
  const height = Math.round(region.height * scale);
  const legend = answers
    ? legendFor(print.answerKey.minutiae, region, width)
    : nameCircled && circled
      ? legendFor(circled, region, width)
      : null;
  canvas.width = width;
  canvas.height = height + (legend?.height ?? 0);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.putImageData(new ImageData(renderInk(print, region, scale), width, height), 0, 0);
  if (answers) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    drawAnswerKey(ctx, print, region, scale);
    ctx.restore();
  }
  if (circled) drawCircled(ctx, circled, region, scale, !!nameCircled);
  legend?.draw(ctx, height);
}

const CIRCLE_COLOR = "#1d5fd1";

/** Numbered circles round chosen minutiae, with each one's code when it's the answer key. */
function drawCircled(ctx: CanvasRenderingContext2D, circled: Minutia[], region: Region, scale: number, named: boolean) {
  const { ring, font, line } = markSizes(scale);
  ctx.textBaseline = "bottom";
  circled.forEach((minutia, i) => {
    const x = (minutia.at.x - region.left + 0.5) * scale;
    const y = (minutia.at.y - region.top + 0.5) * scale;
    ctx.lineWidth = line;
    ctx.strokeStyle = named ? MINUTIA_MARKS[minutia.kind].color : CIRCLE_COLOR;
    ctx.beginPath();
    ctx.arc(x, y, ring * 1.3, 0, Math.PI * 2);
    ctx.stroke();
    const text = named ? `${i + 1} ${MINUTIA_MARKS[minutia.kind].code}` : `${i + 1}`;
    ctx.font = `800 ${font * 1.2}px system-ui, sans-serif`;
    ctx.lineWidth = font / 3;
    ctx.strokeStyle = "#fff";
    ctx.lineJoin = "round";
    ctx.strokeText(text, x + ring, y - ring);
    ctx.fillStyle = named ? MINUTIA_MARKS[minutia.kind].color : CIRCLE_COLOR;
    ctx.fillText(text, x + ring, y - ring);
  });
}

/** Sizes for marks and labels, so they read the same at every image size. */
function markSizes(scale: number) {
  const ring = Math.min(RIDGE_PERIOD * 0.9 * scale, 26);
  const font = Math.round(Math.min(Math.max(ring * 0.75, 11), 20));
  return { ring, font, line: Math.max(2, font / 7) };
}

function drawAnswerKey(ctx: CanvasRenderingContext2D, print: Print, region: Region, scale: number) {
  const { cores, deltas, ridgeCounts, minutiae } = print.answerKey;
  const { ring, font, line } = markSizes(scale);
  const toImage = (p: Point) => ({ x: (p.x - region.left + 0.5) * scale, y: (p.y - region.top + 0.5) * scale });

  const label = (text: string, x: number, y: number, color: string, size = font) => {
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.lineWidth = size / 3;
    ctx.strokeStyle = "#fff";
    ctx.lineJoin = "round";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };

  // Minutiae: a coloured ring with its code beside it.
  ctx.textBaseline = "bottom";
  for (const minutia of minutiae) {
    const { x, y } = toImage(minutia.at);
    const { code, color } = MINUTIA_MARKS[minutia.kind];
    ctx.lineWidth = line;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, ring, 0, Math.PI * 2);
    ctx.stroke();
    label(code, x + ring * 0.75, y - ring * 0.6, color);
  }

  // Ridge counts: a line from core to delta, with the count halfway along.
  for (const { core, delta, count } of ridgeCounts) {
    const a = toImage(core);
    const b = toImage(delta);
    ctx.lineWidth = line * 1.4;
    ctx.strokeStyle = COUNT_COLOR;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    const text = `Ridge count: ${count}`;
    ctx.font = `800 ${font * 1.1}px system-ui, sans-serif`;
    const boxWidth = ctx.measureText(text).width + font;
    // Put the label on the delta's side of the line, away from the pattern's
    // middle, so two counts on a whorl never cover each other or a core.
    const outward = b.x < a.x;
    const mx = (a.x + b.x) / 2 + (outward ? -font - boxWidth : font);
    const my = (a.y + b.y) / 2;
    ctx.fillStyle = COUNT_COLOR;
    ctx.fillRect(mx, my - font * 0.9, boxWidth, font * 1.8);
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "middle";
    ctx.fillText(text, mx + font / 2, my);
  }

  // Cores: a green circle. Deltas: a red triangle, as in the Unit 4 notes.
  ctx.textBaseline = "bottom";
  const landmark = ring * 1.7;
  for (const core of cores) {
    const { x, y } = toImage(core);
    ctx.lineWidth = line * 1.8;
    ctx.strokeStyle = CORE_COLOR;
    ctx.beginPath();
    ctx.arc(x, y, landmark, 0, Math.PI * 2);
    ctx.stroke();
    label("CORE", x + landmark * 0.8, y - landmark * 0.8, CORE_COLOR, font * 1.1);
  }
  for (const delta of deltas) {
    const { x, y } = toImage(delta);
    ctx.lineWidth = line * 1.8;
    ctx.strokeStyle = DELTA_COLOR;
    ctx.beginPath();
    ctx.moveTo(x, y - landmark);
    ctx.lineTo(x + landmark * 0.95, y + landmark * 0.6);
    ctx.lineTo(x - landmark * 0.95, y + landmark * 0.6);
    ctx.closePath();
    ctx.stroke();
    label("DELTA", x + landmark, y + landmark * 0.6, DELTA_COLOR, font * 1.1);
  }
}

/** A key under the answer key image naming each kind of minutia shown, with how many. */
function legendFor(minutiae: Minutia[], region: Region, width: number) {
  const inView = (p: Point) =>
    p.x >= region.left && p.y >= region.top && p.x < region.left + region.width && p.y < region.top + region.height;
  const counts = new Map<MinutiaKind, number>();
  for (const minutia of minutiae) {
    if (inView(minutia.at)) counts.set(minutia.kind, (counts.get(minutia.kind) ?? 0) + 1);
  }
  const font = Math.round(Math.min(Math.max(width / 48, 12), 22));
  const entries = [...counts].map(([kind, count]) => ({ kind, text: `${MINUTIA_NAMES[kind]} (${count})` }));
  const padding = font;
  // Wide enough for the longest entry: mark, code and name.
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = `500 ${font}px system-ui, sans-serif`;
  const longest = Math.max(0, ...entries.map((e) => measure.measureText(e.text).width));
  const columnWidth = font * 3.4 + longest + font * 1.5;
  const columns = Math.max(1, Math.floor((width - padding * 2) / columnWidth));
  const rows = Math.ceil(entries.length / columns);
  const rowHeight = font * 1.7;
  const height = entries.length ? padding * 2 + rows * rowHeight : 0;

  return {
    height,
    draw(ctx: CanvasRenderingContext2D, top: number) {
      if (!entries.length) return;
      ctx.fillStyle = "#f4f4f1";
      ctx.fillRect(0, top, width, height);
      ctx.fillStyle = "#c9cec5";
      ctx.fillRect(0, top, width, Math.max(1, font / 10));
      ctx.textBaseline = "middle";
      entries.forEach(({ kind, text }, i) => {
        const x = padding + (i % columns) * columnWidth;
        const y = top + padding + Math.floor(i / columns) * rowHeight + rowHeight / 2;
        const { code, color } = MINUTIA_MARKS[kind];
        ctx.lineWidth = Math.max(2, font / 7);
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(x + font * 0.6, y, font * 0.55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = `800 ${font}px system-ui, sans-serif`;
        ctx.fillText(code, x + font * 1.45, y);
        ctx.fillStyle = "#222";
        ctx.font = `500 ${font}px system-ui, sans-serif`;
        ctx.fillText(text, x + font * 3.4, y);
      });
    },
  };
}

/** Saves a canvas as a PNG file through the browser's download. */
export async function downloadCanvas(canvas: HTMLCanvasElement, fileName: string) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The browser could not make the image.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** Draws a print at full download size and saves it. */
export function downloadPrint(print: Print, style: ImageStyle, region: Region, answers: boolean) {
  const canvas = document.createElement("canvas");
  drawPrint(canvas, print, { region, scale: DOWNLOAD_SCALE[style], answers });
  const name = [
    "fingerprint",
    print.settings.subtype,
    print.seed,
    style === "magnified" ? "magnified" : null,
    answers ? "answer-key" : null,
  ]
    .filter(Boolean)
    .join("-");
  return downloadCanvas(canvas, `${name}.png`);
}
