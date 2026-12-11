<script lang="ts">
  interface Props {
    /** The print is drawn, so the answer can be checked. */
    ready: boolean;
    result: { complete: boolean; correct: boolean } | null;
    solved: boolean;
    hasNext: boolean;
    /** What to say when the student checks before finishing their answer. */
    incomplete: string;
    /** One line per part of the answer, right or wrong. */
    feedback: { ok: boolean; text: string }[];
    oncheck: () => void;
    onnext: () => void;
  }

  let { ready, result, solved, hasNext, incomplete, feedback, oncheck, onnext }: Props = $props();
</script>

<div class="actions">
  <button class="primary-button" onclick={oncheck} disabled={!ready}>CHECK MY ANSWER</button>
  {#if solved && hasNext}
    <button class="secondary-button bench-button" onclick={onnext}>NEXT QUESTION →</button>
  {/if}
</div>

<div class="feedback" role="status">
  {#if result && !result.complete}
    <p class="verdict">{incomplete}</p>
  {:else if result}
    <p class="verdict" class:right={result.correct}>
      {result.correct ? "All right!" : "Not quite. Fix the parts marked in red, then check again."}
    </p>
    <ul>
      {#each feedback as line, i (i)}
        <li class:ok={line.ok}>{line.text}</li>
      {/each}
    </ul>
  {/if}
</div>
