<script lang="ts">
  import TopBar from "#lib/components/TopBar.svelte";
  import "#lib/fingerprints/bench.css";
  import GeneratorTabs from "#lib/fingerprints/GeneratorTabs.svelte";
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

  <GeneratorTabs />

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

  .plate > canvas.square {
    width: min(100%, 520px);
  }
</style>
