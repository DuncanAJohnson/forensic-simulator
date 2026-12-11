<script lang="ts">
  import "./app.css";
  import { afterNavigate } from "$app/navigation";
  import Footer from "#lib/components/Footer.svelte";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();

  // Each page opens with focus on its heading, so keyboard and screen reader
  // users are not left where the previous page ended.
  afterNavigate(() => {
    requestAnimationFrame(() => document.querySelector<HTMLElement>("h1[tabindex]")?.focus());
  });

  // Cloudflare Web Analytics counts visits, without cookies. The token is set
  // only for the production deploy, so dev servers and preview deploys stay out
  // of the numbers.
  $effect(() => {
    const token = __CF_BEACON_TOKEN__;
    if (!token || document.querySelector("script[data-cf-beacon]")) return;
    const beacon = document.createElement("script");
    beacon.defer = true;
    beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
    beacon.dataset.cfBeacon = JSON.stringify({ token });
    document.body.append(beacon);
  });
</script>

<!--
  Top bar, page, footer. Each page draws its own top bar, because Evidence Room
  shows the open case in it. The page in the middle stretches to fill whatever
  height is left, so short pages still cover the window and the footer always
  sits below the content rather than floating over it.
-->
<div class="app-shell">
  {@render children()}
  <Footer />
</div>

<style>
  .app-shell {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }

  .app-shell > :global(main) {
    flex: 1 1 auto;
  }
</style>
