<script lang="ts">
  import { SUBTYPE_NAMES } from "#lib/fingerprints/names.ts";
  import type { PatternSubtype, Point, Print } from "#lib/fingerprints/types.ts";
  import { deltaName, type ClassifyAnswer, type ClassifyResult, type MarkMode } from "./classify.ts";
  import MarkingPlate, { type PlateMark } from "./MarkingPlate.svelte";
  import QuestionActions from "./QuestionActions.svelte";

  interface Props {
    print: Print | null;
    answer: ClassifyAnswer;
    result: ClassifyResult | null;
    /** "Question 2 of 5". */
    position: string;
    solved: boolean;
    hasNext: boolean;
    /** The answer changed, so the last check no longer applies. */
    onedit: () => void;
    oncheck: () => void;
    onnext: () => void;
  }

  let { print, answer, result, position, solved, hasNext, onedit, oncheck, onnext }: Props = $props();

  const SUBTYPES = Object.keys(SUBTYPE_NAMES) as PatternSubtype[];
  let mode = $state<MarkMode>("core");

  const verdict = (right: boolean | undefined): PlateMark["verdict"] => (result ? (right ? "right" : "wrong") : null);
  const marks = $derived<PlateMark[]>([
    ...answer.cores.map((at, i) => ({ at, shape: "circle" as const, name: "core", verdict: verdict(result?.cores[i]) })),
    ...answer.deltas.map((d, i) => ({
      at: d.at,
      shape: "triangle" as const,
      label: deltaName(i),
      name: `delta ${deltaName(i)}`,
      verdict: verdict(result?.deltas[i]?.placed),
    })),
  ]);

  function place(at: Point) {
    if (mode === "core") answer.cores.push(at);
    else answer.deltas.push({ at, ridgeCount: null });
    onedit();
  }

  /** Marks are numbered cores first, then deltas, as `marks` lists them. */
  function remove(index: number) {
    if (index < answer.cores.length) answer.cores.splice(index, 1);
    else answer.deltas.splice(index - answer.cores.length, 1);
    onedit();
  }

  /** C and D switch what the keyboard crosshair marks. */
  function plateKey(key: string) {
    if (key.toLowerCase() === "c") mode = "core";
    else if (key.toLowerCase() === "d") mode = "delta";
    else return false;
    return true;
  }

  const feedback = $derived.by(() => {
    if (!result?.complete) return [];
    const lines: { ok: boolean; text: string }[] = [
      { ok: result.subtypeRight, text: result.subtypeRight ? "The pattern subtype is right." : "The pattern subtype isn't right." },
    ];
    const wrongCores = result.cores.filter((c) => !c).length;
    const wrongDeltas = result.deltas.filter((d) => !d.placed).length;
    const missed = (n: number, what: string) => (n > 1 ? `${n} ${what}s are missing.` : `A ${what} is missing.`);
    const off = (n: number, what: string) => (n > 1 ? `${n} ${what} marks aren't on a ${what}.` : `A ${what} mark isn't on a ${what}.`);
    const before = lines.length;
    if (result.missedCores) lines.push({ ok: false, text: missed(result.missedCores, "core") });
    if (wrongCores) lines.push({ ok: false, text: off(wrongCores, "core") });
    if (result.missedDeltas) lines.push({ ok: false, text: missed(result.missedDeltas, "delta") });
    if (wrongDeltas) lines.push({ ok: false, text: off(wrongDeltas, "delta") });
    if (lines.length === before) lines.push({ ok: true, text: "Every core and delta is marked in the right place." });
    result.deltas.forEach((d, i) => {
      if (d.countRight !== null)
        lines.push({ ok: d.countRight, text: `Delta ${deltaName(i)}: the ridge count ${d.countRight ? "is" : "isn't"} right.` });
    });
    return lines;
  });
</script>

<div class="lab">
  <section class="specimen" aria-label="The print">
    <div class="specimen-label">
      <span>{position}</span>
      <strong>CLASSIFY</strong>
    </div>
    <div class="tools" role="radiogroup" aria-label="What a tap marks">
      <button role="radio" aria-checked={mode === "core"} onclick={() => (mode = "core")} aria-keyshortcuts="C">
        <span class="core-icon" aria-hidden="true"></span> Mark a core
      </button>
      <button role="radio" aria-checked={mode === "delta"} onclick={() => (mode = "delta")} aria-keyshortcuts="D">
        <span class="delta-icon" aria-hidden="true">△</span> Mark a delta
      </button>
    </div>
    <div class="plate">
      <MarkingPlate {print} {marks} placing={mode} onplace={place} onremove={remove} onkey={plateKey} />
      {#if !print}<p class="working" role="status">Developing the print…</p>{/if}
    </div>
    <p class="note centered">
      Tap the print to add a mark; tap a mark to take it away. Drag or pinch to move and zoom.
      <span class="keys">Keyboard: arrows move the crosshair, Enter marks, C or D picks core or delta.</span>
    </p>
  </section>

  <section class="controls" aria-label="Your answer">
    <fieldset>
      <legend>Pattern subtype</legend>
      {#each SUBTYPES as option (option)}
        <label class="choice">
          <input type="radio" name="subtype" value={option} bind:group={answer.subtype} onchange={onedit} />
          <span>{SUBTYPE_NAMES[option]}</span>
        </label>
      {/each}
    </fieldset>

    <fieldset>
      <legend>Ridge count</legend>
      {#if answer.deltas.length === 0}
        <p class="note">No delta marked, so there's no ridge count: <b>N/A</b>.</p>
      {:else}
        <p class="note">
          Count the ridges crossed by a straight line from each delta to the core nearest it. Don't count
          the core or the delta.
        </p>
        {#each answer.deltas as delta, i (i)}
          <label class="count">
            <span>Delta {deltaName(i)}</span>
            <input type="number" min="0" max="60" inputmode="numeric" bind:value={delta.ridgeCount} oninput={onedit} />
          </label>
        {/each}
      {/if}
    </fieldset>

    <QuestionActions
      ready={!!print}
      {result}
      {solved}
      {hasNext}
      incomplete={`Choose a pattern subtype${answer.deltas.length ? " and give a ridge count for every delta" : ""} before checking.`}
      {feedback}
      {oncheck}
      {onnext}
    />
  </section>
</div>
