<script lang="ts">
  import TopBar from "#lib/components/TopBar.svelte";

  const description =
    "Free forensic science simulations for high school classrooms: collect crime scene evidence, then analyze fingerprints.";

  interface Tool {
    name: string;
    href: string;
    /** One or two sentences on what you do in it. */
    blurb: string;
    /** Shown on the card until the tool is ready. */
    comingSoon?: boolean;
  }

  const forStudents: Tool[] = [
    {
      name: "Evidence Room",
      href: "/evidence-room",
      blurb:
        "Search a crime scene, collect every item and choose how to package it. Then see what your choices did to the evidence 72 hours later.",
    },
    {
      name: "Fingerprint Lab",
      href: "/fingerprint-lab",
      blurb:
        "Classify prints, mark cores and deltas, count ridges, find minutiae, and decide whether a crime scene print matches a suspect. Open it from your teacher's link, or try a ready-made activity.",
    },
  ];

  const forTeachers: Tool[] = [
    {
      name: "Fingerprint Generator",
      href: "/fingerprint-generator",
      blurb:
        "Make realistic fingerprints of any pattern type, with answer keys, for your own worksheets. Or build a Fingerprint Lab activity and send your class a link.",
    },
  ];

  const groups = [
    { id: "students", heading: "For students", tools: forStudents },
    { id: "teachers", heading: "For teachers", tools: forTeachers },
  ];
</script>

<svelte:head>
  <title>Forensic Simulator</title>
  <meta name="description" content={description} />
  <meta property="og:title" content="Forensic Simulator" />
  <meta property="og:description" content={description} />
</svelte:head>

<TopBar />

<main class="landing">
  <section class="hero">
    <p class="eyebrow">Free forensic science simulations</p>
    <h1 tabindex="-1">FORENSIC SIMULATOR</h1>
    <p class="lead">
      Hands-on forensic science for the classroom. No sign-ups, no ads, and nothing to install.
    </p>
  </section>

  {#each groups as group (group.id)}
    <section class="group" aria-labelledby="group-{group.id}">
      <h2 id="group-{group.id}" class="group-heading">{group.heading}</h2>
      <ul class="tool-grid">
        {#each group.tools as tool (tool.href)}
          <li>
            {#if tool.comingSoon}
              <div class="tool-card soon">
                <span class="tool-tag">COMING SOON</span>
                <h3>{tool.name}</h3>
                <p>{tool.blurb}</p>
              </div>
            {:else}
              <a class="tool-card" href={tool.href}>
                <span class="tool-tag ready">OPEN</span>
                <h3>{tool.name}</h3>
                <p>{tool.blurb}</p>
                <span class="tool-open">START <b>→</b></span>
              </a>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</main>

<style>
  .landing {
    padding: clamp(36px, 6vw, 84px) clamp(20px, 5vw, 70px) 80px;
    background:
      radial-gradient(circle at 80% 0%, #2c3b31 0, transparent 38%),
      radial-gradient(circle at 10% 30%, #26342a 0, transparent 30%),
      linear-gradient(120deg, #101813, #18241c);
  }

  .hero,
  .group {
    max-width: 1080px;
    margin: 0 auto;
  }

  .hero {
    margin-bottom: clamp(40px, 6vw, 64px);
  }

  h1 {
    margin-bottom: 18px;
    font: 800 clamp(48px, 9vw, 104px) / 0.85 var(--display);
    letter-spacing: -0.02em;
  }

  .lead {
    max-width: 560px;
    color: #a9b3ab;
    font-size: 19px;
    line-height: 1.5;
  }

  .group {
    margin-bottom: 44px;
  }

  .group-heading {
    margin-bottom: 16px;
    padding-bottom: 10px;
    border-bottom: 1px solid #ffffff1f;
    color: var(--acid);
    font: 600 12px var(--mono);
    letter-spacing: 0.18em;
    text-transform: uppercase;
  }

  .tool-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
    gap: 22px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tool-grid li {
    display: flex;
  }

  .tool-card {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 26px 26px 24px;
    color: var(--ink);
    background-color: var(--paper);
    background-image: repeating-linear-gradient(0deg, transparent 0 3px, #605b5010 4px);
    box-shadow: 8px 9px 0 #070b0866;
    text-decoration: none;
    transition:
      transform 0.2s ease,
      box-shadow 0.2s ease;
  }

  a.tool-card:hover,
  a.tool-card:focus-visible {
    transform: translateY(-3px);
    box-shadow: 10px 13px 0 #070b0866;
  }

  a.tool-card:focus-visible {
    outline: 3px solid var(--acid);
    outline-offset: 3px;
  }

  .tool-card.soon {
    color: #c7cbc2;
    background: #ffffff0a;
    background-image: none;
    border: 1px dashed #ffffff33;
    box-shadow: none;
  }

  .tool-tag {
    align-self: flex-start;
    padding: 4px 8px;
    color: #9da89f;
    border: 1px solid currentColor;
    font: 600 9px var(--mono);
    letter-spacing: 0.16em;
  }

  .tool-tag.ready {
    color: var(--forest);
    background: var(--acid);
    border-color: var(--acid);
  }

  h3 {
    margin: 4px 0 0;
    font: 700 clamp(28px, 3vw, 34px) / 1 var(--display);
    letter-spacing: 0.01em;
    text-transform: uppercase;
  }

  .tool-card p {
    margin: 0;
    font-size: 16px;
    line-height: 1.55;
  }

  .tool-card:not(.soon) p {
    color: #3a433c;
  }

  .tool-open {
    margin-top: auto;
    padding-top: 12px;
    color: var(--ink);
    font: 700 12px var(--mono);
    letter-spacing: 0.1em;
  }

  .tool-open b {
    margin-left: 8px;
    font-size: 16px;
  }
</style>
