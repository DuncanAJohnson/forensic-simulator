<script lang="ts">
  import TopBar from "#lib/components/TopBar.svelte";
  import { downloadClassic, drawClassic } from "#lib/fingerprints/image.ts";
  import { makePrint } from "#lib/fingerprints/makePrint.ts";
  import { SUBTYPE_NAMES } from "#lib/fingerprints/names.ts";
  import { newSeed } from "#lib/fingerprints/random.ts";
  import type { PatternSubtype, Print } from "#lib/fingerprints/types.ts";

  const description =
    "Make realistic fingerprint images of any pattern type, with answer keys, for your own forensic science worksheets.";

  /** The patterns a teacher can choose from so far. */
  const SUBTYPES: PatternSubtype[] = ["left-loop", "right-loop"];
  const PREVIEW_SCALE = 1.5;

  let subtype = $state<PatternSubtype>("left-loop");
  let seed = $state(0);
  let print = $state.raw<Print | null>(null);
  let busy = $state(false);
  let failed = $state(false);
  let canvas = $state<HTMLCanvasElement>();

  // The page is built ahead of time, so the first seed is picked once it opens
  // in the browser, not baked into the page.
  $effect(() => {
    if (!seed) seed = newSeed();
  });

  // A new print whenever the pattern or seed changes. The newest request wins,
  // so clicking quickly never leaves an older print on screen.
  let latest = 0;
  $effect(() => {
    if (!seed) return;
    const request = ++latest;
    const settings = { subtype };
    busy = true;
    failed = false;
    makePrint(settings, seed)
      .then((made) => {
        if (request !== latest) return;
        print = made;
      })
      .catch(() => {
        if (request === latest) failed = true;
      })
      .finally(() => {
        if (request === latest) busy = false;
      });
  });

  $effect(() => {
    if (canvas && print) drawClassic(canvas, print, PREVIEW_SCALE);
  });

  function download() {
    if (!print) return;
    downloadClassic(print, `fingerprint-${print.settings.subtype}-${print.seed}.png`);
  }
</script>

<svelte:head>
  <title>Fingerprint Generator | Forensic Simulator</title>
  <meta name="description" content={description} />
  <meta property="og:title" content="Fingerprint Generator | Forensic Simulator" />
  <meta property="og:description" content={description} />
</svelte:head>

<TopBar back={{ href: "/", label: "← ALL SIMULATIONS" }} />

<main class="bench">
  <header class="bench-heading">
    <p class="eyebrow">For teachers</p>
    <h1 tabindex="-1">FINGERPRINT GENERATOR</h1>
    <p class="lead">
      Make a fingerprint of the pattern you want, then download it for your own worksheets. Every
      print is new, so your students won't find it online.
    </p>
  </header>

  <div class="workspace">
    <section class="controls" aria-label="Print settings">
      <fieldset>
        <legend>Pattern</legend>
        {#each SUBTYPES as option (option)}
          <label class="choice">
            <input type="radio" name="subtype" value={option} bind:group={subtype} onchange={() => (seed = newSeed())} />
            <span>{SUBTYPE_NAMES[option]}</span>
          </label>
        {/each}
        <p class="note">Whorls and arches are coming soon.</p>
      </fieldset>

      <div class="actions">
        <button class="secondary-button bench-button" onclick={() => (seed = newSeed())} disabled={busy}>
          NEW PRINT
        </button>
        <button class="primary-button" onclick={download} disabled={busy || !print}>
          DOWNLOAD IMAGE <b>↓</b>
        </button>
      </div>
      <p class="note">PNG, 1280 × 1600 pixels, sharp enough to print a full page.</p>
    </section>

    <section class="specimen" aria-label="Print preview">
      <div class="specimen-label">
        <span>SPECIMEN</span>
        <strong>{SUBTYPE_NAMES[subtype].toUpperCase()}</strong>
        {#if seed}<span class="seed">No. {seed}</span>{/if}
      </div>
      <div class="plate" aria-busy={busy}>
        <canvas bind:this={canvas} class:faded={busy}>
          A generated fingerprint: {SUBTYPE_NAMES[subtype].toLowerCase()}
        </canvas>
        {#if busy}
          <p class="working" role="status">Drawing a new print…</p>
        {:else if failed}
          <p class="working" role="alert">That print couldn't be drawn. Try New print.</p>
        {/if}
      </div>
    </section>
  </div>
</main>

<style>
  /*
   * The fingerprint tools use a "lab bench" look: a pale work surface with
   * instrument-style labels, under the same top bar, fonts and accent colour
   * as the rest of the site.
   */
  .bench {
    padding: clamp(28px, 4vw, 56px) clamp(20px, 5vw, 64px) 72px;
    color: var(--ink);
    background:
      linear-gradient(#0000000a 1px, transparent 1px) 0 0 / 28px 28px,
      linear-gradient(90deg, #0000000a 1px, transparent 1px) 0 0 / 28px 28px,
      #eef0ea;
  }

  .bench-heading,
  .workspace {
    max-width: 1080px;
    margin: 0 auto;
  }

  .bench-heading {
    margin-bottom: 32px;
  }

  .bench-heading .eyebrow {
    color: #5d6b60;
  }

  h1 {
    margin-bottom: 12px;
    font: 800 clamp(40px, 6vw, 64px) / 0.9 var(--display);
    letter-spacing: -0.02em;
  }

  .lead {
    max-width: 620px;
    color: #3a433c;
    font-size: 17px;
    line-height: 1.55;
  }

  .workspace {
    display: grid;
    grid-template-columns: minmax(240px, 300px) 1fr;
    gap: 28px;
    align-items: start;
  }

  .controls,
  .specimen {
    background: #fff;
    border: 1px solid #c9cec5;
    box-shadow: 0 1px 0 #0000000d, 0 10px 24px -18px #0000004d;
  }

  .controls {
    padding: 22px;
  }

  fieldset {
    margin: 0 0 22px;
    padding: 0;
    border: 0;
  }

  legend,
  .specimen-label {
    font: 600 10px var(--mono);
    letter-spacing: 0.16em;
    text-transform: uppercase;
  }

  legend {
    margin-bottom: 10px;
    color: #5d6b60;
  }

  .choice {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    margin-bottom: 6px;
    border: 1px solid #d5d9d1;
    font: 600 18px var(--display);
    letter-spacing: 0.02em;
    cursor: pointer;
  }

  .choice:has(input:checked) {
    border-color: var(--ink);
    background: #f4f8dc;
    box-shadow: inset 3px 0 0 var(--acid);
  }

  .choice input {
    accent-color: var(--ink);
  }

  .actions {
    display: grid;
    gap: 10px;
  }

  .bench-button {
    color: var(--ink);
    border-color: #9aa29b;
  }

  .bench-button:hover:not(:disabled) {
    border-color: var(--ink);
  }

  .bench-button:disabled {
    opacity: 0.5;
    cursor: wait;
  }

  .primary-button {
    box-shadow: 4px 4px 0 var(--ink);
  }

  .note {
    margin: 10px 0 0;
    color: #5d6b60;
    font-size: 14px;
    line-height: 1.45;
  }

  .specimen-label {
    display: flex;
    align-items: baseline;
    gap: 14px;
    padding: 12px 18px;
    border-bottom: 1px solid #d5d9d1;
    color: #5d6b60;
  }

  .specimen-label strong {
    color: var(--ink);
    font-size: 12px;
  }

  .seed {
    margin-left: auto;
  }

  .plate {
    position: relative;
    display: flex;
    justify-content: center;
    padding: 24px;
  }

  canvas {
    display: block;
    width: min(100%, 420px);
    height: auto;
    aspect-ratio: 4 / 5;
    transition: opacity 0.2s ease;
  }

  canvas.faded {
    opacity: 0.35;
  }

  .working {
    position: absolute;
    top: 50%;
    left: 50%;
    margin: 0;
    padding: 8px 14px;
    color: var(--paper);
    background: var(--ink);
    font: 600 11px var(--mono);
    letter-spacing: 0.1em;
    transform: translate(-50%, -50%);
  }

  @media (max-width: 760px) {
    .workspace {
      grid-template-columns: 1fr;
    }
  }
</style>
