<script lang="ts">
  import { SHOW_LANDING_PAGE } from "#lib/site.ts";
  import Landing from "#lib/components/Landing.svelte";
  import EvidenceRoom from "#lib/evidence-room/EvidenceRoom.svelte";
</script>

{#if SHOW_LANDING_PAGE}
  <Landing />
{:else}
  <EvidenceRoom />
{/if}
