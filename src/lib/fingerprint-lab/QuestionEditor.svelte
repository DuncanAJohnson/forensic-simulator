<script lang="ts">
  // The settings for one question in the activity builder, with a preview of
  // its prints exactly as students will get them.
  import { MINUTIAE_COUNT, printsOf, sameFinger, type PrintRef } from "./activity.ts";
  import { matchingMinutiae } from "./compare.ts";
  import {
    CONDITIONS,
    MINUTIA_KINDS,
    SUBTYPES,
    matchIndex,
    reprint,
    suspectCount,
    toQuestion,
    type Draft,
  } from "./draft.ts";
  import { pickCircled } from "./minutiae.ts";
  import { MINUTIA_NAMES, SUBTYPE_NAMES } from "#lib/fingerprints/names.ts";
  import PrintCanvas from "#lib/fingerprints/PrintCanvas.svelte";
  import { newSeed } from "#lib/fingerprints/random.ts";
  import type { Print } from "#lib/fingerprints/types.ts";

  let {
    draft,
    prints,
    threshold,
    ondone,
  }: {
    /** The question being edited. Changes are made to it directly. */
    draft: Draft;
    /** Every print drawn so far, by printKey. */
    prints: Record<string, Print>;
    threshold: number;
    ondone: () => void;
  } = $props();

  const uid = $props.id();
  const printKey = (ref: PrintRef) => JSON.stringify(ref);
  const question = $derived(toQuestion(draft));
  const refs = $derived(printsOf(question));
  const drawn = $derived(refs.map((ref) => prints[printKey(ref)] ?? null));
  const main = $derived(drawn[0]);

  /** Which minutiae students will see circled, exactly as the Lab picks them. */
  const circled = $derived(
    question.kind === "minutiae" && question.style === "name" && main
      ? pickCircled(main.answerKey, question.count, question.kinds, question.print.seed)
      : [],
  );

  /** How many minutiae a student could pair up, when a known print is the match. */
  const pairable = $derived.by(() => {
    if (question.kind !== "compare" || !drawn.every(Boolean)) return null;
    const match = question.knowns.findIndex((_, i) => sameFinger(question, i));
    if (match === -1) return null;
    const side = (p: Print) => ({ key: p.answerKey, rotation: p.rotation });
    return matchingMinutiae(side(drawn[0]!), side(drawn[match + 1]!));
  });

  const lineup = $derived(suspectCount(draft) > 1);
</script>

<div class="editor">
  <div class="preview">
    <div class="main-print">
      {#if circled.length}
        <svg class="circles" viewBox="0 0 320 400" aria-hidden="true">
          {#each circled as minutia (minutia.at.x + "," + minutia.at.y)}
            <circle cx={minutia.at.x} cy={minutia.at.y} r="10" />
          {/each}
        </svg>
      {/if}
      <PrintCanvas
        print={main}
        scale={0.75}
        faded={!main}
        label={`${draft.kind === "compare" ? "Crime scene print" : "Print"}: ${SUBTYPE_NAMES[draft.subtype].toLowerCase()}`}
      />
    </div>
    {#if draft.kind === "compare"}<p class="caption">Crime scene print</p>{/if}
    <button type="button" class="btn" onclick={() => reprint(draft)}>
      {draft.kind === "compare" ? "↻ New prints" : "↻ New print"}
    </button>
  </div>

  <div class="settings">
    <fieldset>
      <legend>{draft.kind === "compare" ? "Crime scene print" : "Print"}</legend>
      <label class="row">
        <span>Pattern</span>
        <select bind:value={draft.subtype} onchange={() => (draft.seed = newSeed())}>
          {#each SUBTYPES as option (option)}
            <option value={option}>{SUBTYPE_NAMES[option]}</option>
          {/each}
        </select>
      </label>
      <div class="row">
        <span id="condition-{uid}">Condition</span>
        <div class="chips" role="group" aria-labelledby="condition-{uid}">
          {#each CONDITIONS as [key, name] (key)}
            <label class="chip"><input type="checkbox" bind:checked={draft.condition[key]} />{name}</label>
          {/each}
        </div>
      </div>
    </fieldset>

    {#if draft.kind === "minutiae"}
      <fieldset>
        <legend>What students do</legend>
        <label class="option">
          <input type="radio" value="name" bind:group={draft.style} />
          <span><b>Name the circled minutiae</b> The app circles some, students name each kind.</span>
        </label>
        <label class="option">
          <input type="radio" value="find" bind:group={draft.style} />
          <span><b>Find and label minutiae</b> Students mark minutiae anywhere and name them.</span>
        </label>
        <label class="row">
          <span>How many</span>
          <input class="number" type="number" min={MINUTIAE_COUNT.min} max={MINUTIAE_COUNT.max} bind:value={draft.count} />
        </label>
        {#if draft.style === "name"}
          <details class="kinds">
            <summary>
              Kinds to circle: {draft.kinds.length ? draft.kinds.map((k) => MINUTIA_NAMES[k].toLowerCase()).join(", ") : "any kind"}
            </summary>
            <div class="chips">
              {#each MINUTIA_KINDS as kind (kind)}
                <label class="chip"><input type="checkbox" value={kind} bind:group={draft.kinds} />{MINUTIA_NAMES[kind]}</label>
              {/each}
            </div>
          </details>
          {#if main && circled.length < (question.kind === "minutiae" ? question.count : 0)}
            <p class="warn">This print only has {circled.length} of those to circle. Try a new print or allow more kinds.</p>
          {/if}
        {/if}
      </fieldset>
    {/if}

    {#if draft.kind === "compare" && question.kind === "compare"}
      <fieldset>
        <legend>Known prints</legend>
        <label class="row">
          <span>Compare with</span>
          <select bind:value={draft.suspects}>
            <option value={1}>One known print</option>
            {#each [2, 3, 4, 5, 6] as n (n)}<option value={n}>A lineup of {n} suspects</option>{/each}
          </select>
        </label>
        <label class="row">
          <span>Answer</span>
          {#if lineup}
            <select
              bind:value={
                () => matchIndex(draft),
                (value: number) => {
                  draft.nobodyMatches = value === -1;
                  if (value >= 0) draft.matchAt = value;
                }
              }
            >
              <option value={-1}>Nobody matches</option>
              {#each question.knowns as _, i (i)}<option value={i}>Suspect {i + 1} matches</option>{/each}
            </select>
          {:else}
            <select bind:value={() => (draft.match ? "yes" : "no"), (value: string) => (draft.match = value === "yes")}>
              <option value="yes">A match (the same finger)</option>
              <option value="no">Not a match (a different finger)</option>
            </select>
          {/if}
        </label>
        <label class="row">
          <span>Other fingers</span>
          <select bind:value={draft.knownPattern}>
            <option value="same">Same pattern as the crime scene print (harder)</option>
            <option value="mixed">Mixed patterns (easier)</option>
            {#each SUBTYPES as option (option)}<option value={option}>All {SUBTYPE_NAMES[option].toLowerCase()}s</option>{/each}
          </select>
        </label>
        <ul class="knowns" aria-label="Known prints">
          {#each question.knowns as known, i (i)}
            {@const print = prints[printKey(known)] ?? null}
            <li class:match={sameFinger(question, i)}>
              <PrintCanvas
                {print}
                scale={0.3}
                faded={!print}
                label={`${lineup ? `Suspect ${i + 1}` : "Known print"}: ${SUBTYPE_NAMES[known.settings.subtype].toLowerCase()}`}
              />
              <small>{lineup ? `Suspect ${i + 1}` : "Known print"}{sameFinger(question, i) ? " ✓ match" : ""}</small>
            </li>
          {/each}
        </ul>
        {#if pairable !== null && pairable < threshold}
          <p class="warn">
            Only {pairable} minutiae show in both prints, fewer than the {threshold} students need to call it a match.
            Try new prints, a cleaner crime scene print, or a lower match threshold.
          </p>
        {/if}
      </fieldset>
    {/if}

    <div class="done"><button type="button" class="btn btn-primary" onclick={ondone}>Done</button></div>
  </div>
</div>

<style>
  .editor {
    display: grid;
    grid-template-columns: 200px 1fr;
    gap: 24px;
    padding: 18px;
    background: #f7f8f4;
    border-top: 1px dashed #c9cec5;
  }

  .preview {
    display: grid;
    gap: 10px;
    align-content: start;
  }

  .main-print {
    position: relative;
    border: 1px solid #d5d9d1;
  }

  .circles {
    position: absolute;
    inset: 0;
    z-index: 1;
    width: 100%;
    height: 100%;
  }

  .circles circle {
    fill: none;
    stroke: #1d5fd1;
    stroke-width: 2.5;
  }

  .caption {
    margin: -4px 0 0;
    font: 600 11px var(--mono);
    letter-spacing: 0.08em;
    text-align: center;
    text-transform: uppercase;
  }

  .settings {
    display: grid;
    gap: 18px;
    align-content: start;
    min-width: 0;
  }

  fieldset {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: 8px;
    color: #5d6b60;
    font: 600 10px var(--mono);
    letter-spacing: 0.16em;
    text-transform: uppercase;
  }

  .row {
    display: grid;
    grid-template-columns: 110px 1fr;
    gap: 10px;
    align-items: center;
    font: 600 16px var(--display);
  }

  select,
  .number {
    width: 100%;
    min-width: 0;
    padding: 8px 10px;
    color: var(--ink);
    border: 1px solid #9aa29b;
    background: #fff;
    font: 400 15px var(--serif);
  }

  .number {
    width: 90px;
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
    font: 600 15px var(--display);
    cursor: pointer;
  }

  .chip:has(input:checked) {
    border-color: var(--ink);
    background: #f4f8dc;
  }

  .chip input,
  .option input {
    accent-color: var(--ink);
  }

  .option {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 8px 12px;
    border: 1px solid #d5d9d1;
    background: #fff;
    font-size: 14px;
    cursor: pointer;
  }

  .option:has(input:checked) {
    border-color: var(--ink);
    box-shadow: inset 3px 0 0 var(--acid);
  }

  .option b {
    display: block;
    font: 600 16px var(--display);
  }

  .kinds summary {
    margin-bottom: 8px;
    font: 600 15px var(--display);
    cursor: pointer;
  }

  .knowns {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .knowns li {
    display: grid;
    justify-items: center;
    gap: 4px;
    width: 84px;
    padding: 4px;
    border: 1px solid #d5d9d1;
    background: #fff;
  }

  .knowns li.match {
    border-color: #1b8a3a;
    box-shadow: inset 0 -3px 0 #1b8a3a;
  }

  .knowns small {
    font: 400 11px var(--mono);
  }

  .knowns .match small {
    color: #1b6a32;
    font-weight: 700;
  }

  .warn {
    margin: 0;
    color: #a3221b;
    font-size: 14px;
  }

  .done {
    display: flex;
    justify-content: flex-end;
  }

  @media (max-width: 640px) {
    .editor {
      grid-template-columns: 1fr;
    }

    .preview {
      grid-template-columns: 140px 1fr;
      align-items: start;
    }

    .row {
      grid-template-columns: 1fr;
      gap: 4px;
    }
  }
</style>
