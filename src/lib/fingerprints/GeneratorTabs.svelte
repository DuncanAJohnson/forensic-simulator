<script lang="ts">
  import { page } from "$app/state";

  const TABS = [
    { href: "/fingerprint-generator", label: "Images" },
    { href: "/fingerprint-generator/activity", label: "Fingerprint Lab activity" },
  ];
</script>

<nav class="tabs" aria-label="Fingerprint Generator">
  {#each TABS as tab (tab.href)}
    <a href={tab.href} aria-current={page.url.pathname === tab.href ? "page" : undefined}>{tab.label}</a>
  {/each}
</nav>

<style>
  .tabs {
    display: flex;
    gap: 4px;
    max-width: 1080px;
    margin: 0 auto 24px;
    border-bottom: 2px solid var(--ink);
  }

  a {
    padding: 10px 18px 8px;
    color: #3a433c;
    border: 1px solid #c9cec5;
    border-bottom: 0;
    background: #f6f7f3;
    font: 600 11px var(--mono);
    letter-spacing: 0.12em;
    text-decoration: none;
    text-transform: uppercase;
  }

  a:hover {
    color: var(--ink);
  }

  a[aria-current="page"] {
    color: var(--paper);
    border-color: var(--ink);
    background: var(--ink);
  }
</style>
