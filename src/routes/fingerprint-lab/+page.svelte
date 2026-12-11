<script lang="ts">
  import { untrack } from "svelte";
  import TopBar from "#lib/components/TopBar.svelte";
  import type { Activity } from "#lib/fingerprint-lab/activity.ts";
  import { checkClassify, deltaName, type ClassifyResult, type MarkMode } from "#lib/fingerprint-lab/classify.ts";
  import {
    loadAttempt,
    NAME_KEY,
    recordCheck,
    saveAttempt,
    startAttempt,
    type Attempt,
  } from "#lib/fingerprint-lab/attempt.ts";
  import { decodeActivity } from "#lib/fingerprint-lab/link.ts";
  import PracticeReport from "#lib/fingerprint-lab/PracticeReport.svelte";
  import MarkingPlate, { type PlateMark } from "#lib/fingerprint-lab/MarkingPlate.svelte";
  import "#lib/fingerprints/bench.css";
  import { makePrint } from "#lib/fingerprints/makePrint.ts";
  import { SUBTYPE_NAMES } from "#lib/fingerprints/names.ts";
  import type { PatternSubtype, Point, Print } from "#lib/fingerprints/types.ts";

  const description =
    "Classify fingerprints, mark cores and deltas, and count ridges in an activity from your teacher.";
  const SUBTYPES = Object.keys(SUBTYPE_NAMES) as PatternSubtype[];

  /** Where the page is: reading the link, a broken link, or an activity to work on. */
  let activity = $state.raw<Activity | null | "loading">("loading");
  /** The link's code, which names this activity's saved attempt. */
  let code = "";
  let attempt = $state<Attempt | null>(null);
  let name = $state("");
  let view = $state<"work" | "report">("work");
  let results = $state<(ClassifyResult | null)[]>([]);
  let current = $state(0);
  let mode = $state<MarkMode>("core");
  let prints = $state<(Print | null)[]>([]);

  function open() {
    code = window.location.hash.slice(1);
    const opened = decodeActivity(code);
    activity = opened;
    if (!opened) return;
    const count = opened.questions.length;
    attempt = loadAttempt(localStorage, code, count);
    name = attempt?.name ?? localStorage.getItem(NAME_KEY) ?? "";
    results = Array(count).fill(null);
    prints = Array(count).fill(null);
    current = attempt ? Math.max(0, attempt.work.findIndex((w) => !w.solved)) : 0;
    view = "work";
    // Draw the prints one after another, in order, in the background.
    opened.questions.forEach((question, i) =>
      makePrint(question.print.settings, question.print.seed).then((print) => {
        prints[i] = print;
      }),
    );
  }

  // Open the link once the page is in the browser. `untrack` stops this from
  // re-running (and starting over) every time the state that open() reads changes.
  $effect(() => {
    untrack(open);
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  });

  // Keep the attempt on this device after every change, so a reload loses nothing.
  $effect(() => {
    if (attempt) saveAttempt(localStorage, code, $state.snapshot(attempt));
  });

  function start(event: SubmitEvent) {
    event.preventDefault();
    if (!activity || activity === "loading" || !name.trim()) return;
    try {
      localStorage.setItem(NAME_KEY, name.trim());
    } catch {
      // The name just won't be filled in next time.
    }
    attempt = startAttempt(name.trim(), activity.questions.length);
  }

  const answer = $derived(attempt?.answers[current]);
  const result = $derived(results[current]);
  const print = $derived(prints[current]);
  const questionCount = $derived(activity && activity !== "loading" ? activity.questions.length : 0);
  const solved = (i: number) => attempt?.work[i].solved ?? false;
  const allSolved = $derived(!!attempt && attempt.work.every((w) => w.solved));

  /** Any change to the answer clears the last check, ready to check again. */
  const edited = () => (results[current] = null);

  function check() {
    if (!print || !attempt || !answer) return;
    const given = $state.snapshot(answer);
    const checked = checkClassify(print.answerKey, given);
    results[current] = checked;
    attempt = recordCheck($state.snapshot(attempt), current, given, checked);
  }

  const verdict = (right: boolean | undefined): PlateMark["verdict"] => (result ? (right ? "right" : "wrong") : null);
  const marks = $derived<PlateMark[]>(
    answer
      ? [
          ...answer.cores.map((at, i) => ({
            at,
            shape: "circle" as const,
            name: "core",
            verdict: verdict(result?.cores[i]),
          })),
          ...answer.deltas.map((d, i) => ({
            at: d.at,
            shape: "triangle" as const,
            label: deltaName(i),
            name: `delta ${deltaName(i)}`,
            verdict: verdict(result?.deltas[i]?.placed),
          })),
        ]
      : [],
  );

  function place(at: Point) {
    if (!answer) return;
    if (mode === "core") answer.cores.push(at);
    else answer.deltas.push({ at, ridgeCount: null });
    edited();
  }

  /** Marks are numbered cores first, then deltas, as `marks` lists them. */
  function removeMark(index: number) {
    if (!answer) return;
    if (index < answer.cores.length) answer.cores.splice(index, 1);
    else answer.deltas.splice(index - answer.cores.length, 1);
    edited();
  }

  /** C and D switch what the keyboard crosshair marks. */
  function plateKey(key: string) {
    if (key === "c" || key === "C") mode = "core";
    else if (key === "d" || key === "D") mode = "delta";
    else return false;
    return true;
  }

  function go(index: number) {
    current = index;
    mode = "core";
    view = "work";
  }

  const subtypeLine = (r: ClassifyResult) =>
    r.subtypeRight ? "The pattern subtype is right." : "The pattern subtype isn't right.";
  const markLines = (r: ClassifyResult) => {
    const lines: { ok: boolean; text: string }[] = [];
    const wrongCores = r.cores.filter((c) => !c).length;
    const wrongDeltas = r.deltas.filter((d) => !d.placed).length;
    if (r.missedCores) lines.push({ ok: false, text: r.missedCores > 1 ? `${r.missedCores} cores are missing.` : "A core is missing." });
    if (wrongCores) lines.push({ ok: false, text: wrongCores > 1 ? `${wrongCores} core marks aren't on a core.` : "A core mark isn't on a core." });
    if (r.missedDeltas) lines.push({ ok: false, text: r.missedDeltas > 1 ? `${r.missedDeltas} deltas are missing.` : "A delta is missing." });
    if (wrongDeltas) lines.push({ ok: false, text: wrongDeltas > 1 ? `${wrongDeltas} delta marks aren't on a delta.` : "A delta mark isn't on a delta." });
    if (!lines.length) lines.push({ ok: true, text: "Every core and delta is marked in the right place." });
    r.deltas.forEach((d, i) => {
      if (d.countRight === true) lines.push({ ok: true, text: `Delta ${deltaName(i)}: the ridge count is right.` });
      if (d.countRight === false) lines.push({ ok: false, text: `Delta ${deltaName(i)}: the ridge count isn't right.` });
    });
    return lines;
  };
</script>

<svelte:head>
  <title>Fingerprint Lab | Forensic Simulator</title>
  <meta name="description" content={description} />
  <meta property="og:title" content="Fingerprint Lab | Forensic Simulator" />
  <meta property="og:description" content={description} />
</svelte:head>

<TopBar back={{ href: "/", label: "← ALL SIMULATIONS" }} />

<main class="bench">
  {#if activity === "loading"}
    <p class="note centered">Opening the activity…</p>
  {:else if activity === null}
    <header class="bench-heading">
      <p class="eyebrow">For students</p>
      <h1 tabindex="-1">FINGERPRINT LAB</h1>
      <p class="lead">
        To start, open the link your teacher gave you. This page needs the whole link, including the
        long part after the <b>#</b>. If you copied it, check nothing was cut off.
      </p>
    </header>
  {:else if !attempt}
    <header class="bench-heading">
      <p class="eyebrow">Fingerprint Lab</p>
      <h1 tabindex="-1">{activity.title.toUpperCase()}</h1>
      <p class="lead">
        {questionCount} {questionCount === 1 ? "print" : "prints"} to classify. Check each answer as
        you go and try again as often as you like. At the end you can print a practice report to hand in.
      </p>
    </header>
    <form class="controls start" onsubmit={start}>
      <label class="field">
        <span>Your name</span>
        <input type="text" bind:value={name} autocomplete="name" maxlength="60" required />
      </label>
      <p class="note">Your name goes on your practice report. It stays on this device.</p>
      <button class="primary-button" disabled={!name.trim()}>START <b>→</b></button>
    </form>
  {:else if view === "report"}
    <PracticeReport activity={activity} {attempt} onback={() => (view = "work")} />
  {:else if answer}
    <header class="bench-heading">
      <p class="eyebrow">Fingerprint Lab · {attempt.name}</p>
      <h1 tabindex="-1">{activity.title.toUpperCase()}</h1>
    </header>

    <nav class="question-nav" aria-label="Questions">
      {#each activity.questions as _, i (i)}
        <button
          class:solved={solved(i)}
          aria-current={i === current ? "step" : undefined}
          aria-label={`Question ${i + 1}${solved(i) ? ", done" : ""}`}
          onclick={() => go(i)}>{solved(i) ? "✓" : i + 1}</button
        >
      {/each}
      <button class="report-link" onclick={() => (view = "report")}>Practice report</button>
    </nav>

    {#if allSolved}
      <div class="done-banner" role="status">
        <p><b>All done!</b> Every print is classified. Print your practice report to hand in.</p>
        <button class="primary-button" onclick={() => (view = "report")}>SEE MY REPORT <b>→</b></button>
      </div>
    {/if}

    <div class="lab">
      <section class="specimen" aria-label="The print">
        <div class="specimen-label">
          <span>QUESTION {current + 1} OF {questionCount}</span>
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
          <MarkingPlate {print} {marks} placing={mode} onplace={place} onremove={removeMark} onkey={plateKey} />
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
              <input type="radio" name="subtype-{current}" value={option} bind:group={attempt.answers[current].subtype} onchange={edited} />
              <span>{SUBTYPE_NAMES[option]}</span>
            </label>
          {/each}
        </fieldset>

        <fieldset>
          <legend>Ridge count</legend>
          {#if answer.deltas.length === 0}
            <p class="note">No delta marked, so there's no ridge count: <b>N/A</b>.</p>
          {:else}
            <p class="note">Count the ridges crossed by a straight line from each delta to the core nearest it. Don't count the core or the delta.</p>
            {#each answer.deltas as delta, i (i)}
              <label class="count">
                <span>Delta {deltaName(i)}</span>
                <input type="number" min="0" max="60" inputmode="numeric" bind:value={delta.ridgeCount} oninput={edited} />
              </label>
            {/each}
          {/if}
        </fieldset>

        <div class="actions">
          <button class="primary-button" onclick={check} disabled={!print}>CHECK MY ANSWER</button>
          {#if solved(current) && current < questionCount - 1}
            <button class="secondary-button bench-button" onclick={() => go(current + 1)}>NEXT QUESTION →</button>
          {/if}
        </div>

        <div class="feedback" role="status">
          {#if result && !result.complete}
            <p class="verdict">
              Choose a pattern subtype{answer.deltas.length ? " and give a ridge count for every delta" : ""} before checking.
            </p>
          {:else if result}
            <p class="verdict" class:right={result.correct}>
              {result.correct ? "All right!" : "Not quite. Fix the parts marked in red, then check again."}
            </p>
            <ul>
              <li class:ok={result.subtypeRight}>{subtypeLine(result)}</li>
              {#each markLines(result) as line, i (i)}
                <li class:ok={line.ok}>{line.text}</li>
              {/each}
            </ul>
          {/if}
        </div>
      </section>
    </div>
  {/if}
</main>

<style>
  .centered {
    text-align: center;
  }

  .question-nav {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    max-width: 1080px;
    margin: 0 auto 18px;
  }

  .question-nav button {
    min-width: 40px;
    height: 40px;
    color: var(--ink);
    border: 1px solid #9aa29b;
    background: #fff;
    font: 600 13px var(--mono);
    cursor: pointer;
  }

  .question-nav .report-link {
    margin-left: auto;
    padding: 0 14px;
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .start {
    max-width: 420px;
    margin: 0 auto;
  }

  .field {
    display: grid;
    gap: 6px;
    margin-bottom: 4px;
    font: 600 17px var(--display);
  }

  .field input {
    padding: 10px 12px;
    border: 1px solid #9aa29b;
    font: 400 17px var(--serif);
  }

  .start .primary-button {
    width: 100%;
    margin-top: 18px;
  }

  .done-banner {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 24px;
    align-items: center;
    justify-content: space-between;
    max-width: 1080px;
    margin: 0 auto 18px;
    padding: 14px 18px;
    background: #e6f3e2;
    border: 1px solid #1b8a3a;
  }

  .done-banner p {
    margin: 0;
    font-size: 17px;
  }

  .question-nav button.solved {
    color: #1b6a32;
    border-color: #1b8a3a;
    background: #e6f3e2;
  }

  .question-nav button[aria-current="step"] {
    color: var(--paper);
    border-color: var(--ink);
    background: var(--ink);
  }

  .lab {
    display: grid;
    grid-template-columns: 1fr minmax(260px, 320px);
    gap: 28px;
    align-items: start;
    max-width: 1080px;
    margin: 0 auto;
  }

  .tools {
    display: flex;
    gap: 8px;
    justify-content: center;
    padding: 16px 18px 0;
  }

  .tools button {
    display: flex;
    gap: 8px;
    align-items: center;
    min-height: 44px;
    padding: 8px 16px;
    color: var(--ink);
    border: 1px solid #9aa29b;
    background: #fff;
    font: 600 16px var(--display);
    letter-spacing: 0.02em;
    cursor: pointer;
  }

  .tools button[aria-checked="true"] {
    border-color: var(--ink);
    background: #f4f8dc;
    box-shadow: inset 0 -3px 0 var(--acid);
  }

  .core-icon {
    width: 14px;
    height: 14px;
    border: 2px solid #1d5fd1;
    border-radius: 50%;
  }

  .delta-icon {
    color: #1d5fd1;
    font-size: 18px;
    line-height: 1;
  }

  .plate {
    position: relative;
    padding: 18px 24px 8px;
  }

  .keys {
    display: block;
    font-size: 13px;
  }

  .specimen .note {
    padding: 0 18px 18px;
  }

  .count {
    display: grid;
    grid-template-columns: 1fr 90px;
    align-items: center;
    margin-top: 10px;
    font: 600 17px var(--display);
  }

  .count input {
    padding: 8px 10px;
    border: 1px solid #9aa29b;
    font: 500 18px var(--mono);
  }

  .feedback {
    margin-top: 18px;
  }

  .feedback:empty {
    display: none;
  }

  .verdict {
    margin: 0 0 8px;
    padding: 10px 12px;
    color: #7a1c16;
    background: #fbe9e7;
    border-left: 4px solid #d62828;
    font: 600 17px var(--display);
  }

  .verdict.right {
    color: #14532a;
    background: #e6f3e2;
    border-color: #1b8a3a;
  }

  .feedback ul {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 15px;
    line-height: 1.45;
  }

  .feedback li {
    padding: 3px 0 3px 24px;
    text-indent: -24px;
  }

  .feedback li::before {
    display: inline-block;
    width: 24px;
    color: #d62828;
    font-weight: 700;
    text-indent: 0;
    content: "✗";
  }

  .feedback li.ok::before {
    color: #1b8a3a;
    content: "✓";
  }

  @media (max-width: 860px) {
    .lab {
      grid-template-columns: 1fr;
    }
  }
</style>
