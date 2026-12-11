<script lang="ts">
  import { untrack } from "svelte";
  import TopBar from "#lib/components/TopBar.svelte";
  import { printsOf, sameFinger, type Activity, type Question } from "#lib/fingerprint-lab/activity.ts";
  import {
    loadAttempt,
    NAME_KEY,
    recordCheck,
    saveAttempt,
    startAttempt,
    type Answer,
    type Attempt,
    type Result,
  } from "#lib/fingerprint-lab/attempt.ts";
  import { checkClassify, type ClassifyAnswer, type ClassifyResult } from "#lib/fingerprint-lab/classify.ts";
  import ClassifyQuestion from "#lib/fingerprint-lab/ClassifyQuestion.svelte";
  import { checkCompare, type CompareAnswer, type CompareResult } from "#lib/fingerprint-lab/compare.ts";
  import CompareQuestion from "#lib/fingerprint-lab/CompareQuestion.svelte";
  import { decodeActivity, encodeActivity } from "#lib/fingerprint-lab/link.ts";
  import {
    checkFind,
    checkNames,
    pickCircled,
    type MinutiaeAnswer,
    type MinutiaeResult,
  } from "#lib/fingerprint-lab/minutiae.ts";
  import MinutiaeQuestion from "#lib/fingerprint-lab/MinutiaeQuestion.svelte";
  import PracticeReport from "#lib/fingerprint-lab/PracticeReport.svelte";
  import { READY_MADE } from "#lib/fingerprint-lab/readyMade.ts";
  import "#lib/fingerprints/bench.css";
  import { makePrint } from "#lib/fingerprints/makePrint.ts";
  import type { Minutia, Print } from "#lib/fingerprints/types.ts";

  const description =
    "Classify fingerprints, count ridges, name minutiae and compare crime scene prints with suspects in an activity from your teacher.";

  /** Where the page is: reading the link, a broken link, or an activity to work on. */
  let activity = $state.raw<Activity | null | "loading">("loading");
  /** The link's code, which names this activity's saved attempt. */
  let code = "";
  let attempt = $state<Attempt | null>(null);
  let name = $state("");
  let view = $state<"work" | "report">("work");
  let results = $state<(Result | null)[]>([]);
  let current = $state(0);
  /** Each question's prints (see printsOf), null until drawn. */
  let prints = $state.raw<(Print | null)[][]>([]);

  /** Which open() is current, so prints still drawing for an earlier link are dropped. */
  let opening = 0;

  function open() {
    const token = ++opening;
    code = window.location.hash.slice(1);
    const opened = decodeActivity(code);
    activity = opened;
    if (!opened) return;
    const count = opened.questions.length;
    attempt = loadAttempt(localStorage, code, count);
    name = attempt?.name ?? localStorage.getItem(NAME_KEY) ?? "";
    results = Array(count).fill(null);
    prints = opened.questions.map((q) => printsOf(q).map(() => null));
    current = attempt ? Math.max(0, attempt.work.findIndex((w) => !w.solved)) : 0;
    view = "work";
    // Draw the prints one after another, in order, in the background.
    opened.questions.forEach((question, i) =>
      printsOf(question).forEach((ref, k) =>
        makePrint(ref.settings, ref.seed).then((print) => {
          if (token !== opening) return;
          prints = prints.map((row, j) => (j === i ? row.map((p, l) => (l === k ? print : p)) : row));
        }),
      ),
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

  const questions = $derived(activity && activity !== "loading" ? activity.questions : []);

  function start(event: SubmitEvent) {
    event.preventDefault();
    if (!questions.length || !name.trim()) return;
    try {
      localStorage.setItem(NAME_KEY, name.trim());
    } catch {
      // The name just won't be filled in next time.
    }
    attempt = startAttempt(name.trim(), questions);
  }

  /** The minutiae a "name the circled ones" question circles, once its print is drawn. */
  const circledFor = (question: Question, print: Print | null): Minutia[] =>
    question.kind === "minutiae" && question.style === "name" && print
      ? pickCircled(print.answerKey, question.count, question.kinds, question.print.seed)
      : [];

  const question = $derived(questions[current]);
  const questionPrints = $derived(prints[current] ?? []);
  const print = $derived(questionPrints[0] ?? null);
  const ready = $derived(questionPrints.length > 0 && questionPrints.every(Boolean));
  const circled = $derived(question ? circledFor(question, print) : []);
  const solved = (i: number) => attempt?.work[i].solved ?? false;
  const allSolved = $derived(!!attempt && attempt.work.every((w) => w.solved));

  /** Any change to the answer clears the last check, ready to check again. */
  const edited = () => (results[current] = null);

  function grade(answer: Answer): Result {
    const key = print!.answerKey;
    if (question.kind === "classify") return checkClassify(key, answer as ClassifyAnswer);
    if (question.kind === "compare") {
      const [unknown, ...knowns] = questionPrints as Print[];
      const side = (p: Print) => ({ key: p.answerKey, rotation: p.rotation });
      return checkCompare(
        side(unknown),
        knowns.map((p, i) => ({ side: side(p), sameFinger: sameFinger(question, i) })),
        answer as CompareAnswer,
        { threshold: (activity as Activity).matchThreshold, classifyKnowns: question.knowns.length === 1 },
      );
    }
    const { names, marks } = answer as MinutiaeAnswer;
    return question.style === "name" ? checkNames(circled, names) : checkFind(key, marks, question.count);
  }

  function check() {
    if (!ready || !attempt) return;
    const given = $state.snapshot(attempt.answers[current]);
    const checked = grade(given);
    results[current] = checked;
    attempt = recordCheck($state.snapshot(attempt), current, given, checked);
  }

  function go(index: number) {
    current = index;
    view = "work";
  }

  const howMany = (kind: Question["kind"]) => questions.filter((q) => q.kind === kind).length;
  const summary = $derived(
    [
      [howMany("classify"), "print to classify", "prints to classify"],
      [howMany("minutiae"), "minutiae question", "minutiae questions"],
      [howMany("compare"), "comparison", "comparisons"],
    ]
      .filter(([n]) => n)
      .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
      .join(", ")
      .replace(/, ([^,]*)$/, " and $1"),
  );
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
    <section class="try" aria-labelledby="try-heading">
      <h2 id="try-heading">Or try a ready-made activity</h2>
      <ul>
        {#each READY_MADE as ready (ready.slug)}
          <li>
            <a href={`#${encodeActivity(ready.activity)}`}>{ready.activity.title}</a>
            <span>{ready.blurb}</span>
          </li>
        {/each}
      </ul>
    </section>
  {:else if !attempt}
    <header class="bench-heading">
      <p class="eyebrow">Fingerprint Lab</p>
      <h1 tabindex="-1">{activity.title.toUpperCase()}</h1>
      <p class="lead">
        {summary[0].toUpperCase() + summary.slice(1)}. Check each answer as you go and try again as
        often as you like. At the end you can print a practice report to hand in.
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
    <PracticeReport {activity} {attempt} onback={() => (view = "work")} />
  {:else}
    <header class="bench-heading">
      <p class="eyebrow">Fingerprint Lab · {attempt.name}</p>
      <h1 tabindex="-1">{activity.title.toUpperCase()}</h1>
    </header>

    <nav class="question-nav" aria-label="Questions">
      {#each questions as _, i (i)}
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
        <p><b>All done!</b> Every question is right. Print your practice report to hand in.</p>
        <button class="primary-button" onclick={() => (view = "report")}>SEE MY REPORT <b>→</b></button>
      </div>
    {/if}

    {#key current}
      {#if question.kind === "classify"}
        <ClassifyQuestion
          {print}
          answer={attempt.answers[current] as ClassifyAnswer}
          result={results[current] as ClassifyResult | null}
          position={`QUESTION ${current + 1} OF ${questions.length}`}
          solved={solved(current)}
          hasNext={current < questions.length - 1}
          onedit={edited}
          oncheck={check}
          onnext={() => go(current + 1)}
        />
      {:else if question.kind === "compare"}
        <CompareQuestion
          {question}
          prints={questionPrints}
          answer={attempt.answers[current] as CompareAnswer}
          result={results[current] as CompareResult | null}
          threshold={activity.matchThreshold}
          position={`QUESTION ${current + 1} OF ${questions.length}`}
          solved={solved(current)}
          hasNext={current < questions.length - 1}
          onedit={edited}
          oncheck={check}
          onnext={() => go(current + 1)}
        />
      {:else}
        <MinutiaeQuestion
          {question}
          {print}
          {circled}
          answer={attempt.answers[current] as MinutiaeAnswer}
          result={results[current] as MinutiaeResult | null}
          position={`QUESTION ${current + 1} OF ${questions.length}`}
          solved={solved(current)}
          hasNext={current < questions.length - 1}
          onedit={edited}
          oncheck={check}
          onnext={() => go(current + 1)}
        />
      {/if}
    {/key}
  {/if}
</main>

<style>
  .try {
    max-width: 720px;
    margin: 0 auto;
  }

  .try h2 {
    font: 400 28px var(--display);
  }

  .try ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .try li {
    display: grid;
    gap: 2px;
    padding: 12px 0;
    border-top: 1px solid #c9cfc8;
    font-size: 16px;
  }

  .try a {
    color: var(--ink);
    font: 600 20px var(--display);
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
</style>
