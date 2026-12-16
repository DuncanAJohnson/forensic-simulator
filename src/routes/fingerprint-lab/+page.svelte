<script lang="ts">
  // The teacher's home for the Fingerprint Lab: their activities, saved in
  // this browser and ready to share, and the ready-made ones. Students never
  // come here: they open an activity from its student link (/fingerprint-lab/a).
  import { onMount } from "svelte";
  import TopBar from "#lib/components/TopBar.svelte";
  import CopyLink from "#lib/components/CopyLink.svelte";
  import Menu from "#lib/components/Menu.svelte";
  import ShareQr from "#lib/components/ShareQr.svelte";
  import type { Activity } from "#lib/fingerprint-lab/activity.ts";
  import BackupMenu from "#lib/fingerprint-lab/BackupMenu.svelte";
  import { KIND_NAMES } from "#lib/fingerprint-lab/draft.ts";
  import { downloadPaperPack } from "#lib/fingerprint-lab/downloadPaperPack.ts";
  import { studentLink } from "#lib/fingerprint-lab/link.ts";
  import { READY_MADE } from "#lib/fingerprint-lab/readyMade.ts";
  import { deleteActivity, loadActivities, type SavedActivity } from "#lib/fingerprint-lab/savedActivities.ts";
  import "#lib/fingerprints/bench.css";

  const description =
    "Build a fingerprint activity for your class and send it as one link. Students classify prints, find minutiae and compare crime scene prints with suspects.";

  let activities = $state<SavedActivity[]>([]);
  let loaded = $state(false);
  let origin = $state("");
  let justSaved = $state<string | null>(null);
  /** Whether the activity just saved was an edit, so links sent before are out of date. */
  let justEdited = $state(false);
  /** What's happening with a paper version, by activity title. */
  let paper = $state<{ title: string; text: string } | null>(null);

  onMount(() => {
    // Student links used to open here. Send any old one on to the student page.
    if (location.hash.length > 1) {
      location.replace(`/fingerprint-lab/a${location.hash}`);
      return;
    }
    origin = location.origin;
    activities = load();
    const params = new URLSearchParams(location.search);
    justSaved = params.get("saved");
    justEdited = params.has("edited");
    if (justSaved) history.replaceState(history.state, "", location.pathname);
    loaded = true;
  });

  function load() {
    try {
      return loadActivities(localStorage);
    } catch {
      return [];
    }
  }

  function remove(saved: SavedActivity) {
    if (!confirm(`Delete "${saved.activity.title}"? Links you've already sent will keep working.`)) return;
    deleteActivity(localStorage, saved.id);
    activities = load();
  }

  const linkTo = (activity: Activity) => (origin ? studentLink(origin, activity) : "");

  function summary(activity: Activity) {
    const count = activity.questions.length;
    const kinds = (["classify", "minutiae", "compare"] as const).filter((kind) =>
      activity.questions.some((q) => q.kind === kind),
    );
    return `${count} ${count === 1 ? "question" : "questions"} · ${kinds.map((k) => KIND_NAMES[k]).join(", ")}`;
  }

  async function paperVersion(activity: Activity) {
    if (paper?.text.startsWith("Making")) return;
    const show = (text: string) => (paper = { title: activity.title, text });
    try {
      await downloadPaperPack($state.snapshot(activity) as Activity, (done, total) => show(`Making the paper version: ${done} of ${total} images…`));
      show("Paper version downloaded. Unzip it to print the prints and answer keys.");
    } catch {
      show("Sorry, the paper version couldn't be made in this browser.");
    }
  }
</script>

<svelte:head>
  <title>Fingerprint Lab | Forensic Simulator</title>
  <meta name="description" content={description} />
  <meta property="og:title" content="Fingerprint Lab | Forensic Simulator" />
  <meta property="og:description" content={description} />
</svelte:head>

<TopBar back={{ href: "/", label: "← ALL SIMULATIONS" }} />

{#snippet count(activity: Activity, filled: boolean)}
  <span class="qcount" class:filled aria-hidden="true">
    <b>{activity.questions.length}</b>
    <small>{activity.questions.length === 1 ? "Q" : "Qs"}</small>
  </span>
{/snippet}

{#snippet paperNote(activity: Activity)}
  {#if paper && paper.title === activity.title}<p class="status" role="status">{paper.text}</p>{/if}
{/snippet}

<main class="bench">
  <div class="page">
    <header class="top">
      <div>
        <p class="eyebrow">For teachers</p>
        <h1 tabindex="-1">FINGERPRINT LAB</h1>
      </div>
      <div class="top-actions">
        <BackupMenu onrestored={() => (activities = load())} />
        <a class="btn btn-primary" href="/fingerprint-lab/build">+ New activity</a>
      </div>
    </header>

    {#if loaded && activities.length === 0}
      <section class="tile intro" aria-labelledby="intro-heading">
        <h2 id="intro-heading">Make an activity for your class</h2>
        <ol class="steps">
          <li><b>Pick the questions.</b> Classify prints, find minutiae, or compare a crime scene print with suspects.</li>
          <li><b>Save it.</b> It stays in this browser, ready to use again next year.</li>
          <li><b>Send one link.</b> Students open it on any device and check their own answers. No logins.</li>
        </ol>
        <a class="btn btn-primary btn-big" href="/fingerprint-lab/build">Make an activity</a>
        <p class="note">Or start with one of the ready-made activities below.</p>
      </section>
    {:else if loaded}
      <section aria-labelledby="yours-heading">
        <h2 id="yours-heading">Your activities</h2>
        <ul class="tile rows">
          {#each activities as saved (saved.id)}
            {@const a = saved.activity}
            {@const link = linkTo(a)}
            <li class:fresh={justSaved === saved.id}>
              <div class="row">
                {@render count(a, true)}
                <div class="what">
                  <a class="title" href="/fingerprint-lab/build?id={saved.id}">{a.title}</a>
                  <p>
                    {summary(a)}
                    {#if justSaved === saved.id}· <b class="saved">Saved</b>{/if}
                  </p>
                  {#if justSaved === saved.id && justEdited}
                    <p class="warn">Students need the new link to see your changes. Links you sent before still open the old version.</p>
                  {/if}
                </div>
                <div class="share">
                  <ShareQr title={a.title} {link} />
                  <CopyLink {link} />
                  <Menu
                    label="More for {a.title}"
                    triggerClass="btn btn-icon"
                    items={[
                      { label: "Edit", href: `/fingerprint-lab/build?id=${saved.id}` },
                      { label: "Try it as a student", href: link, newTab: true },
                      { label: "Download a paper version", onselect: () => paperVersion(a) },
                      { label: "Delete", onselect: () => remove(saved), danger: true },
                    ]}
                  >
                    {#snippet trigger()}⋯{/snippet}
                  </Menu>
                </div>
              </div>
              {@render paperNote(a)}
            </li>
          {/each}
        </ul>
        <p class="note below">Saved in this browser only. Use Backup to keep a copy or move them to another computer.</p>
      </section>
    {/if}

    <section aria-labelledby="ready-heading">
      <h2 id="ready-heading">Ready-made activities</h2>
      <p class="note">Send one as it is, or make a copy to change.</p>
      <ul class="tile rows">
        {#each READY_MADE as ready (ready.slug)}
          {@const a = ready.activity}
          {@const link = linkTo(a)}
          <li>
            <div class="row">
              {@render count(a, false)}
              <div class="what">
                <h3 class="title">{a.title}</h3>
                <p>{ready.blurb}</p>
              </div>
              <div class="share">
                <ShareQr title={a.title} {link} />
                <CopyLink {link} />
                <Menu
                  label="More for {a.title}"
                  triggerClass="btn btn-icon"
                  items={[
                    { label: "Try it as a student", href: link, newTab: true },
                    { label: "Make a copy to edit", href: `/fingerprint-lab/build?sample=${ready.slug}` },
                    { label: "Download a paper version", onselect: () => paperVersion(a) },
                  ]}
                >
                  {#snippet trigger()}⋯{/snippet}
                </Menu>
              </div>
            </div>
            {@render paperNote(a)}
          </li>
        {/each}
      </ul>
    </section>

    <p class="elsewhere">
      Need fingerprint images for a worksheet instead? <a href="/fingerprint-generator">Use the Fingerprint Generator →</a>
    </p>
  </div>
</main>

<style>
  .page {
    display: grid;
    gap: 40px;
    max-width: 880px;
    margin: 0 auto;
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
  }

  .top h1 {
    margin: 0;
  }

  .top-actions {
    display: flex;
    gap: 8px;
  }

  h2 {
    margin: 0 0 12px;
    font: 700 30px var(--display);
  }

  section > .note {
    margin: -6px 0 12px;
  }

  section > .note.below {
    margin: 10px 0 0;
  }

  .intro {
    display: grid;
    justify-items: start;
    gap: 16px;
    padding: clamp(20px, 4vw, 32px);
  }

  .intro h2 {
    margin: 0;
  }

  .steps {
    display: grid;
    gap: 10px;
    max-width: 620px;
    margin: 0;
    padding-left: 22px;
    font-size: 17px;
    line-height: 1.45;
  }

  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .rows > li {
    border-bottom: 1px solid #d5d9d1;
  }

  .rows > li:last-child {
    border-bottom: 0;
  }

  .rows > li.fresh {
    background: #eef7e3;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 14px 16px;
  }

  .qcount {
    display: grid;
    place-items: center;
    flex: none;
    width: 52px;
    height: 52px;
    border: 2px solid var(--ink);
    background: #eef0ea;
    line-height: 1;
  }

  .qcount.filled {
    background: var(--acid);
  }

  .qcount b {
    font: 800 22px var(--display);
  }

  .qcount small {
    margin-top: -8px;
    font: 600 9px var(--mono);
    letter-spacing: 0.1em;
  }

  .what {
    flex: 1;
    min-width: 0;
  }

  .title {
    display: block;
    margin: 0;
    color: var(--ink);
    font: 700 21px var(--display);
    letter-spacing: 0.01em;
    text-decoration: none;
  }

  a.title:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .what p {
    margin: 2px 0 0;
    color: #5d6b60;
    font-size: 15px;
    line-height: 1.4;
  }

  .what .warn {
    color: var(--ink);
    font-weight: 600;
  }

  .saved {
    color: #1b6a32;
  }

  .share {
    display: flex;
    flex: none;
    gap: 6px;
  }

  .status {
    margin: 0;
    padding: 0 16px 12px 84px;
    color: #3a433c;
    font-size: 14px;
  }

  .elsewhere {
    margin: 0;
    color: #3a433c;
    font-size: 16px;
  }

  .elsewhere a {
    color: var(--ink);
    font-weight: 600;
  }

  @media (max-width: 640px) {
    .row {
      flex-wrap: wrap;
    }

    .what {
      flex-basis: calc(100% - 68px);
    }

    .share {
      padding-left: 68px;
    }

    .status {
      padding-left: 16px;
    }
  }
</style>
