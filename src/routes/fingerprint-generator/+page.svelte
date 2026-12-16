<script lang="ts">
  import TopBar from "#lib/components/TopBar.svelte";
  import "#lib/fingerprints/bench.css";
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

  const PATTERN_GROUPS: [string, PatternSubtype[]][] = [
    ["Loops", ["left-loop", "right-loop"]],
    ["Whorls", ["plain-whorl", "central-pocket-loop-whorl", "double-loop-whorl"]],
    ["Arches", ["plain-arch", "tented-arch"]],
  ];
  const MESSES = [
    ["partial", "Partial"],
    ["smudged", "Smudged"],
    ["rotated", "Rotated"],
  ] as const;
  let condition = $state<Condition>({ partial: false, smudged: false, rotated: false });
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
      Make a fingerprint image for a worksheet, quiz or slide. Every print is new, so your students won't find
      it online.
    </p>
    <p class="elsewhere">
      Want students to work on prints on screen and check their own answers?
      <a href="/fingerprint-lab">Make a Fingerprint Lab activity →</a>
    </p>
  </header>

  <div class="workspace">
    <section class="controls" aria-label="Print settings">
      <label class="setting">
        <span class="label">Pattern</span>
        <select bind:value={choice} onchange={() => (seed = newSeed())}>
          {#each PATTERN_GROUPS as [group, options] (group)}
            <optgroup label={group}>
              {#each options as option (option)}<option value={option}>{SUBTYPE_NAMES[option]}</option>{/each}
            </optgroup>
          {/each}
          <option value="random">Any pattern (surprise me)</option>
        </select>
      </label>

      <div class="setting">
        <span class="label" id="condition-label">Condition</span>
        <div class="chips" role="group" aria-labelledby="condition-label">
          {#each MESSES as [key, name] (key)}
            <label class="chip"><input type="checkbox" bind:checked={condition[key]} />{name}</label>
          {/each}
        </div>
        <p class="note">Leave all off for a clean inked print.</p>
      </div>

      <div class="setting">
        <span class="label" id="style-label">Image</span>
        <div class="segmented" role="radiogroup" aria-labelledby="style-label">
          <label><input type="radio" name="style" value="classic" bind:group={style} />Whole print</label>
          <label><input type="radio" name="style" value="magnified" bind:group={style} />Close-up</label>
        </div>
        <p class="note">
          {style === "classic" ? "The whole fingertip, for classifying." : "A magnified area, for spotting minutiae."}
        </p>
      </div>

      {#if style === "magnified" && print}
        <div class="setting">
          <span class="label">Close-up area</span>
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
          <canvas class="locator" bind:this={locator} onclick={moveCloseUp}>
            The whole print, with the close-up area outlined
          </canvas>
          <p class="note">Click the print to move the close-up, or use the sliders.</p>
          <label class="slider">
            <span>Across</span>
            <input type="range" min={MAGNIFIED_SIZE / 2} max={print.width - MAGNIFIED_SIZE / 2} bind:value={closeUp.x} />
          </label>
          <label class="slider">
            <span>Down</span>
            <input type="range" min={MAGNIFIED_SIZE / 2} max={print.height - MAGNIFIED_SIZE / 2} bind:value={closeUp.y} />
          </label>
        </div>
      {/if}

      <label class="toggle answer-toggle">
        <input type="checkbox" bind:checked={answers} />
        <span>Show the answer key <small>cores, deltas, ridge count and minutiae</small></span>
      </label>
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
      <div class="bar">
        <button class="btn" onclick={() => (seed = newSeed())} disabled={busy}>↻ New print</button>
        <span class="spacer"></span>
        <button class="btn" onclick={() => download(true)} disabled={busy || !print}>Answer key ↓</button>
        <button class="btn btn-primary" onclick={() => download(false)} disabled={busy || !print}>Download image ↓</button>
      </div>
      <p class="size">PNG, {sizeNote}, sharp enough to print a full page.</p>
    </section>
  </div>
</main>

<style>
  .elsewhere {
    margin: 14px 0 0;
    color: #3a433c;
    font-size: 15px;
  }

  .elsewhere a {
    color: var(--ink);
    font-weight: 600;
  }

  .controls {
    display: grid;
    gap: 22px;
  }

  .setting {
    display: grid;
    gap: 8px;
  }

  .setting .note {
    margin: 0;
  }

  .label {
    color: #5d6b60;
    font: 600 10px var(--mono);
    letter-spacing: 0.16em;
    text-transform: uppercase;
  }

  select {
    width: 100%;
    padding: 9px 10px;
    color: var(--ink);
    border: 1px solid #9aa29b;
    background: #fff;
    font: 600 17px var(--display);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border: 1px solid #c9cec5;
    background: #fff;
    font: 600 16px var(--display);
    cursor: pointer;
  }

  .chip:has(input:checked) {
    border-color: var(--ink);
    background: #f4f8dc;
  }

  .chip input {
    accent-color: var(--ink);
  }

  .segmented {
    display: grid;
    grid-template-columns: 1fr 1fr;
    border: 1px solid var(--ink);
  }

  .segmented label {
    padding: 8px;
    font: 600 16px var(--display);
    text-align: center;
    cursor: pointer;
  }

  .segmented label + label {
    border-left: 1px solid var(--ink);
  }

  .segmented label:has(input:checked) {
    color: var(--paper);
    background: var(--ink);
  }

  .segmented label:has(input:focus-visible) {
    outline: 2px solid var(--acid);
    outline-offset: -4px;
  }

  .segmented input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .answer-toggle {
    margin: 0;
  }

  .answer-toggle small {
    display: block;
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
    font: 600 10px var(--mono);
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .slider input {
    accent-color: var(--ink);
  }

  .plate > canvas.square {
    width: min(100%, 520px);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 14px 18px 0;
    border-top: 1px solid #d5d9d1;
  }

  .spacer {
    flex: 1;
  }

  .size {
    margin: 8px 18px 14px;
    color: #5d6b60;
    font-size: 13px;
    text-align: right;
  }
</style>
