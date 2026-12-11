<script lang="ts">
  import TopBar from "#lib/components/TopBar.svelte";
  import { loadContainers, loadScene, loadSceneList } from "#lib/evidence-room/scenes.ts";
  import { session } from "#lib/evidence-room/session.svelte.ts";
  import type { Container, PackageId, SceneSummary } from "#lib/evidence-room/types.ts";
  import Briefing from "#lib/evidence-room/screens/Briefing.svelte";
  import Report from "#lib/evidence-room/screens/Report.svelte";
  import Scene from "#lib/evidence-room/screens/Scene.svelte";
  import SceneSelect from "#lib/evidence-room/screens/SceneSelect.svelte";
  import Timeline from "#lib/evidence-room/screens/Timeline.svelte";

  const description =
    "A forensic training simulation: collect and package crime scene evidence, then see how your choices held up.";

  let sceneList = $state<SceneSummary[]>([]);
  let containers = $state<Record<PackageId, Container>>({});
  let error = $state<string | null>(null);
  let ready = $state(false);

  // Load the list of crime scenes and the packaging options once, at start-up.
  $effect(() => {
    Promise.all([loadSceneList(), loadContainers()])
      .then(([list, options]) => {
        sceneList = list;
        containers = options;
        ready = true;
      })
      .catch((problem: Error) => (error = problem.message));
  });

  async function chooseScene(id: string) {
    try {
      session.start(await loadScene(id, containers));
    } catch (problem) {
      error = (problem as Error).message;
    }
  }

  // Each new screen starts at the top, with focus on its heading, so keyboard
  // and screen reader users are not left where the previous one ended.
  $effect(() => {
    session.screen;
    window.scrollTo(0, 0);
    requestAnimationFrame(() => document.querySelector<HTMLElement>("h1[tabindex]")?.focus());
  });
</script>

<svelte:head>
  <title>Evidence Room | Forensic Simulator</title>
  <meta name="description" content={description} />
  <meta property="og:title" content="Evidence Room | Forensic Simulator" />
  <meta property="og:description" content={description} />
</svelte:head>

<TopBar
  title="EVIDENCE ROOM"
  subtitle="FORENSIC TRAINING UNIT"
  home={() => session.backToSelect()}
  homeLabel="Return to the crime scene list"
  caseNumber={session.scene?.caseNumber}
/>

{#if error}
  <main class="app-message">
    <h1>THIS CASE FILE COULD NOT BE OPENED</h1>
    <p>{error}</p>
    <p class="hint">Check the files in <code>static/scenes/</code>, then reload the page.</p>
  </main>
{:else if !ready}
  <main class="app-message"><p>Opening the case files…</p></main>
{:else if session.screen === "select"}
  <SceneSelect scenes={sceneList} onchoose={chooseScene} />
{:else if session.scene}
  {#if session.screen === "briefing"}
    <Briefing scene={session.scene} onstart={() => (session.screen = "scene")} />
  {:else if session.screen === "scene"}
    <Scene
      scene={session.scene}
      {containers}
      onseal={() => {
        session.step = 0;
        session.screen = "timeline";
      }}
    />
  {:else if session.screen === "timeline"}
    <Timeline scene={session.scene} {containers} onreport={() => (session.screen = "report")} />
  {:else if session.screen === "report"}
    <Report
      scene={session.scene}
      {containers}
      onretry={() => session.retry()}
      onchooseanother={() => session.backToSelect()}
    />
  {/if}
{/if}

<style>
  .app-message {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 8px;
    padding: 40px;
    text-align: center;
  }

  .app-message h1 {
    color: var(--acid);
    font: 800 clamp(26px, 4vw, 40px) var(--display);
  }

  .app-message p {
    max-width: 620px;
    color: #9ca69e;
    font-family: var(--mono);
    font-size: 13px;
  }

  .hint {
    color: #79877c;
    font-size: 11px;
  }

  code {
    color: var(--paper);
  }
</style>
