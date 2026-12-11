<script lang="ts">
  import { MINUTIA_NAMES } from "#lib/fingerprints/names.ts";
  import type { Minutia, MinutiaKind, Point, Print } from "#lib/fingerprints/types.ts";
  import type { MinutiaeQuestion } from "./activity.ts";
  import MarkingPlate, { type PlateMark } from "./MarkingPlate.svelte";
  import type { MinutiaeAnswer, MinutiaeResult } from "./minutiae.ts";
  import QuestionActions from "./QuestionActions.svelte";

  interface Props {
    question: MinutiaeQuestion;
    print: Print | null;
    /** The minutiae circled for "name the circled ones" (empty for "find and label"). */
    circled: Minutia[];
    answer: MinutiaeAnswer;
    result: MinutiaeResult | null;
    position: string;
    solved: boolean;
    hasNext: boolean;
    onedit: () => void;
    oncheck: () => void;
    onnext: () => void;
  }

  let { question, print, circled, answer, result, position, solved, hasNext, onedit, oncheck, onnext }: Props = $props();

  const KINDS = Object.keys(MINUTIA_NAMES) as MinutiaKind[];
  const naming = $derived(question.style === "name");

  const verdict = (right: boolean | undefined): PlateMark["verdict"] => (result?.complete ? (right ? "right" : "wrong") : null);
  const marks = $derived<PlateMark[]>(
    naming
      ? circled.map((m, i) => ({ at: m.at, shape: "ring" as const, label: `${i + 1}`, name: `circle ${i + 1}`, verdict: verdict(result?.names?.[i]) }))
      : answer.marks.map((m, i) => ({ at: m.at, shape: "ring" as const, label: `${i + 1}`, name: `mark ${i + 1}`, verdict: verdict(result?.marks?.[i]) })),
  );

  function place(at: Point) {
    answer.marks.push({ at, kind: null });
    onedit();
  }

  function remove(index: number) {
    answer.marks.splice(index, 1);
    onedit();
  }

  function move(index: number, at: Point) {
    answer.marks[index].at = at;
    onedit();
  }

  const feedback = $derived.by(() => {
    if (!result?.complete) return [];
    if (naming) {
      return (result.names ?? []).map((ok, i) => ({
        ok,
        text: `Circle ${i + 1}: ${answer.names[i] ? MINUTIA_NAMES[answer.names[i]!].toLowerCase() : "no name"} is ${ok ? "right" : "not right"}.`,
      }));
    }
    const right = result.found ?? 0;
    const wrong = (result.marks ?? []).filter((m) => !m).length;
    const lines = [{ ok: right >= question.count, text: `${right} of ${question.count} found and named right.` }];
    if (wrong) lines.push({ ok: false, text: wrong > 1 ? `${wrong} marks aren't on a minutia of the kind named.` : "A mark isn't on a minutia of the kind named." });
    return lines;
  });

  const instructions = $derived(
    naming
      ? `Name each circled minutia.`
      : `Find ${question.count} ${question.count === 1 ? "minutia" : "minutiae"} anywhere on the print. Tap to mark each one, then name it.`,
  );
</script>

<div class="lab">
  <section class="specimen" aria-label="The print">
    <div class="specimen-label">
      <span>{position}</span>
      <strong>MINUTIAE</strong>
    </div>
    <p class="note centered instructions">{instructions}</p>
    <div class="plate">
      <MarkingPlate
        {print}
        {marks}
        placing="minutia"
        editable={!naming}
        onplace={place}
        onremove={remove}
        onmove={naming ? undefined : move}
      />
      {#if !print}<p class="working" role="status">Developing the print…</p>{/if}
    </div>
    <p class="note centered">
      {#if naming}
        Zoom in to look closely: use the buttons, the mouse wheel, or pinch. Drag to move around.
      {:else}
        Tap to add a mark; tap a mark to take it away, or drag it to move it. Pinch or use the wheel to zoom.
        <span class="keys">Keyboard: arrows move the crosshair, Enter marks, [ and ] select a mark to move.</span>
      {/if}
    </p>
  </section>

  <section class="controls" aria-label="Your answer">
    <fieldset>
      <legend>{naming ? "Circled minutiae" : `Your marks (${answer.marks.length} of ${question.count})`}</legend>
      {#if naming}
        {#each circled as _, i (i)}
          <label class="kind-row">
            <span class="kind-number">{i + 1}</span>
            <select bind:value={answer.names[i]} onchange={onedit} aria-label={`Circle ${i + 1}`}>
              <option value={null}>Choose a kind…</option>
              {#each KINDS as kind (kind)}<option value={kind}>{MINUTIA_NAMES[kind]}</option>{/each}
            </select>
          </label>
        {/each}
      {:else if answer.marks.length === 0}
        <p class="note">Tap a minutia on the print to mark it.</p>
      {:else}
        {#each answer.marks as mark, i (i)}
          <div class="kind-row">
            <span class="kind-number">{i + 1}</span>
            <select bind:value={mark.kind} onchange={onedit} aria-label={`Mark ${i + 1}`}>
              <option value={null}>Choose a kind…</option>
              {#each KINDS as kind (kind)}<option value={kind}>{MINUTIA_NAMES[kind]}</option>{/each}
            </select>
            <button class="remove-mark" onclick={() => remove(i)} aria-label={`Remove mark ${i + 1}`}>✕</button>
          </div>
        {/each}
      {/if}
    </fieldset>

    <QuestionActions
      ready={!!print && (!naming || circled.length > 0)}
      {result}
      {solved}
      {hasNext}
      incomplete={naming ? "Name every circled minutia before checking." : "Mark at least one minutia and name every mark before checking."}
      {feedback}
      {oncheck}
      {onnext}
    />
  </section>
</div>

<style>
  .instructions {
    margin: 14px 18px 0;
    color: var(--ink);
    font-size: 16px;
  }

  .kind-row {
    display: grid;
    grid-template-columns: 30px 1fr auto;
    gap: 8px;
    align-items: center;
    margin-bottom: 6px;
  }

  .kind-number {
    padding: 3px 0;
    color: var(--paper);
    background: #1d5fd1;
    font: 600 12px var(--mono);
    text-align: center;
  }

  select {
    grid-column: 2;
    padding: 8px;
    border: 1px solid #9aa29b;
    background: #fff;
    font: 400 15px var(--serif);
  }

  .remove-mark {
    width: 34px;
    height: 34px;
    color: #a3221b;
    border: 1px solid #9aa29b;
    background: #fff;
    cursor: pointer;
  }
</style>
