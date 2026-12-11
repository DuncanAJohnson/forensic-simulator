<script lang="ts">
  import { untrack } from "svelte";
  import TopBar from "#lib/components/TopBar.svelte";
  import {
    DEFAULT_MATCH_THRESHOLD,
    MAX_QUESTIONS,
    MAX_TITLE_BYTES,
    MINUTIAE_COUNT,
    type Activity,
    type PrintRef,
    type Question,
  } from "#lib/fingerprint-lab/activity.ts";
  import { pickCircled } from "#lib/fingerprint-lab/minutiae.ts";
  import { studentLink } from "#lib/fingerprint-lab/link.ts";
  import {
    backupFileName,
    deleteActivity,
    loadActivities,
    makeBackup,
    mergeBackup,
    readBackup,
    saveActivity,
    type SavedActivity,
  } from "#lib/fingerprint-lab/savedActivities.ts";
  import "#lib/fingerprints/bench.css";
  import GeneratorTabs from "#lib/fingerprints/GeneratorTabs.svelte";
  import { makePrint } from "#lib/fingerprints/makePrint.ts";
  import { MINUTIA_NAMES, SUBTYPE_NAMES } from "#lib/fingerprints/names.ts";
  import PrintCanvas from "#lib/fingerprints/PrintCanvas.svelte";
  import { newSeed } from "#lib/fingerprints/random.ts";
  import type { Condition, MinutiaKind, PatternSubtype, Print } from "#lib/fingerprints/types.ts";

  const description =
    "Build a Fingerprint Lab activity for your class and share it with one link. No accounts, no sign-up.";

  const SUBTYPES = Object.keys(SUBTYPE_NAMES) as PatternSubtype[];
  const MESSES = [
    ["partial", "Partial"],
    ["smudged", "Smudged"],
    ["rotated", "Rotated"],
  ] as const;

  const MINUTIA_KINDS = Object.keys(MINUTIA_NAMES) as MinutiaKind[];

  /** A question as it's being edited. Minutiae settings are kept even on Classify questions. */
  interface Draft {
    id: number;
    kind: Question["kind"];
    subtype: PatternSubtype;
    condition: Required<Condition>;
    seed: number;
    style: "name" | "find";
    count: number;
    /** Kinds that may be circled; empty means any kind. */
    kinds: MinutiaKind[];
  }

  let nextId = 1;
  const randomSubtype = () => SUBTYPES[Math.floor(Math.random() * SUBTYPES.length)];
  const draft = (subtype = randomSubtype(), kind: Question["kind"] = "classify"): Draft => ({
    id: nextId++,
    kind,
    subtype,
    condition: { partial: false, smudged: false, rotated: false },
    seed: newSeed(),
    style: "name",
    count: 6,
    kinds: [],
  });

  function toQuestion(q: Draft): Question {
    const print = printRef(q);
    if (q.kind === "classify") return { kind: "classify", print };
    const count = Math.min(MINUTIAE_COUNT.max, Math.max(MINUTIAE_COUNT.min, Math.round(q.count) || 1));
    return { kind: "minutiae", style: q.style, count, kinds: q.kinds.length ? [...q.kinds] : null, print };
  }

  let title = $state("");
  let questions = $state<Draft[]>([]);
  /** The saved activity being edited, or null for a new one not saved yet. */
  let savedId = $state<string | null>(null);
  let saved = $state<SavedActivity[]>([]);
  /** The link as it was opened, so an untouched new activity isn't saved. */
  let baseline: string | null = null;

  function newActivity() {
    title = "";
    questions = [draft("left-loop"), draft("plain-whorl"), draft("tented-arch")];
    savedId = null;
    baseline = null;
  }

  function openSaved({ id, activity: opened }: SavedActivity) {
    title = opened.title;
    questions = opened.questions.map((q) => ({
      id: nextId++,
      kind: q.kind,
      style: q.kind === "minutiae" ? q.style : "name",
      count: q.kind === "minutiae" ? q.count : 6,
      kinds: q.kind === "minutiae" ? [...(q.kinds ?? [])] : [],
      subtype: q.print.settings.subtype,
      seed: q.print.seed,
      condition: {
        partial: !!q.print.settings.condition?.partial,
        smudged: !!q.print.settings.condition?.smudged,
        rotated: !!q.print.settings.condition?.rotated,
      },
    }));
    savedId = id;
    baseline = null;
  }

  // Seeds are random and saved activities are in this browser, so the page
  // sets itself up once it opens, not in the prebuilt page.
  $effect(() => {
    untrack(() => {
      saved = loadActivities(localStorage);
      newActivity();
    });
  });

  const printRef = (q: Draft): PrintRef => {
    const condition = Object.fromEntries(Object.entries(q.condition).filter(([, on]) => on));
    return {
      seed: q.seed,
      settings: Object.keys(condition).length ? { subtype: q.subtype, condition } : { subtype: q.subtype },
    };
  };

  // Each question's print, drawn in the background and kept by its settings.
  let prints = $state<Record<string, Print>>({});
  const printKey = (ref: PrintRef) => JSON.stringify(ref);
  $effect(() => {
    for (const q of questions) {
      const ref = printRef(q);
      const key = printKey(ref);
      if (key in prints) continue;
      makePrint(ref.settings, ref.seed).then((print) => {
        prints[key] = print;
      });
    }
  });

  const titleBytes = $derived(new TextEncoder().encode(title).length);
  const activity = $derived<Activity>({
    title: title.trim() || "Fingerprint Lab",
    matchThreshold: DEFAULT_MATCH_THRESHOLD,
    questions: questions.map(toQuestion),
  });
  let origin = $state("");
  $effect(() => {
    origin = window.location.origin;
  });
  const link = $derived(
    origin && questions.length > 0 && titleBytes <= MAX_TITLE_BYTES ? studentLink(origin, activity) : "",
  );

  function save() {
    try {
      savedId = saveActivity(localStorage, $state.snapshot(activity), savedId ?? undefined);
      saved = loadActivities(localStorage);
    } catch {
      // Storage is full or blocked: the link still works, it just isn't kept here.
    }
  }

  // Save every change, so the teacher can come back to it later.
  $effect(() => {
    const current = link;
    if (!current) return;
    untrack(() => {
      if (baseline === null) baseline = current;
      else if (current !== baseline || savedId !== null) save();
    });
  });

  function remove(entry: SavedActivity) {
    if (!confirm(`Delete "${entry.activity.title}"? Links you've already shared will keep working.`)) return;
    deleteActivity(localStorage, entry.id);
    saved = loadActivities(localStorage);
    if (entry.id === savedId) newActivity();
  }

  function downloadBackup() {
    const blob = new Blob([makeBackup(localStorage)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = backupFileName();
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }

  let restoreMessage = $state("");
  async function restore(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const backup = readBackup(await file.text());
    if (!backup.ok) {
      restoreMessage = backup.error;
      return;
    }
    const { added, updated } = mergeBackup(localStorage, backup.activities);
    saved = loadActivities(localStorage);
    restoreMessage =
      added || updated
        ? `Restored: ${added} added, ${updated} updated.`
        : "Every activity in that backup is already here.";
  }

  /** Which minutiae the students will see circled, exactly as the Lab picks them. */
  const circledFor = (q: Draft, print: Print) => {
    const question = toQuestion(q);
    return question.kind === "minutiae" ? pickCircled(print.answerKey, question.count, question.kinds, question.print.seed) : [];
  };

  const savedDate = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

  function move(index: number, by: number) {
    const moved = [...questions];
    [moved[index], moved[index + by]] = [moved[index + by], moved[index]];
    questions = moved;
  }

  let copied = $state(false);
  async function copyLink() {
    if (savedId === null) save();
    await navigator.clipboard.writeText(link);
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }
</script>

<svelte:head>
  <title>Fingerprint Lab activity | Fingerprint Generator | Forensic Simulator</title>
  <meta name="description" content={description} />
  <meta property="og:title" content="Build a Fingerprint Lab activity | Forensic Simulator" />
  <meta property="og:description" content={description} />
</svelte:head>

<TopBar back={{ href: "/", label: "← ALL SIMULATIONS" }} />

<main class="bench">
  <header class="bench-heading">
    <p class="eyebrow">For teachers</p>
    <h1 tabindex="-1">FINGERPRINT GENERATOR</h1>
    <p class="lead">
      Build an activity for the Fingerprint Lab, then send your class one link. Everyone who opens it
      gets the same prints. The whole activity lives in the link, so there's nothing to sign up for.
    </p>
  </header>

  <GeneratorTabs />

  <div class="builder">
    <section class="controls" aria-labelledby="activity-heading">
      <h2 id="activity-heading" class="panel-heading">Activity</h2>
      <label class="field">
        <span>Title</span>
        <input type="text" bind:value={title} placeholder="Fingerprint Lab" maxlength="80" />
      </label>
      {#if titleBytes > MAX_TITLE_BYTES}
        <p class="note warn">That title is too long for a link. Try a shorter one.</p>
      {/if}

      <h2 class="panel-heading">Student link</h2>
      {#if link}
        <input class="link" type="text" readonly value={link} aria-label="Student link" onfocus={(e) => e.currentTarget.select()} />
        <div class="actions">
          <button class="primary-button" onclick={copyLink}>{copied ? "COPIED ✓" : "COPY LINK"}</button>
          <a class="secondary-button bench-button" href={link} target="_blank" rel="noopener" onclick={() => savedId === null && save()}
            >OPEN AS A STUDENT ↗</a
          >
        </div>
        <p class="note">
          The link changes whenever you change the activity, so copy it once you're done. Students
          check their own answers and can try again as often as they like.
        </p>
      {:else}
        <p class="note">Add at least one question to get a link.</p>
      {/if}

      <h2 class="panel-heading">Your activities</h2>
      {#if saved.length}
        <ul class="saved">
          {#each saved as entry (entry.id)}
            <li class:current={entry.id === savedId}>
              <button class="saved-open" onclick={() => openSaved(entry)} aria-current={entry.id === savedId ? "true" : undefined}>
                <strong>{entry.activity.title}</strong>
                <small>{entry.activity.questions.length} {entry.activity.questions.length === 1 ? "question" : "questions"} · {savedDate(entry.savedAt)}</small>
              </button>
              <button class="small-button remove" onclick={() => remove(entry)} aria-label={`Delete ${entry.activity.title}`}>✕</button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="note">Activities you build are saved in this browser as you go.</p>
      {/if}
      <div class="actions">
        <button class="secondary-button bench-button" onclick={newActivity}>+ NEW ACTIVITY</button>
      </div>
      <p class="note">
        Your activities are kept only in this browser. Back them up to move them to another computer
        or keep them safe if you clear your browsing data.
      </p>
      <div class="backup">
        <button class="small-button" onclick={downloadBackup} disabled={!saved.length}>Back up</button>
        <label class="small-button">
          Restore
          <input type="file" accept="application/json,.json" onchange={restore} class="sr-only" />
        </label>
      </div>
      {#if restoreMessage}<p class="note" role="status">{restoreMessage}</p>{/if}
    </section>

    <section class="questions" aria-labelledby="questions-heading">
      <h2 id="questions-heading" class="sr-only">Questions</h2>
      <ol>
        {#each questions as question, index (question.id)}
          {@const key = printKey(printRef(question))}
          <li class="question">
            <div class="thumb">
              {#if question.kind === "minutiae" && question.style === "name" && prints[key]}
                <svg class="circles" viewBox="0 0 320 400" aria-hidden="true">
                  {#each circledFor(question, prints[key]) as minutia (minutia.at.x + "," + minutia.at.y)}
                    <circle cx={minutia.at.x} cy={minutia.at.y} r="10" />
                  {/each}
                </svg>
              {/if}
              <PrintCanvas
                print={prints[key] ?? null}
                scale={0.6}
                faded={!prints[key]}
                label={`Question ${index + 1}: ${SUBTYPE_NAMES[question.subtype].toLowerCase()}`}
              />
            </div>
            <div class="question-body">
              <p class="question-title">
                <span class="number">Q{index + 1}</span>
                {#if question.kind === "classify"}
                  Classify
                  <small>mark the core(s) and delta(s), name the pattern, count the ridges</small>
                {:else}
                  Minutiae
                  <small>
                    {question.style === "name" ? "name the minutiae circled on the print" : "find minutiae anywhere on the print and name them"}
                  </small>
                {/if}
              </p>
              {#if question.kind === "minutiae"}
                {@const circledCount = prints[key] ? circledFor(question, prints[key]).length : null}
                <div class="minutiae-settings">
                  <label class="field inline">
                    <span>Style</span>
                    <select bind:value={question.style}>
                      <option value="name">Name the circled ones</option>
                      <option value="find">Find and label</option>
                    </select>
                  </label>
                  <label class="field inline">
                    <span>How many</span>
                    <input type="number" min={MINUTIAE_COUNT.min} max={MINUTIAE_COUNT.max} bind:value={question.count} />
                  </label>
                  {#if question.style === "name"}
                    <details class="kinds">
                      <summary>Kinds to circle: {question.kinds.length ? question.kinds.map((k) => MINUTIA_NAMES[k].toLowerCase()).join(", ") : "any"}</summary>
                      {#each MINUTIA_KINDS as kind (kind)}
                        <label class="toggle">
                          <input type="checkbox" value={kind} bind:group={question.kinds} />
                          <span>{MINUTIA_NAMES[kind]}</span>
                        </label>
                      {/each}
                    </details>
                    {#if circledCount !== null && circledCount < question.count}
                      <p class="note warn">
                        This print only has {circledCount} of those to circle. Try a new print or allow more kinds.
                      </p>
                    {/if}
                  {/if}
                </div>
              {/if}
              <label class="field inline">
                <span>Pattern</span>
                <select bind:value={question.subtype} onchange={() => (question.seed = newSeed())}>
                  {#each SUBTYPES as option (option)}
                    <option value={option}>{SUBTYPE_NAMES[option]}</option>
                  {/each}
                </select>
              </label>
              <div class="conditions">
                {#each MESSES as [mess, name] (mess)}
                  <label class="toggle">
                    <input type="checkbox" bind:checked={question.condition[mess]} />
                    <span>{name}</span>
                  </label>
                {/each}
              </div>
              <div class="row-actions">
                <button class="small-button" onclick={() => (question.seed = newSeed())}>New print</button>
                <button class="small-button" onclick={() => move(index, -1)} disabled={index === 0} aria-label={`Move question ${index + 1} up`}>↑</button>
                <button
                  class="small-button"
                  onclick={() => move(index, 1)}
                  disabled={index === questions.length - 1}
                  aria-label={`Move question ${index + 1} down`}>↓</button
                >
                <button
                  class="small-button remove"
                  onclick={() => (questions = questions.filter((q) => q.id !== question.id))}
                  aria-label={`Remove question ${index + 1}`}>Remove</button
                >
              </div>
            </div>
          </li>
        {/each}
      </ol>
      <div class="add-row">
        <button
          class="secondary-button bench-button"
          onclick={() => (questions = [...questions, draft()])}
          disabled={questions.length >= MAX_QUESTIONS}
        >
          + ADD A CLASSIFY QUESTION
        </button>
        <button
          class="secondary-button bench-button"
          onclick={() => (questions = [...questions, draft(randomSubtype(), "minutiae")])}
          disabled={questions.length >= MAX_QUESTIONS}
        >
          + ADD A MINUTIAE QUESTION
        </button>
      </div>
    </section>
  </div>
</main>

<style>
  .builder {
    display: grid;
    grid-template-columns: minmax(260px, 320px) 1fr;
    gap: 28px;
    align-items: start;
    max-width: 1080px;
    margin: 0 auto;
  }

  .controls {
    position: sticky;
    top: 16px;
  }

  .panel-heading {
    margin: 0 0 10px;
    color: #5d6b60;
    font: 600 10px var(--mono);
    letter-spacing: 0.16em;
    text-transform: uppercase;
  }

  .panel-heading:not(:first-child) {
    margin-top: 26px;
  }

  .field {
    display: grid;
    gap: 6px;
    font: 600 16px var(--display);
    letter-spacing: 0.02em;
  }

  .field input,
  .field select,
  .link {
    width: 100%;
    padding: 9px 10px;
    color: var(--ink);
    border: 1px solid #9aa29b;
    background: #fff;
    font: 400 15px var(--serif);
  }

  .field.inline {
    grid-template-columns: 70px 1fr;
    align-items: center;
  }

  .link {
    margin-bottom: 12px;
    font: 400 12px var(--mono);
  }

  .actions a {
    display: flex;
    align-items: center;
    justify-content: center;
    text-decoration: none;
  }

  .warn {
    color: #a3221b;
  }

  .questions ol {
    display: grid;
    gap: 14px;
    margin: 0 0 16px;
    padding: 0;
    list-style: none;
  }

  .question {
    display: grid;
    grid-template-columns: 132px 1fr;
    gap: 18px;
    padding: 14px;
    background: #fff;
    border: 1px solid #c9cec5;
    box-shadow: 0 1px 0 #0000000d;
  }

  .thumb {
    border: 1px solid #e1e4dd;
  }

  .question-body {
    display: grid;
    gap: 12px;
    align-content: start;
  }

  .question-title {
    margin: 0;
    font: 700 19px var(--display);
    letter-spacing: 0.02em;
  }

  .question-title small {
    display: block;
    color: #5d6b60;
    font: 400 13px var(--serif);
    letter-spacing: 0;
  }

  .number {
    margin-right: 6px;
    padding: 2px 6px;
    color: var(--paper);
    background: var(--ink);
    font: 600 11px var(--mono);
    vertical-align: 3px;
  }

  .conditions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
  }

  .conditions .toggle {
    margin: 0;
    font-size: 15px;
  }

  .row-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .small-button {
    min-height: 36px;
    padding: 6px 12px;
    color: var(--ink);
    border: 1px solid #9aa29b;
    background: #fff;
    font: 600 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    cursor: pointer;
  }

  .small-button:hover:not(:disabled) {
    border-color: var(--ink);
  }

  .small-button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .remove {
    margin-left: auto;
    color: #a3221b;
  }

  .saved {
    display: grid;
    gap: 6px;
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
  }

  .saved li {
    display: flex;
    gap: 6px;
  }

  .saved-open {
    flex: 1;
    padding: 8px 10px;
    color: var(--ink);
    text-align: left;
    border: 1px solid #d5d9d1;
    background: #fff;
    cursor: pointer;
  }

  .saved-open:hover {
    border-color: var(--ink);
  }

  .saved li.current .saved-open {
    border-color: var(--ink);
    background: #f4f8dc;
    box-shadow: inset 3px 0 0 var(--acid);
  }

  .saved-open strong {
    display: block;
    font: 600 16px var(--display);
  }

  .saved-open small {
    color: #5d6b60;
    font: 400 13px var(--serif);
  }

  .backup {
    display: flex;
    gap: 6px;
    margin-top: 10px;
  }

  label.small-button {
    display: inline-flex;
    align-items: center;
  }

  label.small-button:focus-within {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .add-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .thumb {
    position: relative;
    align-self: start;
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

  .minutiae-settings {
    display: grid;
    gap: 8px;
  }

  .minutiae-settings .field.inline {
    grid-template-columns: 90px 1fr;
  }

  .kinds summary {
    font: 600 15px var(--display);
    cursor: pointer;
  }

  .kinds .toggle {
    margin: 6px 0 0 4px;
    font-size: 15px;
  }

  @media (max-width: 760px) {
    .builder {
      grid-template-columns: 1fr;
    }

    .controls {
      position: static;
    }
  }
</style>
