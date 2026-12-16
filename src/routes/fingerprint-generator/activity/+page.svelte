<script lang="ts">
  // Activities used to be built here. They're made in the Fingerprint Lab now.
  import { onMount } from "svelte";

  onMount(() => location.replace("/fingerprint-lab"));
</script>

<svelte:head>
  <title>Fingerprint Lab | Forensic Simulator</title>
  <meta http-equiv="refresh" content="0; url=/fingerprint-lab" />
</svelte:head>

<main class="moved">
  <p>Activities are made in the <a href="/fingerprint-lab">Fingerprint Lab</a> now.</p>
</main>
