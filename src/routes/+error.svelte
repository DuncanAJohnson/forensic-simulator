<script lang="ts">
  import { page } from "$app/state";
  import TopBar from "#lib/components/TopBar.svelte";
</script>

<svelte:head>
  <title>Page not found | Forensic Simulator</title>
</svelte:head>

<TopBar back={{ href: "/", label: "← ALL SIMULATIONS" }} />

<main class="not-found">
  <p class="eyebrow">Error {page.status}</p>
  <h1 tabindex="-1">{page.status === 404 ? "NOTHING ON FILE HERE" : "SOMETHING WENT WRONG"}</h1>
  <p class="lead">
    {page.status === 404
      ? "This address doesn't match any page. It may be mistyped, or the page may have moved."
      : page.error?.message}
  </p>
  <a class="primary-button" href="/">SEE ALL SIMULATIONS <b>→</b></a>
</main>

<style>
  .not-found {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    padding: clamp(40px, 8vw, 100px) clamp(20px, 8vw, 120px);
    background: linear-gradient(120deg, #101813, #18241c);
  }

  h1 {
    margin-bottom: 14px;
    font: 800 clamp(40px, 7vw, 76px) / 0.9 var(--display);
    letter-spacing: -0.02em;
  }

  .lead {
    max-width: 520px;
    margin-bottom: 28px;
    color: #a9b3ab;
    font-size: 18px;
    line-height: 1.5;
  }

  .primary-button {
    display: inline-flex;
    align-items: center;
    text-decoration: none;
  }
</style>
