<script lang="ts" module>
  import type { Point } from "#lib/fingerprints/types.ts";

  /** A mark drawn on the print. The page decides what marks mean. */
  export interface PlateMark {
    at: Point;
    shape: "circle" | "triangle" | "ring";
    /** Short text beside the mark, e.g. "A" or "B". */
    label?: string;
    /** After checking: green when right, dashed red when wrong. */
    verdict?: "right" | "wrong" | null;
    /** Read out to screen readers, e.g. "core" or "delta A". */
    name: string;
    /** "pair" draws it in orange, for matching minutiae in a Compare question. */
    tone?: "pair";
  }
</script>

<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import PrintCanvas from "#lib/fingerprints/PrintCanvas.svelte";
  import type { Print } from "#lib/fingerprints/types.ts";

  interface Props {
    print: Print | null;
    marks: PlateMark[];
    /** What a new mark will be, for the instructions, e.g. "core". */
    placing: string;
    /** The student tapped (or pressed Enter on) an empty spot. */
    onplace: (at: Point) => void;
    /** The student tapped (or pressed Enter or Delete on) mark `index`. */
    onremove: (index: number) => void;
    /** Extra keys for the page, e.g. switching what a tap marks. Return true if used. */
    onkey?: (key: string) => boolean;
    /** Lets the student drag mark `index` (or move it with the arrow keys once selected). */
    onmove?: (index: number, at: Point) => void;
    /** False to only look: the marks are the app's, not the student's. */
    editable?: boolean;
    /** Drawn over the print and zoomed with it, under the marks: e.g. an overlay. */
    over?: Snippet;
    /** When given, dragging the print moves something by this much (in print pixels) instead of panning. */
    ondragby?: (by: Point) => void;
  }

  let { print, marks, placing, onplace, onremove, onkey, onmove, editable = true, over, ondragby }: Props = $props();

  /** Each plate's announcer needs its own id: a Compare question shows two plates. */
  const statusId = $props.id();

  const WIDTH = 320;
  const HEIGHT = 400;
  const MAX_ZOOM = 6;
  /** How close a tap must be to a mark to hit it, in screen pixels. */
  const HIT = 14;
  /** A press that moves further than this, in screen pixels, is a drag, not a tap. */
  const DRAG = 6;

  let viewport = $state<HTMLDivElement>();
  let zoom = $state(1);
  let pan = $state({ x: 0, y: 0 });
  let size = $state({ width: 0, height: 0 });

  // ---- Zoom and pan. Zoom is only an aid: marks are always kept in print
  // coordinates, so grading never sees the zoom level.

  function clampPan(p: Point, z = zoom): Point {
    return {
      x: Math.min(0, Math.max(size.width - size.width * z, p.x)),
      y: Math.min(0, Math.max(size.height - size.height * z, p.y)),
    };
  }

  /** Zooms to `next`, keeping the point under `focus` (viewport pixels) still. */
  function zoomTo(next: number, focus = { x: size.width / 2, y: size.height / 2 }) {
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    const ratio = z / zoom;
    pan = clampPan({ x: focus.x - (focus.x - pan.x) * ratio, y: focus.y - (focus.y - pan.y) * ratio }, z);
    zoom = z;
  }

  const resetZoom = () => {
    zoom = 1;
    pan = { x: 0, y: 0 };
  };

  /** Screen pixels per print pixel at the current zoom. */
  const pixelsPerPrintPixel = () => (size.width * zoom) / WIDTH;

  /** Where a point in the viewport falls on the print, in print pixels. */
  const toPrint = (v: Point): Point => ({
    x: (v.x - pan.x) / pixelsPerPrintPixel(),
    y: (v.y - pan.y) / pixelsPerPrintPixel(),
  });
  const toViewport = (p: Point): Point => ({
    x: p.x * pixelsPerPrintPixel() + pan.x,
    y: p.y * pixelsPerPrintPixel() + pan.y,
  });

  /** The mark within reach of a print point, if any. */
  function markAt(p: Point): number {
    let best = -1;
    let bestDistance = HIT / pixelsPerPrintPixel();
    marks.forEach((m, i) => {
      const d = Math.hypot(m.at.x - p.x, m.at.y - p.y);
      if (d <= bestDistance) {
        best = i;
        bestDistance = d;
      }
    });
    return best;
  }

  function tapAt(p: Point) {
    if (!print || p.x < 0 || p.y < 0 || p.x > WIDTH || p.y > HEIGHT) return;
    const hit = markAt(p);
    if (!editable) {
      if (hit !== -1) announce(marks[hit].name);
      return;
    }
    if (hit !== -1) {
      announce(`${marks[hit].name} removed`);
      onremove(hit);
    } else {
      announce(`${placing} marked`);
      onplace(p);
    }
  }

  // Pointers: one finger or the mouse taps or drags; two fingers pinch.
  const pointers = new Map<number, Point>();
  /** The current press: where it started, and the mark it's dragging, if any. */
  let press: { start: Point; moved: boolean; pinched: boolean; dragging: number } | null = null;
  let lastPinch: { distance: number; middle: Point } | null = null;

  function local(event: { clientX: number; clientY: number }): Point {
    const box = viewport!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function pointerDown(event: PointerEvent) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    viewport!.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, local(event));
    if (pointers.size === 1) {
      const start = local(event);
      const dragging = editable && onmove ? markAt(toPrint(start)) : -1;
      press = { start, moved: false, pinched: false, dragging };
    }
    else if (press) press.pinched = true;
    lastPinch = null;
  }

  function pointerMove(event: PointerEvent) {
    const previous = pointers.get(event.pointerId);
    if (!previous || !press) return;
    const now = local(event);
    pointers.set(event.pointerId, now);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (lastPinch) {
        pan = clampPan({ x: pan.x + middle.x - lastPinch.middle.x, y: pan.y + middle.y - lastPinch.middle.y });
        zoomTo(zoom * (distance / lastPinch.distance), middle);
      }
      lastPinch = { distance, middle };
      return;
    }
    if (Math.hypot(now.x - press.start.x, now.y - press.start.y) > DRAG) press.moved = true;
    if (!press.moved) return;
    if (press.dragging !== -1) onmove?.(press.dragging, toPrint(now));
    else if (ondragby) {
      const scale = pixelsPerPrintPixel();
      ondragby({ x: (now.x - previous.x) / scale, y: (now.y - previous.y) / scale });
    } else pan = clampPan({ x: pan.x + now.x - previous.x, y: pan.y + now.y - previous.y });
  }

  function pointerUp(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    lastPinch = null;
    if (pointers.size === 0 && press && !press.moved && !press.pinched) tapAt(toPrint(local(event)));
    if (pointers.size === 0) press = null;
  }

  // The wheel has to be caught before the page scrolls, which a passive
  // handler can't do; and the viewport's size is needed for every sum above.
  $effect(() => {
    const element = viewport;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomTo(zoom * Math.exp(-event.deltaY * 0.0025), local(event));
    };
    element.addEventListener("wheel", wheel, { passive: false });
    const observer = new ResizeObserver(() => {
      size = { width: element.clientWidth, height: element.clientHeight };
      pan = clampPan(pan);
    });
    observer.observe(element);
    return () => {
      element.removeEventListener("wheel", wheel);
      observer.disconnect();
    };
  });

  // ---- Keyboard crosshair: arrows move it, Enter marks.

  let cross = $state<Point>({ x: WIDTH / 2, y: HEIGHT / 2 });
  let focused = $state(false);
  let selected = $state(-1);
  // A mark added or taken away (by a tap, or a button beside the plate)
  // renumbers the marks, so a selection made with [ and ] no longer holds.
  $effect(() => {
    void marks.length;
    untrack(() => (selected = -1));
  });
  let message = $state("");
  const announce = (text: string) => (message = text);

  /** Keeps the crosshair on screen when zoomed in. */
  function follow(p: Point) {
    const v = toViewport(p);
    const margin = 30;
    const next = { ...pan };
    if (v.x < margin) next.x += margin - v.x;
    if (v.x > size.width - margin) next.x -= v.x - (size.width - margin);
    if (v.y < margin) next.y += margin - v.y;
    if (v.y > size.height - margin) next.y -= v.y - (size.height - margin);
    pan = clampPan(next);
  }

  function key(event: KeyboardEvent) {
    const step = event.shiftKey ? 10 : 2;
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const move = moves[event.key];
    if (move && selected !== -1 && selected < marks.length && editable && onmove) {
      // A selected mark moves with the arrow keys.
      cross = {
        x: Math.min(WIDTH, Math.max(0, cross.x + move.x)),
        y: Math.min(HEIGHT, Math.max(0, cross.y + move.y)),
      };
      onmove(selected, cross);
      follow(cross);
    } else if (move) {
      cross = {
        x: Math.min(WIDTH, Math.max(0, cross.x + move.x)),
        y: Math.min(HEIGHT, Math.max(0, cross.y + move.y)),
      };
      selected = -1;
      follow(cross);
    } else if (event.key === "Enter" || event.key === " ") {
      tapAt(cross);
      selected = -1;
    } else if ((event.key === "Delete" || event.key === "Backspace") && editable) {
      const index = selected !== -1 ? selected : markAt(cross);
      if (index === -1) announce("No mark under the crosshair");
      else {
        announce(`${marks[index].name} removed`);
        onremove(index);
        selected = -1;
      }
    } else if ((event.key === "]" || event.key === "[") && marks.length) {
      // Jump between marks, to check or remove them.
      const by = event.key === "]" ? 1 : -1;
      selected = (selected + by + marks.length) % marks.length;
      cross = { ...marks[selected].at };
      follow(cross);
      announce(`Selected ${marks[selected].name}, ${selected + 1} of ${marks.length}`);
    } else if (event.key === "+" || event.key === "=") {
      zoomTo(zoom * 1.5, toViewport(cross));
    } else if (event.key === "-") {
      zoomTo(zoom / 1.5, toViewport(cross));
    } else if (event.key === "0") {
      resetZoom();
    } else if (!onkey?.(event.key)) {
      return;
    }
    event.preventDefault();
  }

  // Marks keep the same size on screen at every zoom level.
  const unit = $derived(1 / zoom);
  const triangle = ({ x, y }: Point, s: number) =>
    `${x},${y - s} ${x + s * 0.95},${y + s * 0.6} ${x - s * 0.95},${y + s * 0.6}`;
</script>

<div class="marking">
  <div class="zoom-bar">
    <button onclick={() => zoomTo(zoom * 1.5)} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">+</button>
    <button onclick={() => zoomTo(zoom / 1.5)} disabled={zoom <= 1} aria-label="Zoom out">−</button>
    <button onclick={resetZoom} disabled={zoom === 1}>Reset</button>
    <span aria-hidden="true">{Math.round(zoom * 100)}%</span>
  </div>

  <!-- An "application" region takes its own keys and pointer gestures, which
       is what marking a print needs; Svelte doesn't count it as interactive. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="viewport"
    class:ready={!!print}
    class:editable
    bind:this={viewport}
    onpointerdown={pointerDown}
    onpointermove={pointerMove}
    onpointerup={pointerUp}
    onpointercancel={pointerUp}
    tabindex="0"
    role="application"
    aria-label={editable
      ? `The print. Tap to mark a ${placing}; tap a mark to take it away${onmove ? ", or drag it to move it" : ""}. With a keyboard: arrow keys move the crosshair (hold Shift for bigger steps), Enter marks a ${placing} or removes the mark under it, [ and ] jump between marks${onmove ? " and arrow keys then move the selected one" : ""}, Delete removes one, plus and minus zoom.`
      : "The print. [ and ] jump between the circled minutiae; plus and minus zoom; arrow keys move the crosshair."}
    aria-describedby={statusId}
    onkeydown={key}
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}
  >
    <div class="content" style:transform={`translate(${pan.x}px, ${pan.y}px) scale(${zoom})`}>
      <PrintCanvas {print} scale={4} faded={!print} label="The fingerprint" />
      {@render over?.()}
      <svg viewBox="0 0 {WIDTH} {HEIGHT}" aria-hidden="true">
        {#each marks as mark, i (i)}
          <g class="mark {mark.tone ?? ''} {mark.verdict ?? ''}" class:selected={i === selected && focused}>
            {#if mark.shape === "triangle"}
              <polygon points={triangle(mark.at, 9 * unit)} />
            {:else if mark.shape === "ring"}
              <circle cx={mark.at.x} cy={mark.at.y} r={7 * unit} />
            {:else}
              <circle cx={mark.at.x} cy={mark.at.y} r={8 * unit} />
              <circle class="dot" cx={mark.at.x} cy={mark.at.y} r={1.6 * unit} />
            {/if}
            {#if mark.label}
              <text x={mark.at.x + 11 * unit} y={mark.at.y - 6 * unit} font-size={13 * unit}>{mark.label}</text>
            {/if}
          </g>
        {/each}
        {#if focused}
          <g class="crosshair">
            <line x1={cross.x - 14 * unit} y1={cross.y} x2={cross.x - 4 * unit} y2={cross.y} />
            <line x1={cross.x + 4 * unit} y1={cross.y} x2={cross.x + 14 * unit} y2={cross.y} />
            <line x1={cross.x} y1={cross.y - 14 * unit} x2={cross.x} y2={cross.y - 4 * unit} />
            <line x1={cross.x} y1={cross.y + 4 * unit} x2={cross.x} y2={cross.y + 14 * unit} />
          </g>
        {/if}
      </svg>
    </div>
  </div>
  <p id={statusId} class="sr-only" aria-live="polite">{message}</p>
</div>

<style>
  .marking {
    width: min(100%, 520px);
    margin: 0 auto;
  }

  .zoom-bar {
    display: flex;
    gap: 6px;
    align-items: center;
    justify-content: flex-end;
    margin-bottom: 8px;
    color: #5d6b60;
    font: 600 11px var(--mono);
  }

  .zoom-bar button {
    min-width: 36px;
    height: 32px;
    padding: 0 10px;
    color: var(--ink);
    border: 1px solid #9aa29b;
    background: #fff;
    font: 600 14px var(--mono);
    cursor: pointer;
  }

  .zoom-bar button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .zoom-bar span {
    min-width: 44px;
    text-align: right;
  }

  .viewport {
    position: relative;
    overflow: hidden;
    aspect-ratio: 4 / 5;
    background: #fff;
    border: 1px solid #e1e4dd;
    touch-action: none;
    user-select: none;
  }

  .viewport:focus-visible {
    outline: 3px solid var(--ink);
    outline-offset: 3px;
  }

  .viewport.ready.editable {
    cursor: crosshair;
  }

  .content {
    position: absolute;
    inset: 0;
    transform-origin: 0 0;
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .mark {
    fill: none;
    stroke: #1d5fd1;
    stroke-width: 2.2;
  }

  .mark * {
    vector-effect: non-scaling-stroke;
  }

  .mark .dot {
    fill: #1d5fd1;
    stroke: none;
  }

  .mark text {
    fill: #1d5fd1;
    stroke: #fff;
    stroke-width: 3;
    paint-order: stroke;
    font-family: var(--display);
    font-weight: 700;
  }

  .pair {
    stroke: #c2410c;
  }

  .pair text {
    fill: #c2410c;
  }

  .mark.selected {
    stroke-width: 4;
  }

  .right {
    stroke: #1b8a3a;
  }

  .right .dot,
  .right text {
    fill: #1b8a3a;
  }

  .wrong {
    stroke: #d62828;
    stroke-dasharray: 4 3;
  }

  .wrong .dot,
  .wrong text {
    fill: #d62828;
  }

  .crosshair line {
    stroke: #d62828;
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
