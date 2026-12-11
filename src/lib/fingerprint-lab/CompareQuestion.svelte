<script lang="ts">
  import PrintCanvas from "#lib/fingerprints/PrintCanvas.svelte";
  import type { Point, Print } from "#lib/fingerprints/types.ts";
  import type { CompareQuestion } from "./activity.ts";
  import type { MarkMode } from "./classify.ts";
  import ClassifyFields from "./ClassifyFields.svelte";
  import { classifyFeedback, classifyItems, classifyTodo, placeLandmark, type FeedbackLine, type PlateItem } from "./classifyView.ts";
  import type { CompareAnswer, CompareResult, ExclusionReason } from "./compare.ts";
  import MarkingPlate from "./MarkingPlate.svelte";
  import QuestionActions from "./QuestionActions.svelte";

  interface Props {
    question: CompareQuestion;
    /** The unknown print first, then each known print; null until drawn. */
    prints: (Print | null)[];
    answer: CompareAnswer;
    result: CompareResult | null;
    threshold: number;
    position: string;
    solved: boolean;
    hasNext: boolean;
    onedit: () => void;
    oncheck: () => void;
    onnext: () => void;
  }

  let { question, prints, answer, result, threshold, position, solved, hasNext, onedit, oncheck, onnext }: Props = $props();

  type Tool = MarkMode | "pair" | "overlay";
  let tool = $state<Tool>("core");
  /** Which known print is beside the unknown print (a lineup has several). */
  let shown = $state(0);

  /**
   * The overlay: a see-through copy of the known print laid over the unknown
   * print, moved (in print pixels) and turned (in degrees) to line them up.
   * Only for looking; nothing about it is graded or saved.
   */
  let overlay = $state({ on: false, x: 0, y: 0, angle: 0, opacity: 50 });
  const resetOverlay = () => Object.assign(overlay, { x: 0, y: 0, angle: 0, opacity: 50 });
  function toggleOverlay() {
    overlay.on = !overlay.on;
    if (overlay.on) tool = "overlay";
    else if (tool === "overlay") tool = "pair";
  }

  const lineup = $derived(question.knowns.length > 1);
  /** In a lineup only the unknown print is classified in full. */
  const classifyKnowns = $derived(!lineup);
  const knownName = (i: number) => (lineup ? `Suspect ${i + 1}` : "Known print");
  const work = $derived(answer.knowns[shown]);
  const knownResult = $derived(result?.complete ? result.knowns[shown] : null);

  const REASONS: { value: ExclusionReason; label: string }[] = [
    { value: "subtype", label: "Different pattern subtype" },
    { value: "ridge-count", label: "Different ridge count" },
    { value: "minutia", label: "A minutia that doesn't agree" },
  ];

  /** The pairs' ends on one side, as orange numbered rings. */
  function pairItems(side: "unknown" | "known"): PlateItem[] {
    return work.pairs.flatMap((pair, i) => {
      const at = pair[side];
      if (!at) return [];
      const right = knownResult?.pairs[i];
      return [
        {
          mark: {
            at,
            shape: "ring" as const,
            tone: "pair" as const,
            label: `${i + 1}`,
            name: `matching minutia ${i + 1}`,
            verdict: knownResult && work.verdict === "identification" ? (right ? "right" : "wrong") : null,
          },
          remove: () => removePair(i),
        },
      ];
    });
  }

  const unknownItems = $derived([...classifyItems(answer.unknown, result?.complete ? result.unknown : null, onedit), ...pairItems("unknown")]);
  const knownItems = $derived([
    ...(classifyKnowns ? classifyItems(work.classify, knownResult?.classify ?? null, onedit) : []),
    ...pairItems("known"),
  ]);

  /**
   * A tap with the pair tool marks one end of a pair: it finishes the last pair
   * if that pair still lacks this end, or starts a new one.
   */
  function place(side: "unknown" | "known", at: Point) {
    if (tool === "overlay") return;
    if (tool === "pair") {
      const last = work.pairs.at(-1);
      if (last && !last[side]) last[side] = at;
      else work.pairs.push(side === "unknown" ? { unknown: at, known: null } : { unknown: null, known: at });
    } else if (side === "unknown") placeLandmark(answer.unknown, tool, at);
    else if (classifyKnowns) placeLandmark(work.classify, tool, at);
    else return;
    onedit();
  }

  function removePair(index: number) {
    work.pairs.splice(index, 1);
    onedit();
  }

  /** C, D and M switch what the keyboard crosshair marks. */
  function plateKey(key: string) {
    const lower = key.toLowerCase();
    if (lower === "o") {
      toggleOverlay();
      return true;
    }
    const picked = ({ c: "core", d: "delta", m: "pair" } as const)[lower];
    if (!picked) return false;
    tool = picked;
    return true;
  }

  const pairsMade = $derived(work.pairs.filter((p) => p.unknown && p.known).length);
  const placing = $derived(tool === "pair" ? "matching minutia" : tool === "overlay" ? "nothing (moving the overlay)" : tool);
  const knownTool = $derived(tool === "pair" || (classifyKnowns && tool !== "overlay"));

  const feedback = $derived.by((): FeedbackLine[] => {
    if (!result?.complete) return [];
    const lines = classifyFeedback(result.unknown, lineup || classifyKnowns ? "the unknown print" : "");
    result.knowns.forEach((known, i) => {
      const name = knownName(i).toLowerCase().replace(/^known/, "the known");
      if (known.classify) lines.push(...classifyFeedback(known.classify, name));
      const verdict = answer.knowns[i].verdict;
      if (!known.verdictRight) {
        lines.push({ ok: false, text: `${knownName(i)}: ${verdict === "identification" ? "an identification" : "an exclusion"} isn't the right conclusion.` });
        return;
      }
      if (verdict === "identification") {
        const wrong = known.pairs.filter((p) => !p).length;
        lines.push({
          ok: known.goodPairs >= threshold,
          text: `${knownName(i)}: ${known.goodPairs} of the ${threshold} matching minutiae needed are right.`,
        });
        if (wrong)
          lines.push({ ok: false, text: wrong > 1 ? `${wrong} pairs don't join the same minutia in both prints.` : "A pair doesn't join the same minutia in both prints." });
      } else {
        lines.push({
          ok: !!known.reasonRight,
          text: known.reasonRight
            ? `${knownName(i)}: an exclusion, and the reason holds.`
            : `${knownName(i)}: it is an exclusion, but that reason isn't true for these two prints.`,
        });
      }
    });
    return lines;
  });

  const todo = $derived(
    [
      classifyTodo(answer.unknown) + (classifyKnowns ? " for both prints" : " for the unknown print"),
      lineup ? "reach a conclusion for every suspect" : "choose identification or exclusion",
      "back it up with matching minutiae or a reason",
    ].join(", "),
  );
</script>

<div class="compare">
  <section class="specimen" aria-label="The prints">
    <div class="specimen-label">
      <span>{position}</span>
      <strong>COMPARE</strong>
    </div>

    <div class="tools" role="radiogroup" aria-label="What a tap marks">
      <button role="radio" aria-checked={tool === "core"} onclick={() => (tool = "core")} aria-keyshortcuts="C">
        <span class="core-icon" aria-hidden="true"></span> Mark a core
      </button>
      <button role="radio" aria-checked={tool === "delta"} onclick={() => (tool = "delta")} aria-keyshortcuts="D">
        <span class="delta-icon" aria-hidden="true">△</span> Mark a delta
      </button>
      <button role="radio" aria-checked={tool === "pair"} onclick={() => (tool = "pair")} aria-keyshortcuts="M">
        <span class="pair-icon" aria-hidden="true"></span> Mark matching minutiae
      </button>
      {#if overlay.on}
        <button role="radio" aria-checked={tool === "overlay"} onclick={() => (tool = "overlay")}>
          <span class="overlay-icon" aria-hidden="true"></span> Move the overlay
        </button>
      {/if}
    </div>

    {#if lineup}
      <div class="suspects" role="tablist" aria-label="Suspects">
        {#each question.knowns as _, i (i)}
          <button role="tab" aria-selected={i === shown} onclick={() => (shown = i)}>
            Suspect {i + 1}
            {#if answer.knowns[i].verdict}<small>{answer.knowns[i].verdict === "identification" ? "· identification" : "· exclusion"}</small>{/if}
          </button>
        {/each}
      </div>
    {/if}

    <div class="pair-of-plates">
      <figure>
        <figcaption>Unknown print <small>from the crime scene</small></figcaption>
        <div class="plate">
          <MarkingPlate
            print={prints[0]}
            marks={unknownItems.map((item) => item.mark)}
            {placing}
            editable={tool !== "overlay"}
            onplace={(at) => place("unknown", at)}
            onremove={(i) => unknownItems[i].remove()}
            onkey={plateKey}
            ondragby={overlay.on && tool === "overlay"
              ? (by) => {
                  overlay.x += by.x;
                  overlay.y += by.y;
                }
              : undefined}
          >
            {#snippet over()}
              {#if overlay.on && prints[shown + 1]}
                <div
                  class="overlay"
                  style:transform={`translate(${(overlay.x / 320) * 100}%, ${(overlay.y / 400) * 100}%) rotate(${overlay.angle}deg)`}
                  style:opacity={overlay.opacity / 100}
                >
                  <PrintCanvas print={prints[shown + 1]} scale={4} label={`${knownName(shown)}, laid over the unknown print`} />
                </div>
              {/if}
            {/snippet}
          </MarkingPlate>
          {#if !prints[0]}<p class="working" role="status">Developing the print…</p>{/if}
        </div>
      </figure>
      <figure>
        <figcaption>{knownName(shown)} <small>inked on a card</small></figcaption>
        <div class="plate">
          {#key shown}
            <MarkingPlate
              print={prints[shown + 1]}
              marks={knownItems.map((item) => item.mark)}
              placing={knownTool ? placing : "matching minutia"}
              editable={knownTool}
              onplace={(at) => place("known", at)}
              onremove={(i) => knownItems[i].remove()}
              onkey={plateKey}
            />
          {/key}
          {#if !prints[shown + 1]}<p class="working" role="status">Developing the print…</p>{/if}
        </div>
      </figure>
    </div>
    <div class="overlay-controls">
      <button class="small-button" aria-pressed={overlay.on} onclick={toggleOverlay} aria-keyshortcuts="O" disabled={!prints[shown + 1]}>
        {overlay.on ? "Take the overlay away" : `Lay ${lineup ? `suspect ${shown + 1}` : "the known print"} over the unknown print`}
      </button>
      {#if overlay.on}
        <label class="slider">
          <span>Turn {Math.round(overlay.angle)}°</span>
          <input type="range" min="-180" max="180" bind:value={overlay.angle} />
        </label>
        <label class="slider">
          <span>See-through {100 - overlay.opacity}%</span>
          <input type="range" min="10" max="90" bind:value={overlay.opacity} aria-label="Darkness of the overlay" />
        </label>
        <label class="slider">
          <span>Left–right</span>
          <input type="range" min="-200" max="200" step="1" bind:value={overlay.x} />
        </label>
        <label class="slider">
          <span>Up–down</span>
          <input type="range" min="-200" max="200" step="1" bind:value={overlay.y} />
        </label>
        <button class="small-button" onclick={resetOverlay}>Reset overlay</button>
      {/if}
    </div>

    <p class="note centered">
      {#if tool === "overlay"}
        Drag the unknown print to slide the overlay; use the sliders to turn it and make it lighter or darker. The
        overlay is only for looking: it isn't marked.
      {:else if tool === "pair"}
        Tap a minutia on one print, then the same minutia on the other, to mark a matching pair. Tap a ring to take
        its pair away.
      {:else if !classifyKnowns}
        Mark the cores and deltas on the unknown print. Choose "Mark matching minutiae" to mark pairs.
      {:else}
        Tap a print to add a mark; tap a mark to take it away. Drag or pinch to move and zoom.
      {/if}
      <span class="keys">Keyboard: arrows move the crosshair, Enter marks, C, D or M picks core, delta or matching minutiae, O lays the overlay.</span>
    </p>
  </section>

  <section class="controls answer" aria-label="Your answer">
    <div class="column">
      <ClassifyFields answer={answer.unknown} group="unknown-subtype" heading="Unknown print: " {onedit} />
    </div>
    {#if classifyKnowns}
      <div class="column">
        <ClassifyFields answer={work.classify} group="known-subtype" heading="Known print: " {onedit} />
      </div>
    {/if}
    <div class="column">
      <fieldset>
        <legend>{lineup ? `Suspect ${shown + 1}: conclusion` : "Conclusion"}</legend>
        <label class="choice">
          <input type="radio" name="verdict-{shown}" value="identification" bind:group={work.verdict} onchange={onedit} />
          <span>Identification <small>(the same finger)</small></span>
        </label>
        <label class="choice">
          <input type="radio" name="verdict-{shown}" value="exclusion" bind:group={work.verdict} onchange={onedit} />
          <span>Exclusion <small>(a different finger)</small></span>
        </label>
      </fieldset>

      {#if work.verdict === "identification"}
        <fieldset>
          <legend>Matching minutiae: {pairsMade} of {threshold}</legend>
          {#if work.pairs.length === 0}
            <p class="note">
              Choose "Mark matching minutiae", then tap the same minutia on both prints. Mark {threshold} pairs to call
              it an identification.
            </p>
          {:else}
            <ol class="pairs">
              {#each work.pairs as pair, i (i)}
                <li>
                  <span class="pair-number">{i + 1}</span>
                  <span>{pair.unknown && pair.known ? "Marked on both prints" : `Now mark it on the ${pair.unknown ? "known" : "unknown"} print`}</span>
                  <button class="remove-pair" onclick={() => removePair(i)} aria-label={`Remove pair ${i + 1}`}>✕</button>
                </li>
              {/each}
            </ol>
          {/if}
        </fieldset>
      {:else if work.verdict === "exclusion"}
        <fieldset>
          <legend>Why they differ</legend>
          {#each REASONS as reason (reason.value)}
            <label class="choice">
              <input type="radio" name="reason-{shown}" value={reason.value} bind:group={work.reason} onchange={onedit} />
              <span>{reason.label}</span>
            </label>
          {/each}
        </fieldset>
      {/if}

      <QuestionActions
        ready={prints.every(Boolean)}
        {result}
        {solved}
        {hasNext}
        incomplete={`Before checking: ${todo}.`}
        {feedback}
        {oncheck}
        {onnext}
      />
    </div>
  </section>
</div>

<style>
  .compare {
    display: grid;
    gap: 22px;
    max-width: 1080px;
    margin: 0 auto;
  }

  .pair-of-plates {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    padding: 0 18px;
  }

  figure {
    margin: 0;
  }

  figcaption {
    margin-bottom: 6px;
    font: 600 16px var(--display);
  }

  figcaption small {
    color: #5d665f;
    font: 400 13px var(--serif);
  }

  .plate {
    position: relative;
    max-width: 440px;
    margin: 0 auto;
  }

  .specimen > .note {
    margin: 12px 18px 16px;
  }

  .suspects {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0 18px 14px;
  }

  .suspects button {
    padding: 8px 12px;
    color: var(--ink);
    border: 1px solid #9aa29b;
    background: #fff;
    font: 600 14px var(--display);
    cursor: pointer;
  }

  .suspects button[aria-selected="true"] {
    color: var(--paper);
    border-color: var(--ink);
    background: var(--ink);
  }

  .suspects small {
    font-weight: 400;
  }

  .overlay {
    position: absolute;
    inset: 0;
    transform-origin: 50% 49%;
    mix-blend-mode: multiply;
    pointer-events: none;
  }

  .overlay :global(canvas) {
    /* White stays white; dark ridges turn red, to tell them from the print below. */
    filter: invert(1) sepia(1) saturate(8) hue-rotate(120deg) invert(1);
  }

  .overlay-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 18px;
    align-items: end;
    margin: 14px 18px 0;
  }

  .slider {
    display: grid;
    gap: 2px;
    min-width: 150px;
    font: 600 13px var(--display);
  }

  .overlay-icon {
    display: inline-block;
    width: 12px;
    height: 12px;
    border: 2px dashed #8a4b0f;
  }

  .pair-icon {
    display: inline-block;
    width: 12px;
    height: 12px;
    border: 2px solid #c2410c;
    border-radius: 50%;
  }

  .answer {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 10px 26px;
    align-items: start;
  }

  .choice small {
    color: #5d665f;
  }

  .pairs {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .pairs li {
    display: grid;
    grid-template-columns: 30px 1fr auto;
    gap: 8px;
    align-items: center;
    margin-bottom: 6px;
    font-size: 15px;
  }

  .pair-number {
    padding: 3px 0;
    color: #fff;
    background: #c2410c;
    font: 600 12px var(--mono);
    text-align: center;
  }

  .remove-pair {
    width: 32px;
    height: 32px;
    color: #a3221b;
    border: 1px solid #9aa29b;
    background: #fff;
    cursor: pointer;
  }

  @media (max-width: 700px) {
    .pair-of-plates {
      grid-template-columns: 1fr;
    }
  }
</style>
