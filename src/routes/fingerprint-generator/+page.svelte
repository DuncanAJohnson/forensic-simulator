<script lang="ts">
  import TopBar from "#lib/components/TopBar.svelte";
  import {
    defaultCloseUpCenter,
    downloadPrint,
    drawPrint,
    MAGNIFIED_SIZE,
    regionFor,
    type ImageStyle,
  } from "#lib/fingerprints/image.ts";
  import { makePrint } from "#lib/fingerprints/makePrint.ts";
  import { SUBTYPE_NAMES } from "#lib/fingerprints/names.ts";
  import { newSeed } from "#lib/fingerprints/random.ts";
  import { wholePrint } from "#lib/fingerprints/render.ts";
  import type { Condition, PatternSubtype, Point, Print } from "#lib/fingerprints/types.ts";

  const description =
    "Make realistic fingerprint images of any pattern type, with answer keys, for your own forensic science worksheets.";

  const SUBTYPES = Object.keys(SUBTYPE_NAMES) as PatternSubtype[];
  const PREVIEW_SCALE: Record<ImageStyle, number> = { classic: 1.5, magnified: 4 };
  const LOCATOR_SCALE = 0.5;

  let choice = $state<PatternSubtype | "random">("left-loop");
  let seed = $state(0);
  // "Random" picks the pattern from the seed, so each new print can be any of them.
  const subtype = $derived(choice === "random" ? SUBTYPES[seed % SUBTYPES.length] : choice);

  const MESSES = [
    ["partial", "Partial", "part of the print is missing"],
    ["smudged", "Smudged", "some ridges are smeared"],
    ["rotated", "Rotated", "the print is turned"],
  ] as const;
  let chosenCondition = $state<Condition>({ partial: false, smudged: false, rotated: false });
  let randomCondition = $state(false);
  // A random condition also comes from the seed: any mix, including clean.
  const condition = $derived<Condition>(
    randomCondition
      ? { partial: ((seed >>> 3) & 1) === 1, smudged: ((seed >>> 4) & 1) === 1, rotated: ((seed >>> 5) & 1) === 1 }
      : chosenCondition,
  );
  const conditionLabel = $derived(
    MESSES.filter(([key]) => condition[key]).map(([, name]) => name.toUpperCase()).join(" · ") || "CLEAN",
  );
  let style = $state<ImageStyle>("classic");
  let answers = $state(false);
  let closeUp = $state<Point>({ x: 0, y: 0 });
  let print = $state.raw<Print | null>(null);
  let busy = $state(false);
  let failed = $state(false);
  let canvas = $state<HTMLCanvasElement>();
  let locator = $state<HTMLCanvasElement>();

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
    const settings = { subtype, condition: $state.snapshot(condition) };
    busy = true;
    failed = false;
    makePrint(settings, seed)
      .then((made) => {
        if (request !== latest) return;
        print = made;
        closeUp = defaultCloseUpCenter(made);
      })
      .catch(() => {
        if (request === latest) failed = true;
      })
      .finally(() => {
        if (request === latest) busy = false;
      });
  });

  const region = $derived(print ? regionFor(print, style, closeUp) : null);

  $effect(() => {
    if (canvas && print && region) drawPrint(canvas, print, { region, scale: PREVIEW_SCALE[style], answers });
  });

  // The small map of the whole print, showing which part the close-up shows.
  $effect(() => {
    if (!locator || !print || !region || style !== "magnified") return;
    drawPrint(locator, print, { region: wholePrint(print), scale: LOCATOR_SCALE });
    const ctx = locator.getContext("2d")!;
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#d62828";
    ctx.strokeRect(
      region.left * LOCATOR_SCALE,
      region.top * LOCATOR_SCALE,
      region.width * LOCATOR_SCALE,
      region.height * LOCATOR_SCALE,
    );
  });

  function moveCloseUp(event: MouseEvent) {
    if (!print || !locator) return;
    const box = locator.getBoundingClientRect();
    closeUp = {
      x: ((event.clientX - box.left) / box.width) * print.width,
      y: ((event.clientY - box.top) / box.height) * print.height,
    };
  }

  function download(withAnswers: boolean) {
    if (print && region) downloadPrint(print, style, region, withAnswers);
  }

  const sizeNote = $derived(
    style === "classic" ? "1280 × 1600 pixels" : "1200 × 1200 pixels",
  );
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
        {#each [...SUBTYPES, "random" as const] as option (option)}
          <label class="choice">
            <input type="radio" name="subtype" value={option} bind:group={choice} onchange={() => (seed = newSeed())} />
            <span>{option === "random" ? "Random pattern" : SUBTYPE_NAMES[option]}</span>
          </label>
        {/each}
      </fieldset>

      <fieldset>
        <legend>Condition</legend>
        <p class="note">Leave these off for a clean inked print. Cores and deltas always stay in view.</p>
        {#each MESSES as [key, name, hint] (key)}
          <label class="toggle">
            <input type="checkbox" bind:checked={chosenCondition[key]} disabled={randomCondition} />
            <span>{name} <small>{hint}</small></span>
          </label>
        {/each}
        <label class="toggle">
          <input type="checkbox" bind:checked={randomCondition} onchange={() => (seed = newSeed())} />
          <span>Random condition</span>
        </label>
      </fieldset>

      <fieldset>
        <legend>Image</legend>
        <label class="choice">
          <input type="radio" name="style" value="classic" bind:group={style} />
          <span>Classic <small>the whole fingertip</small></span>
        </label>
        <label class="choice">
          <input type="radio" name="style" value="magnified" bind:group={style} />
          <span>Magnified <small>a close-up for minutiae</small></span>
        </label>
      </fieldset>

      {#if style === "magnified" && print}
        <fieldset>
          <legend>Close-up area</legend>
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
          <canvas class="locator" bind:this={locator} onclick={moveCloseUp}>
            The whole print, with the close-up area outlined
          </canvas>
          <p class="note">Click the print to move the close-up, or use the sliders.</p>
          <label class="slider">
            <span>Across</span>
            <input
              type="range"
              min={MAGNIFIED_SIZE / 2}
              max={print.width - MAGNIFIED_SIZE / 2}
              bind:value={closeUp.x}
            />
          </label>
          <label class="slider">
            <span>Down</span>
            <input
              type="range"
              min={MAGNIFIED_SIZE / 2}
              max={print.height - MAGNIFIED_SIZE / 2}
              bind:value={closeUp.y}
            />
          </label>
        </fieldset>
      {/if}

      <label class="toggle">
        <input type="checkbox" bind:checked={answers} />
        <span>Show the answer key</span>
      </label>

      <div class="actions">
        <button class="secondary-button bench-button" onclick={() => (seed = newSeed())} disabled={busy}>
          NEW PRINT
        </button>
        <button class="primary-button" onclick={() => download(false)} disabled={busy || !print}>
          DOWNLOAD IMAGE <b>↓</b>
        </button>
        <button class="secondary-button bench-button" onclick={() => download(true)} disabled={busy || !print}>
          DOWNLOAD ANSWER KEY ↓
        </button>
      </div>
      <p class="note">
        PNG, {sizeNote}, sharp enough to print a full page. The answer key marks the cores, deltas,
        ridge count and every minutia.
      </p>
    </section>

    <section class="specimen" aria-label="Print preview">
      <div class="specimen-label">
        <span>SPECIMEN</span>
        <strong>{SUBTYPE_NAMES[subtype].toUpperCase()}</strong>
        <span class="condition">{conditionLabel}</span>
        {#if seed}<span class="seed">No. {seed}</span>{/if}
      </div>
      <div class="plate" aria-busy={busy}>
        <canvas bind:this={canvas} class:faded={busy} class:square={style === "magnified"}>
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
    padding: 8px 12px;
    margin-bottom: 5px;
    border: 1px solid #d5d9d1;
    font: 600 17px var(--display);
    letter-spacing: 0.02em;
    cursor: pointer;
  }

  .choice:has(input:checked) {
    border-color: var(--ink);
    background: #f4f8dc;
    box-shadow: inset 3px 0 0 var(--acid);
  }

  .choice small {
    display: block;
    color: #5d6b60;
    font: 400 13px var(--serif);
    letter-spacing: 0;
  }

  .locator {
    display: block;
    width: 160px;
    height: auto;
    margin: 0 auto;
    border: 1px solid #d5d9d1;
    cursor: crosshair;
  }

  .slider {
    display: grid;
    grid-template-columns: 56px 1fr;
    align-items: center;
    margin-top: 8px;
    font: 600 10px var(--mono);
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .slider input {
    accent-color: var(--ink);
  }

  .toggle {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 18px;
    font: 600 17px var(--display);
    letter-spacing: 0.02em;
    cursor: pointer;
  }

  .toggle small {
    color: #5d6b60;
    font: 400 13px var(--serif);
    letter-spacing: 0;
  }

  fieldset .toggle {
    margin-bottom: 8px;
  }

  .toggle:has(input:disabled) {
    opacity: 0.5;
    cursor: default;
  }

  .toggle input {
    width: 18px;
    height: 18px;
    accent-color: var(--ink);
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

  .plate canvas {
    display: block;
    width: min(100%, 420px);
    height: auto;
    transition: opacity 0.2s ease;
  }

  .plate canvas.square {
    width: min(100%, 520px);
  }

  .plate canvas.faded {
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
