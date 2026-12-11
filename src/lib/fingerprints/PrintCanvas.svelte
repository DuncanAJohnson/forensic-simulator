<script lang="ts">
  import { drawPrint } from "./image.ts";
  import { wholePrint } from "./render.ts";
  import type { Print } from "./types.ts";

  interface Props {
    print: Print | null;
    /** Canvas pixels per print pixel. */
    scale: number;
    /** Describes the print for screen readers. */
    label: string;
    faded?: boolean;
  }

  let { print, scale, label, faded = false }: Props = $props();
  let canvas = $state<HTMLCanvasElement>();

  $effect(() => {
    if (canvas && print) drawPrint(canvas, print, { region: wholePrint(print), scale });
  });
</script>

<canvas bind:this={canvas} class:faded width={320 * scale} height={400 * scale}>{label}</canvas>

<style>
  canvas {
    display: block;
    width: 100%;
    height: auto;
    background: #fff;
    transition: opacity 0.2s ease;
  }

  .faded {
    opacity: 0.35;
  }
</style>
