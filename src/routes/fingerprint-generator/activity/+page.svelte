<script lang="ts">
  import { untrack } from "svelte";
  import TopBar from "#lib/components/TopBar.svelte";
  import {
    DEFAULT_MATCH_THRESHOLD,
    KNOWN_PRINTS,
    MAX_QUESTIONS,
    MAX_TITLE_BYTES,
    MINUTIAE_COUNT,
    printsOf,
    sameFinger,
    type Activity,
    type PrintRef,
    type Question,
  } from "#lib/fingerprint-lab/activity.ts";
  import { matchingMinutiae } from "#lib/fingerprint-lab/compare.ts";
  import { downloadPaperPack } from "#lib/fingerprint-lab/downloadPaperPack.ts";
  import { READY_MADE } from "#lib/fingerprint-lab/readyMade.ts";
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

  /**
   * A question as it's being edited. Every kind's settings are kept, whatever
   * the kind. For a Compare question, `subtype`, `condition` and `seed` are the
   * unknown print's.
   */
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
    /** How many known prints: 1 for one-to-one, more for a lineup. */
    suspects: number;
    /** One-to-one: is the known print the same finger? "random" decides by `coin`. */
    outcome: "identification" | "exclusion" | "random";
    coin: boolean;
    /** Lineup: no suspect matches, or else suspect `matchAt` does. */
    nobodyMatches: boolean;
    matchAt: number;
    /** The patterns of the known prints that aren't a match. */
    knownPattern: PatternSubtype | "same" | "mixed";
    /** A different finger for each known print slot, used when it isn't the match. */
    others: { seed: number; subtype: PatternSubtype }[];
  }

  const otherFingers = () => Array.from({ length: KNOWN_PRINTS.max }, () => ({ seed: newSeed(), subtype: randomSubtype() }));

  /** A new print for the question: a new finger, and new other fingers and match for a Compare question. */
  function reprint(q: Draft) {
    q.seed = newSeed();
    q.others = otherFingers();
    q.coin = Math.random() < 0.5;
    q.matchAt = Math.floor(Math.random() * KNOWN_PRINTS.max);
  }

  /** Which known print is the same finger as the unknown print, or -1 for none. */
  const matchIndex = (q: Draft, count: number) => {
    if (count === 1) return q.outcome === "identification" || (q.outcome === "random" && q.coin) ? 0 : -1;
    return q.nobodyMatches ? -1 : q.matchAt % count;
  };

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
    suspects: 1,
    outcome: "random",
    coin: Math.random() < 0.5,
    nobodyMatches: false,
    matchAt: Math.floor(Math.random() * KNOWN_PRINTS.max),
    knownPattern: "same",
    others: otherFingers(),
  });

  function toQuestion(q: Draft): Question {
    const print = printRef(q);
    if (q.kind === "classify") return { kind: "classify", print };
    if (q.kind === "compare") {
      const count = Math.min(KNOWN_PRINTS.max, Math.max(KNOWN_PRINTS.min, Math.round(q.suspects) || 1));
      const match = matchIndex(q, count);
      const knowns = q.others.slice(0, count).map((other, i): PrintRef => {
        if (i === match) return { seed: q.seed, settings: { subtype: q.subtype } };
        const subtype = q.knownPattern === "same" ? q.subtype : q.knownPattern === "mixed" ? other.subtype : q.knownPattern;
        // Never the unknown finger by accident.
        const seed = other.seed === q.seed && subtype === q.subtype ? (other.seed + 1) % 2 ** 31 : other.seed;
        return { seed, settings: { subtype } };
      });
      return { kind: "compare", unknown: print, knowns };
    }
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
    matchThreshold = DEFAULT_MATCH_THRESHOLD;
    questions = [draft("left-loop"), draft("plain-whorl"), draft("tented-arch")];
    savedId = null;
    baseline = null;
  }

  const openSaved = ({ id, activity: opened }: SavedActivity) => edit(opened, id);

  /** Puts an activity in the editor: a saved one (with its id), or a new copy (null). */
  function edit(opened: Activity, id: string | null) {
    title = opened.title;
    matchThreshold = opened.matchThreshold;
    questions = opened.questions.map((q): Draft => {
      const print = q.kind === "compare" ? q.unknown : q.print;
      const restored: Draft = {
        ...draft(print.settings.subtype, q.kind),
        seed: print.seed,
        condition: {
          partial: !!print.settings.condition?.partial,
          smudged: !!print.settings.condition?.smudged,
          rotated: !!print.settings.condition?.rotated,
        },
      };
      if (q.kind === "minutiae") Object.assign(restored, { style: q.style, count: q.count, kinds: [...(q.kinds ?? [])] });
      if (q.kind === "compare") {
        const match = q.knowns.findIndex((_, i) => sameFinger(q, i));
        const others = q.knowns.filter((_, i) => i !== match).map((k) => k.settings.subtype);
        q.knowns.forEach((k, i) => {
          if (i !== match) restored.others[i] = { seed: k.seed, subtype: k.settings.subtype };
        });
        Object.assign(restored, {
          suspects: q.knowns.length,
          outcome: match === 0 ? "identification" : "exclusion",
          nobodyMatches: match === -1,
          matchAt: Math.max(match, 0),
          knownPattern: others.every((t) => t === print.settings.subtype)
            ? "same"
            : others.every((t) => t === others[0])
              ? others[0]
              : "mixed",
        });
      }
      return restored;
    });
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
      for (const ref of printsOf(toQuestion(q))) {
        const key = printKey(ref);
        if (key in prints) continue;
        makePrint(ref.settings, ref.seed).then((print) => {
          prints[key] = print;
        });
      }
    }
  });

  /** A Compare question's drawn prints, unknown first, or null while any is still drawing. */
  const comparePrints = (q: Draft) => {
    const drawn = printsOf(toQuestion(q)).map((ref) => prints[printKey(ref)]);
    return drawn.every(Boolean) ? drawn : null;
  };
  /** How many matching minutiae a student could mark, when the known print is a match. */
  const matchable = (q: Draft): number | null => {
    const question = toQuestion(q);
    const drawn = comparePrints(q);
    if (question.kind !== "compare" || !drawn) return null;
    const match = question.knowns.findIndex((_, i) => sameFinger(question, i));
    if (match === -1) return null;
    const side = (p: Print) => ({ key: p.answerKey, rotation: p.rotation });
    return matchingMinutiae(side(drawn[0]), side(drawn[match + 1]));
  };
  let matchThreshold = $state(DEFAULT_MATCH_THRESHOLD);
  const hasCompare = $derived(questions.some((q) => q.kind === "compare"));

  const titleBytes = $derived(new TextEncoder().encode(title).length);
  const activity = $derived<Activity>({
    title: title.trim() || "Fingerprint Lab",
    matchThreshold: Math.min(31, Math.max(1, Math.round(matchThreshold) || DEFAULT_MATCH_THRESHOLD)),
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

  /** A ready-made activity, copied into the teacher's own activities to change. */
  function editCopy(activity: Activity) {
    edit({ ...activity, title: `${activity.title} (my copy)` }, null);
    save();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  let copiedReady = $state("");
  async function copyReady(title: string, readyLink: string) {
    try {
      await navigator.clipboard.writeText(readyLink);
      copiedReady = title;
      setTimeout(() => (copiedReady = ""), 2000);
    } catch {
      paperStatus = { title, text: `This browser wouldn't copy the link. Here it is to copy by hand: ${readyLink}` };
    }
  }

  let paperStatus = $state<{ title: string; text: string } | null>(null);
  async function paperVersion(activity: Activity) {
    if (paperStatus?.text.startsWith("Making")) return;
    const show = (text: string) => (paperStatus = { title: activity.title, text });
    try {
      await downloadPaperPack($state.snapshot(activity) as Activity, (done, total) => show(`Making images: ${done} of ${total}…`));
      show("Downloaded. Unzip it to print the images and answer keys.");
    } catch {
      show("Sorry, the paper version couldn't be made in this browser.");
    }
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
  let copyFailed = $state(false);
  async function copyLink() {
    if (savedId === null) save();
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      // The link box below the button can still be selected and copied by hand.
      copyFailed = true;
    }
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
      {#if hasCompare}
        <label class="field">
          <span>Match threshold</span>
          <input type="number" min="1" max="31" bind:value={matchThreshold} />
        </label>
        <p class="note">
          How many matching minutiae students must mark to call two prints a match. Illinois uses 8.
        </p>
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
        {#if copyFailed}<p class="note warn" role="status">This browser wouldn't copy the link. Select it in the box above and copy it by hand.</p>{/if}
        <p class="note">
          The link changes whenever you change the activity, so copy it once you're done. Students
          check their own answers and can try again as often as they like.
        </p>
        <button class="small-button" onclick={() => paperVersion(activity)}>Download a paper version (zip)</button>
        {#if paperStatus && paperStatus.title === activity.title}<p class="note" role="status">{paperStatus.text}</p>{/if}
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
          {@const key = printKey(printsOf(toQuestion(question))[0])}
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
                label={`Question ${index + 1}: ${question.kind === "compare" ? "unknown print, " : ""}${SUBTYPE_NAMES[question.subtype].toLowerCase()}`}
              />
              {#if question.kind === "compare"}<p class="thumb-caption">Unknown print</p>{/if}
            </div>
            <div class="question-body">
              <p class="question-title">
                <span class="number">Q{index + 1}</span>
                {#if question.kind === "classify"}
                  Classify
                  <small>mark the core(s) and delta(s), name the pattern, count the ridges</small>
                {:else if question.kind === "compare"}
                  Compare
                  <small>
                    {question.suspects > 1
                      ? "a lineup: an identification or exclusion for each suspect, backed up"
                      : "classify both prints, then an identification (with matching minutiae) or exclusion (with a reason)"}
                  </small>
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
              {#if question.kind === "compare"}
                {@const question_ = toQuestion(question)}
                {@const enough = matchable(question)}
                <div class="minutiae-settings">
                  <label class="field inline">
                    <span>Known prints</span>
                    <select bind:value={question.suspects}>
                      <option value={1}>1 (one to one)</option>
                      {#each [2, 3, 4, 5, 6] as n (n)}<option value={n}>{n} suspects (a lineup)</option>{/each}
                    </select>
                  </label>
                  {#if question.suspects === 1}
                    <label class="field inline">
                      <span>Answer</span>
                      <select bind:value={question.outcome}>
                        <option value="random">Random: {question.coin ? "this one is" : "this one is not"} a match</option>
                        <option value="identification">Identification (the same finger)</option>
                        <option value="exclusion">Exclusion (a different finger)</option>
                      </select>
                    </label>
                  {:else}
                    <label class="toggle">
                      <input type="checkbox" bind:checked={question.nobodyMatches} />
                      <span>Nobody matches</span>
                    </label>
                  {/if}
                  <label class="field inline">
                    <span>Other fingers</span>
                    <select bind:value={question.knownPattern}>
                      <option value="same">Same pattern as the unknown print (harder)</option>
                      <option value="mixed">Mixed patterns</option>
                      {#each SUBTYPES as option (option)}<option value={option}>{SUBTYPE_NAMES[option]}</option>{/each}
                    </select>
                  </label>
                  {#if question_.kind === "compare"}
                    <ul class="knowns" aria-label="Known prints">
                      {#each question_.knowns as known, i (i)}
                        {@const knownPrint = prints[printKey(known)]}
                        <li>
                          <PrintCanvas
                            print={knownPrint ?? null}
                            scale={0.25}
                            faded={!knownPrint}
                            label={`${question.suspects > 1 ? `Suspect ${i + 1}` : "Known print"}: ${SUBTYPE_NAMES[known.settings.subtype].toLowerCase()}`}
                          />
                          <small class:match={sameFinger(question_, i)}>
                            {question.suspects > 1 ? `Suspect ${i + 1}` : "Known"}{sameFinger(question_, i) ? " · match" : ""}
                          </small>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                  {#if enough !== null && enough < matchThreshold}
                    <p class="note warn">
                      Only {enough} minutiae show in both prints, fewer than the match threshold of {matchThreshold}. Try a
                      new print, a cleaner unknown print, or a lower threshold.
                    </p>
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
                <button class="small-button" onclick={() => reprint(question)}>{question.kind === "compare" ? "New prints" : "New print"}</button>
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
        <button
          class="secondary-button bench-button"
          onclick={() => (questions = [...questions, { ...draft(randomSubtype(), "compare"), condition: { partial: true, smudged: true, rotated: false } }])}
          disabled={questions.length >= MAX_QUESTIONS}
        >
          + ADD A COMPARE QUESTION
        </button>
      </div>
    </section>
  </div>

  <section class="ready-made" aria-labelledby="ready-heading">
    <h2 id="ready-heading">Ready-made activities</h2>
    <p class="note">
      Use one as it is, or edit a copy. The paper version is a zip of every print with its answer key, for
      students without a device.
    </p>
    <ul>
      {#each READY_MADE as ready (ready.slug)}
        {@const readyLink = origin ? studentLink(origin, ready.activity) : ""}
        <li>
          <h3>{ready.activity.title}</h3>
          <p>{ready.blurb}</p>
          <div class="ready-actions">
            <button class="small-button" onclick={() => copyReady(ready.activity.title, readyLink)} disabled={!readyLink}>
              {copiedReady === ready.activity.title ? "Copied ✓" : "Copy student link"}
            </button>
            <a class="small-button" href={readyLink} target="_blank" rel="noopener">Open as a student ↗</a>
            <button class="small-button" onclick={() => editCopy(ready.activity)}>Edit a copy</button>
            <button class="small-button" onclick={() => paperVersion(ready.activity)}>Paper version (zip)</button>
          </div>
          {#if paperStatus && paperStatus.title === ready.activity.title}<p class="note" role="status">{paperStatus.text}</p>{/if}
        </li>
      {/each}
    </ul>
  </section>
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

  .ready-made {
    max-width: 1080px;
    margin: 40px auto 0;
  }

  .ready-made h2 {
    margin: 0 0 6px;
    font: 400 32px var(--display);
  }

  .ready-made ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 16px;
    margin: 16px 0 0;
    padding: 0;
    list-style: none;
  }

  .ready-made li {
    padding: 18px 20px;
    border: 1px solid #c9cfc8;
    background: #fff;
  }

  .ready-made h3 {
    margin: 0 0 6px;
    font: 600 22px var(--display);
  }

  .ready-made li p {
    margin: 0 0 12px;
    font-size: 16px;
    line-height: 1.45;
  }

  .ready-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .ready-actions a {
    text-decoration: none;
  }

  .add-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 10px;
  }

  .thumb-caption {
    margin: 4px 0 0;
    font: 600 12px var(--mono);
    text-align: center;
  }

  .knowns {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .knowns li {
    display: grid;
    justify-items: center;
    gap: 2px;
  }

  .knowns small {
    font: 400 12px var(--mono);
  }

  .knowns small.match {
    color: #1b6a32;
    font-weight: 700;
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
    grid-template-columns: 110px 1fr;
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
