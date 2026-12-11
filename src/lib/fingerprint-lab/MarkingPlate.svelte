<script lang="ts">
  import PrintCanvas from "#lib/fingerprints/PrintCanvas.svelte";
  import type { Point, Print } from "#lib/fingerprints/types.ts";
  import { deltaName, type ClassifyResult, type DeltaMark, type MarkMode } from "./classify.ts";

  interface Props {
    print: Print | null;
    cores: Point[];
    deltas: DeltaMark[];
    mode: MarkMode;
    /** The last check, to colour marks right or wrong; null before checking. */
    result: ClassifyResult | null;
    /** Called after any mark is added or removed. */
    onchange: () => void;
  }

  let { print, cores = $bindable(), deltas = $bindable(), mode, result, onchange }: Props = $props();

  const WIDTH = 320;
  const HEIGHT = 400;
  /** How close a click must be to a mark to remove it, in print pixels. */
  const HIT = 9;
  let svg = $state<SVGSVGElement>();

  function toPrint(event: PointerEvent): Point {
    const box = svg!.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * WIDTH,
      y: ((event.clientY - box.top) / box.height) * HEIGHT,
    };
  }

  function place(event: PointerEvent) {
    if (!print || event.button !== 0) return;
    const at = toPrint(event);
    const near = (p: Point) => Math.hypot(p.x - at.x, p.y - at.y) <= HIT;
    // Tapping a mark takes it away; tapping anywhere else adds one.
    const core = cores.findIndex(near);
    const delta = deltas.findIndex((d) => near(d.at));
    if (core !== -1) cores = cores.filter((_, i) => i !== core);
    else if (delta !== -1) deltas = deltas.filter((_, i) => i !== delta);
    else if (mode === "core") cores = [...cores, at];
    else deltas = [...deltas, { at, ridgeCount: null }];
    onchange();
  }

  const verdict = (right: boolean | undefined) => (result ? (right ? "right" : "wrong") : "");
  const triangle = ({ x, y }: Point, size: number) =>
    `${x},${y - size} ${x + size * 0.95},${y + size * 0.6} ${x - size * 0.95},${y + size * 0.6}`;
</script>

<div class="plate-wrap">
  <PrintCanvas {print} scale={2} faded={!print} label="The fingerprint to classify" />
  <svg
    bind:this={svg}
    viewBox="0 0 {WIDTH} {HEIGHT}"
    class:ready={!!print}
    onpointerdown={place}
    role="application"
    aria-label="The print. Tap to mark a {mode}; tap a mark to remove it."
  >
    {#each cores as core, i (i)}
      <g class="mark core {verdict(result?.cores[i])}">
        <circle cx={core.x} cy={core.y} r="8" />
        <circle class="dot" cx={core.x} cy={core.y} r="1.6" />
      </g>
    {/each}
    {#each deltas as delta, i (i)}
      <g class="mark delta {verdict(result?.deltas[i]?.placed)}">
        <polygon points={triangle(delta.at, 9)} />
        <text x={delta.at.x + 11} y={delta.at.y - 6}>{deltaName(i)}</text>
      </g>
    {/each}
  </svg>
</div>

<style>
  .plate-wrap {
    position: relative;
    width: min(100%, 520px);
    margin: 0 auto;
    touch-action: manipulation;
    user-select: none;
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  svg.ready {
    cursor: crosshair;
  }

  .mark {
    pointer-events: none;
    fill: none;
    stroke: #1d5fd1;
    stroke-width: 2.2;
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
    font: 700 13px var(--display);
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
</style>
