<script lang="ts">
  import type { Point, Print } from "#lib/fingerprints/types.ts";
  import type { ClassifyAnswer, ClassifyResult, MarkMode } from "./classify.ts";
  import ClassifyFields from "./ClassifyFields.svelte";
  import { classifyFeedback, classifyItems, classifyTodo, placeLandmark } from "./classifyView.ts";
  import MarkingPlate from "./MarkingPlate.svelte";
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

  let mode = $state<MarkMode>("core");
  const items = $derived(classifyItems(answer, result, onedit));

  function place(at: Point) {
    placeLandmark(answer, mode, at);
    onedit();
  }

  /** C and D switch what the keyboard crosshair marks. */
  function plateKey(key: string) {
    if (key.toLowerCase() === "c") mode = "core";
    else if (key.toLowerCase() === "d") mode = "delta";
    else return false;
    return true;
  }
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
      <MarkingPlate
        {print}
        marks={items.map((item) => item.mark)}
        placing={mode}
        onplace={place}
        onremove={(i) => items[i].remove()}
        onkey={plateKey}
      />
      {#if !print}<p class="working" role="status">Developing the print…</p>{/if}
    </div>
    <p class="note centered">
      Tap the print to add a mark; tap a mark to take it away. Drag or pinch to move and zoom.
      <span class="keys">Keyboard: arrows move the crosshair, Enter marks, C or D picks core or delta.</span>
    </p>
  </section>

  <section class="controls" aria-label="Your answer">
    <ClassifyFields {answer} group="subtype" {onedit} />

    <QuestionActions
      ready={!!print}
      {result}
      {solved}
      {hasNext}
      incomplete={`Please ${classifyTodo(answer)} before checking.`}
      feedback={result?.complete ? classifyFeedback(result) : []}
      {oncheck}
      {onnext}
    />
  </section>
</div>
