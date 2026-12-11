<script lang="ts">
  import { SUBTYPE_NAMES } from "#lib/fingerprints/names.ts";
  import type { PatternSubtype } from "#lib/fingerprints/types.ts";
  import { deltaName, type ClassifyAnswer } from "./classify.ts";

  interface Props {
    answer: ClassifyAnswer;
    /** Names the radio group, so two prints on one screen don't share it. */
    group: string;
    /** E.g. "Unknown print: " before each legend; empty for a single print. */
    heading?: string;
    onedit: () => void;
  }

  let { answer, group, heading = "", onedit }: Props = $props();

  const SUBTYPES = Object.keys(SUBTYPE_NAMES) as PatternSubtype[];
</script>

<fieldset>
  <legend>{heading}Pattern subtype</legend>
  {#each SUBTYPES as option (option)}
    <label class="choice">
      <input type="radio" name={group} value={option} bind:group={answer.subtype} onchange={onedit} />
      <span>{SUBTYPE_NAMES[option]}</span>
    </label>
  {/each}
</fieldset>

<fieldset>
  <legend>{heading}Ridge count</legend>
  {#if answer.deltas.length === 0}
    <p class="note">No delta marked, so there's no ridge count: <b>N/A</b>.</p>
  {:else}
    <p class="note">
      Count the ridges crossed by a straight line from each delta to the core nearest it. Don't count the
      core or the delta.
    </p>
    {#each answer.deltas as delta, i (i)}
      <label class="count">
        <span>Delta {deltaName(i)}</span>
        <input type="number" min="0" max="60" inputmode="numeric" bind:value={delta.ridgeCount} oninput={onedit} />
      </label>
    {/each}
  {/if}
</fieldset>
