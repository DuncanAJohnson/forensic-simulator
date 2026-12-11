<script lang="ts">
  import { MINUTIA_NAMES, SUBTYPE_NAMES } from "#lib/fingerprints/names.ts";
  import type { Activity } from "./activity.ts";
  import type { Attempt, QuestionWork } from "./attempt.ts";
  import { deltaName, type ClassifyAnswer, type ClassifyResult } from "./classify.ts";
  import type { MinutiaeAnswer, MinutiaeResult } from "./minutiae.ts";

  interface Props {
    activity: Activity;
    attempt: Attempt;
    onback: () => void;
  }

  let { activity, attempt, onback }: Props = $props();

  const total = $derived(attempt.work.length);
  const firstTry = $derived(attempt.work.filter((w) => w.solved && w.tries === 1).length);
  const finished = $derived(attempt.work.filter((w) => w.solved).length);
  const date = $derived(
    new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }),
  );

  function status(work: QuestionWork) {
    if (work.solved && work.tries === 1) return "Right on the first try";
    if (work.solved) return `Right after ${work.tries} tries`;
    if (work.tries > 0) return `Not finished (${work.tries} ${work.tries === 1 ? "try" : "tries"})`;
    return "Not tried";
  }

  /** The first wrong answer, line by line, each marked right or wrong. */
  function wrongLines(work: QuestionWork, index: number) {
    if (!work.firstWrong) return [];
    const question = activity.questions[index];
    if (question.kind === "minutiae") {
      const answer = work.firstWrong.answer as MinutiaeAnswer;
      const result = work.firstWrong.result as MinutiaeResult;
      const named = (kind: string | null) => (kind ? MINUTIA_NAMES[kind as keyof typeof MINUTIA_NAMES] : "no name");
      if (question.style === "name")
        return (result.names ?? []).map((ok, i) => ({ ok, text: `Circle ${i + 1}: ${named(answer.names[i])}` }));
      return [
        ...answer.marks.map((m, i) => ({ ok: !!result.marks?.[i], text: `Mark ${i + 1}: ${named(m.kind)}` })),
        { ok: (result.found ?? 0) >= question.count, text: `Found ${result.found ?? 0} of ${question.count}` },
      ];
    }
    const answer = work.firstWrong.answer as ClassifyAnswer;
    const result = work.firstWrong.result as ClassifyResult;
    const lines: { ok: boolean; text: string }[] = [];
    lines.push({
      ok: result.subtypeRight,
      text: `Pattern subtype: ${answer.subtype ? SUBTYPE_NAMES[answer.subtype] : "none chosen"}`,
    });
    const coresOn = result.cores.filter(Boolean).length;
    lines.push({
      ok: result.missedCores === 0 && coresOn === result.cores.length,
      text: `Cores: ${result.cores.length} marked, ${coresOn} on a core${result.missedCores ? `, ${result.missedCores} missed` : ""}`,
    });
    const deltasOn = result.deltas.filter((d) => d.placed).length;
    lines.push({
      ok: result.missedDeltas === 0 && deltasOn === result.deltas.length,
      text: `Deltas: ${result.deltas.length} marked, ${deltasOn} on a delta${result.missedDeltas ? `, ${result.missedDeltas} missed` : ""}`,
    });
    if (answer.deltas.length === 0) {
      lines.push({ ok: result.missedDeltas === 0, text: "Ridge count: N/A" });
    }
    answer.deltas.forEach((delta: ClassifyAnswer["deltas"][number], i: number) => {
      const judged = result.deltas[i].countRight;
      lines.push({
        ok: judged === true,
        text: `Ridge count to delta ${deltaName(i)}: ${delta.ridgeCount}${judged === null ? " (delta not on a delta)" : ""}`,
      });
    });
    return lines;
  }
</script>

<article class="report report-page">
  <header class="report-head">
    <p class="eyebrow">Fingerprint Lab · Practice report</p>
    <h1 tabindex="-1">{activity.title.toUpperCase()}</h1>
    <dl class="facts">
      <div><dt>Name</dt><dd>{attempt.name}</dd></div>
      <div><dt>Date</dt><dd>{date}</dd></div>
      <div><dt>Right on the first try</dt><dd>{firstTry} of {total}</dd></div>
      <div><dt>Finished</dt><dd>{finished} of {total}</dd></div>
    </dl>
  </header>

  <ol class="rows">
    {#each attempt.work as work, i (i)}
      <li class="result-row">
        <div class="row-head">
          <span class="number">Q{i + 1}</span>
          <span class="kind">
            {#if activity.questions[i].kind === "classify"}Classify{:else if activity.questions[i].style === "name"}Minutiae: name the circled ones{:else}Minutiae: find and label{/if}
          </span>
          <span class="status" class:good={work.solved && work.tries === 1} class:bad={!work.solved}>{status(work)}</span>
        </div>
        {#if work.firstWrong}
          <p class="first-wrong">First wrong answer:</p>
          <ul>
            {#each wrongLines(work, i) as line, j (j)}
              <li class:ok={line.ok}>{line.text}</li>
            {/each}
          </ul>
        {/if}
      </li>
    {/each}
  </ol>

  <div class="report-actions">
    <button class="secondary-button bench-button" onclick={onback}>← BACK TO THE PRINTS</button>
    <button class="primary-button" onclick={() => window.print()}>PRINT OR SAVE AS PDF</button>
  </div>
</article>

<style>
  .report {
    max-width: 760px;
    margin: 0 auto;
    padding: 32px clamp(20px, 4vw, 44px);
    background: #fff;
    border: 1px solid #c9cec5;
  }

  .report-head .eyebrow {
    color: #5d6b60;
  }

  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
    margin: 18px 0 0;
    padding: 14px 0;
    border-top: 2px solid var(--ink);
    border-bottom: 1px solid #c9cec5;
  }

  .facts dt {
    color: #5d6b60;
    font: 600 10px var(--mono);
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .facts dd {
    margin: 4px 0 0;
    font: 700 20px var(--display);
  }

  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .result-row {
    padding: 14px 0;
    border-bottom: 1px solid #e1e4dd;
  }

  .row-head {
    display: flex;
    gap: 12px;
    align-items: baseline;
  }

  .number {
    padding: 2px 6px;
    color: var(--paper);
    background: var(--ink);
    font: 600 11px var(--mono);
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  .kind {
    font: 700 18px var(--display);
  }

  .status {
    margin-left: auto;
    font: 600 15px var(--display);
  }

  .status.good {
    color: #1b6a32;
  }

  .status.bad {
    color: #a3221b;
  }

  .first-wrong {
    margin: 10px 0 4px;
    color: #5d6b60;
    font-size: 14px;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 15px;
    line-height: 1.5;
  }

  ul li::before {
    display: inline-block;
    width: 22px;
    color: #d62828;
    font-weight: 700;
    content: "✗";
  }

  ul li.ok::before {
    color: #1b8a3a;
    content: "✓";
  }

  .report-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: space-between;
    margin-top: 24px;
  }

  @media print {
    .report {
      border: 0;
    }
  }
</style>
